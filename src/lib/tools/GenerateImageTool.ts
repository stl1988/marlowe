import { z } from 'zod';
import type ToolOpenAI from 'openai';
import type { Tool, ToolResult } from './Tool';
import type { AIProvider } from '@/contexts/AISettingsContext';
import type { NUser } from '@nostrify/react/login';
import { createAIClient } from '@/lib/ai-client';
import type { JSRuntimeFS } from '@/lib/JSRuntime';
import { proxyUrl } from '../proxyUrl';
import { generateImageWithFal, isFalProvider } from '@/lib/falai';
import { fileToUrl } from '@/lib/imageUtils';

interface GenerateImageParams {
  prompt: string;
  output_format?: "png" | "jpeg" | "webp";
  output_compression?: number;
  size?: "auto" | "1024x1024" | "1536x1024" | "1024x1536" | "256x256" | "512x512" | "1792x1024" | "1024x1792";
  background?: "transparent" | "opaque" | "auto";
}

export type ImageGenerationMode = 'chat' | 'image';

export interface ImageGenerationTarget {
  provider: AIProvider;
  model: string;
  mode?: ImageGenerationMode;
}

/**
 * Images to start from when editing instead of generating.
 *
 * The first image is the one being changed; any others are references (a style
 * reference, an object to add). `mask` marks the only region that may change.
 */
export interface SourceImages {
  images: File[];
  /** PNG whose transparent pixels mark the region of the first image to change. */
  mask?: File;
}

interface GeneratedImage {
  imageData: Uint8Array;
  extension: string;
  cost?: number;
  /** Set when the fallback model produced this image, so the result can say so. */
  fallbackNote?: string;
}

export class GenerateImageTool implements Tool<GenerateImageParams> {
  readonly description = 'Generate an image from a text prompt and save it to the virtual filesystem';

  readonly inputSchema = z.object({
    prompt: z.string().describe('A detailed text description of the image to generate'),
    output_format: z.enum(["png", "jpeg", "webp"]).optional().describe('Output format for the image (e.g., "png", "jpeg", "webp"). Support varies by model - leave blank if unsure'),
    output_compression: z.number().min(1).max(100).optional().describe('Compression quality for the image (0 to 100). Only applicable for "jpeg" and "webp" formats'),
    size: z.enum(["auto", "1024x1024", "1536x1024", "1024x1536", "256x256", "512x512", "1792x1024", "1024x1792"]).optional().describe('Size of the generated image (e.g., "1024x1024", "1536x1024"). Support varies by model - leave blank if unsure'),
    background: z.enum(["transparent", "opaque", "auto"]).optional().describe('Background setting for the generated image. Use "transparent" for images that need transparency (e.g., logos, icons, overlays). Only supported with "png" or "webp" output formats'),
  });

  constructor(
    private fs: JSRuntimeFS,
    private tmpPath: string,
    private provider: AIProvider,
    private model: string,
    private mode: ImageGenerationMode,
    private user?: NUser,
    private corsProxy?: string,
    private fallback?: ImageGenerationTarget,
  ) {}

  async execute(args: GenerateImageParams): Promise<ToolResult> {
    try {
      const result = await this.renderWithFallback(args);
      const saved = await this.save(result, 'generated');
      return {
        content: `Generated image: ${saved.path}${result.fallbackNote ? ` (${result.fallbackNote})` : ''}`,
        images: [saved.dataUri],
        cost: saved.cost,
      };
    } catch (error) {
      const primaryMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate image: ${primaryMessage}`);
    }
  }

  /**
   * Render an image and write it to the VFS, returning its path and a data URI.
   *
   * Public so the editing tool can drive the same provider dispatch: editing is
   * generating from a source image, so it shares the provider handling, the
   * fallback chain and the output rules instead of duplicating them.
   *
   * `prefix` names the output file (`generated-…` / `edited-…`), which is what
   * makes an edit visible as an edit in the project's tmp directory.
   */
  async render(
    args: GenerateImageParams,
    prefix: string,
    source?: SourceImages,
  ): Promise<{ path: string; dataUri: string; cost?: number }> {
    const result = await this.renderWithFallback(args, source);
    const saved = await this.save(result, prefix);
    return { path: saved.path, dataUri: saved.dataUri, cost: saved.cost };
  }

  /** Render with the configured model, retrying on the fallback when one is set. */
  private async renderWithFallback(
    args: GenerateImageParams,
    source?: SourceImages,
  ): Promise<GeneratedImage> {
    try {
      return await this.generate({ provider: this.provider, model: this.model, mode: this.mode }, args, source);
    } catch (error) {
      const primaryMessage = error instanceof Error ? error.message : String(error);

      // Retry with the fallback model if one is configured
      if (this.fallback) {
        try {
          const result = await this.generate(this.fallback, args, source);
          return {
            ...result,
            fallbackNote: `main model failed, used fallback: ${this.fallback.provider.id}/${this.fallback.model}`,
          };
        } catch (fallbackError) {
          const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
          throw new Error(
            `Failed to generate image with main model ${this.provider.id}/${this.model} (${primaryMessage}) ` +
            `and fallback model ${this.fallback.provider.id}/${this.fallback.model} (${fallbackMessage})`
          );
        }
      }

      throw new Error(primaryMessage);
    }
  }

  /** Generate or edit an image with the given provider/model, dispatching on provider type. */
  private async generate(
    target: ImageGenerationTarget,
    args: GenerateImageParams,
    source?: SourceImages,
  ): Promise<GeneratedImage> {
    // fal.ai is not an OpenAI-compatible API — use its own protocol
    if (isFalProvider(target.provider)) {
      const { imageData, extension } = await generateImageWithFal(
        target.provider,
        target.model,
        args,
        this.corsProxy,
        source,
      );
      return { imageData, extension };
    }

    const client = createAIClient(target.provider, this.user, this.corsProxy);
    const mode = target.mode ?? 'image';
    const { prompt, output_format, output_compression, size, background } = args;

    let cost: number | undefined;
    let imageData: Uint8Array;
    let extension = output_format ?? 'png';

    // Use chat completions endpoint for models that support image output modality
    if (mode === 'chat') {
      // A source image turns the prompt into a multimodal request: the text
      // says what to change, the image is what to change it in.
      let content: ToolOpenAI.Chat.Completions.ChatCompletionUserMessageParam['content'] = prompt;
      if (source) {
        const parts: ToolOpenAI.Chat.Completions.ChatCompletionContentPart[] = [
          { type: 'text', text: prompt },
        ];
        for (const image of source.images) {
          parts.push({ type: 'image_url', image_url: { url: await fileToUrl(image) } });
        }
        if (source.mask) {
          parts.push(
            {
              type: 'text',
              text: 'The next image is a mask for the first image. Change only the areas that are transparent in the mask, and keep everything else exactly as it is.',
            },
            { type: 'image_url', image_url: { url: await fileToUrl(source.mask) } },
          );
        }
        content = parts;
      }

      const response = await client.chat.completions.create({
        model: target.model,
        messages: [
          {
            role: 'user',
            content,
          },
        ],
        modalities: ['image'] as never[], // Type assertion needed as OpenAI SDK doesn't have this typed
      });

      // Default extension for chat models is png (output_format is ignored)
      extension = 'png';

      // Extract cost from response
      const { usage } = response;
      if (usage && 'cost' in usage && typeof usage.cost === 'number') {
        cost = usage.cost;
      }

      // Extract image data URI from response
      const message = response.choices[0]?.message;
      if (!message) {
        throw new Error('No message returned from the API');
      }

      const result = z.object({
        images: z.object({
          type: z.literal('image_url'),
          image_url: z.object({
            url: z.string(),
          }),
        }).array().min(1),
      }).safeParse(message);

      if (!result.success) {
        throw new Error('Invalid response format from the API');
      }

      const dataUri = result.data.images[0].image_url.url;

      // Parse data URI: data:image/png;base64,iVBORw0KGgoAAAANS...
      const dataUriMatch = dataUri.match(/^data:image\/([^;]+);base64,(.+)$/);
      if (!dataUriMatch) {
        throw new Error('Invalid data URI format');
      }

      if (dataUriMatch[1] === "png" || dataUriMatch[1] === "jpeg" || dataUriMatch[1] === "webp") {
        extension = dataUriMatch[1];
      }

      const base64Data = dataUriMatch[2];

      // Decode base64 to bytes
      const binaryString = atob(base64Data);
      imageData = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        imageData[i] = binaryString.charCodeAt(i);
      }
    } else {
      // Standard OpenAI image generation — or editing, when there are source images
      let response: ToolOpenAI.Images.ImagesResponse;
      if (source) {
        response = await client.images.edit({
          model: target.model,
          prompt,
          // A single image and a mask are separate multipart fields; several
          // images are one repeated field, which is what `images.edit` expects.
          image: source.images.length === 1 ? source.images[0] : source.images,
          mask: source.mask,
          output_format,
          output_compression,
          size: size as ToolOpenAI.Images.ImageEditParams['size'],
          background,
        });
      } else {
        response = await client.images.generate({
          model: target.model,
          prompt,
          output_format,
          output_compression,
          size,
          background,
        });
      }

      // Extract cost from response
      const { usage } = response;
      if (usage && 'cost' in usage && typeof usage.cost === 'number') {
        cost = usage.cost;
      }

      const firstImage = response.data?.[0];
      if (!firstImage) {
        throw new Error('No image data returned from the API');
      }

      // Check if we got b64_json or url
      if (firstImage.b64_json) {
        // Decode base64 to bytes
        const binaryString = atob(firstImage.b64_json);
        imageData = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          imageData[i] = binaryString.charCodeAt(i);
        }
      } else if (firstImage.url) {
        // Fetch the image from the URL
        const imageUrl = this.corsProxy ? proxyUrl({ template: this.corsProxy, url: firstImage.url }) : firstImage.url;
        const imageResponse = await fetch(imageUrl);

        if (!imageResponse.ok) {
          throw new Error(`Failed to fetch image from URL: ${imageResponse.status} ${imageResponse.statusText}`);
        }

        const arrayBuffer = await imageResponse.arrayBuffer();
        imageData = new Uint8Array(arrayBuffer);

        // Try to determine extension from content-type header
        const contentType = imageResponse.headers.get('content-type');
        if (contentType) {
          const match = contentType.match(/image\/([^;]+)/);
          if (match && (match[1] === 'png' || match[1] === 'jpeg' || match[1] === 'webp')) {
            extension = match[1];
          }
        }
      } else {
        throw new Error('No base64 image data or URL returned from the API');
      }
    }

    return { imageData, extension, cost };
  }

  /** Write the rendered image to the VFS, returning where it landed. */
  private async save(
    { imageData, extension, cost, fallbackNote }: GeneratedImage,
    prefix: string,
  ): Promise<{ path: string; dataUri: string; cost?: number; fallbackNote?: string }> {
    // Generate unique filename
    const timestamp = Date.now();
    const filename = `${prefix}-${timestamp}.${extension}`;
    const filepath = `${this.tmpPath}/${filename}`;

    // Ensure tmp directory exists
    try {
      await this.fs.stat(this.tmpPath);
    } catch {
      await this.fs.mkdir(this.tmpPath, { recursive: true });
    }

    // Write image to VFS
    await this.fs.writeFile(filepath, imageData);

    const dataUri = await fileToUrl(
      new File([imageData as BlobPart], filename, { type: `image/${extension}` }),
    );

    return { path: filepath, dataUri, cost, fallbackNote };
  }
}

function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
