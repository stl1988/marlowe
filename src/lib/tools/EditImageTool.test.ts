import { describe, it, expect, vi } from 'vitest';
import { EditImageTool } from './EditImageTool';
import type { GenerateImageTool } from './GenerateImageTool';
import type { JSRuntimeFS } from '@/lib/JSRuntime';

/** A PNG's first bytes, enough to stand in for a file in these tests. */
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createFS(files: Record<string, Uint8Array | Error>): JSRuntimeFS {
  return {
    readFile: vi.fn(async (path: string) => {
      const entry = files[path];
      if (entry === undefined || entry instanceof Error) throw entry ?? new Error('ENOENT');
      return entry;
    }),
  } as unknown as JSRuntimeFS;
}

function createGenerator() {
  return {
    render: vi.fn(async () => ({
      path: '/tmp/edited-1.png',
      dataUri: 'data:image/png;base64,AAAA',
      cost: 0.04,
    })),
  } as unknown as GenerateImageTool;
}

describe('EditImageTool', () => {
  it('renders with the edited prefix and the source image', async () => {
    const generator = createGenerator();
    const fs = createFS({ '/projects/p/logo.png': PNG_BYTES });
    const tool = new EditImageTool(fs, '/projects/p', generator);

    const result = await tool.execute({
      prompt: 'Make the star gold, keep everything else unchanged.',
      image_paths: ['logo.png'],
    });

    // The prefix is what distinguishes an edit from a fresh generation in the
    // project's tmp directory, so it is part of the contract.
    expect(generator.render).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: 'Make the star gold, keep everything else unchanged.' }),
      'edited',
      expect.objectContaining({ images: expect.any(Array) }),
    );

    const source = (generator.render as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][2] as {
      images: File[];
      mask?: File;
    };
    expect(source.images).toHaveLength(1);
    expect(source.images[0].type).toBe('image/png');
    expect(source.mask).toBeUndefined();

    expect(result.content).toBe('Edited image: /tmp/edited-1.png');
    expect(result.images).toEqual(['data:image/png;base64,AAAA']);
    expect(result.cost).toBe(0.04);
  });

  it('passes a mask through when one is given', async () => {
    const generator = createGenerator();
    const fs = createFS({
      '/projects/p/logo.png': PNG_BYTES,
      '/projects/p/mask.png': PNG_BYTES,
    });
    const tool = new EditImageTool(fs, '/projects/p', generator);

    await tool.execute({
      prompt: 'Change only the region.',
      image_paths: ['logo.png'],
      mask_path: 'mask.png',
    });

    const source = (generator.render as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][2] as {
      mask?: File;
    };
    expect(source.mask).toBeInstanceOf(File);
  });

  it('rejects a format the image API cannot take', async () => {
    const generator = createGenerator();
    const fs = createFS({ '/projects/p/logo.svg': PNG_BYTES });
    const tool = new EditImageTool(fs, '/projects/p', generator);

    await expect(
      tool.execute({ prompt: 'Recolour it.', image_paths: ['logo.svg'] }),
    ).rejects.toThrow(/Unsupported image type/);

    // Nothing was rendered, so nothing was billed.
    expect(generator.render).not.toHaveBeenCalled();
  });

  it('names the file that is missing', async () => {
    const generator = createGenerator();
    const fs = createFS({});
    const tool = new EditImageTool(fs, '/projects/p', generator);

    await expect(
      tool.execute({ prompt: 'Recolour it.', image_paths: ['nope.png'] }),
    ).rejects.toThrow(/File not found: \/projects\/p\/nope\.png/);
  });
});
