import OpenAI from 'openai';
import type { Decimal } from 'decimal.js';
import type { JSRuntimeFS } from './JSRuntime';
import { DotAI } from './DotAI';
import { parseProviderModel } from './parseProviderModel';
import { resolveImageModel } from './falai';
import { createAIClient } from './ai-client';
import type { Tool } from './tools/Tool';
import type { NUser } from '@nostrify/react/login';
import type { AIProvider } from '@/contexts/AISettingsContext';
import { makeSystemPrompt, formatPromptDate, readDeployedUrl, type PromptEnvironment } from './system';
import { makeSystemReminder, describeEnvironmentChanges } from './systemReminder';
import { NostrMetadata } from '@nostrify/nostrify';
import { MalformedToolCallError } from './errors/MalformedToolCallError';
import { EmptyMessageError } from './errors/EmptyMessageError';
import { isEmptyMessage } from './isEmptyMessage';
import { Git } from './git';
import type { NPool } from '@nostrify/nostrify';
import type { AppConfig } from '@/contexts/AppContext';
import { getSentryInstance } from './sentry';
import { isPPQProvider } from './ppq';
import { resetPreviewReminderBudget } from './viewport';
import { mergeReasoningDetails, type ReasoningDetail } from './reasoningDetails';

export type AIMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam | {
  role: 'assistant';
  content: string;
  reasoning_content?: string;
  /**
   * OpenRouter/Anthropic structured reasoning blocks. Unlike the plain-text
   * `reasoning_content`, these must be sent back unmodified for the model to
   * continue its reasoning after a tool call (they carry a signature).
   */
  reasoning_details?: ReasoningDetail[];
  tool_calls?: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[];
} | {
  /** Images returned by tools are carried separately and moved to user messages
   * before sending because OpenAI tool messages only accept text. */
  role: 'tool';
  tool_call_id: string;
  content: Array<OpenAI.Chat.Completions.ChatCompletionContentPartText | OpenAI.Chat.Completions.ChatCompletionContentPartImage>;
};

/** Number of recent tool-result images re-sent to the model. */
const MAX_TOOL_IMAGES = 3;

/** A message written while the AI was working, waiting for its turn to end. */
export interface QueuedMessage {
  /** Stable id so a reload mid-flush cannot send it twice. */
  id: string;
  content: UserMessageContent;
}

/** The content a user message can carry. */
export type UserMessageContent = string | Array<
  OpenAI.Chat.Completions.ChatCompletionContentPartText | OpenAI.Chat.Completions.ChatCompletionContentPartImage
>;

/**
 * Remove `reasoning_content` from assistant messages before sending.
 *
 * Reasoning content is kept in the session/UI for display, but providers do
 * not need it back (DeepSeek explicitly forbids sending it), and re-sending
 * it would re-bill the entire thinking trace as input tokens on every turn.
 * This is a send-time transformation only — `session.messages` stays intact.
 *
 * Structured `reasoning_details` are an exception: they are the signed blocks
 * OpenRouter/Anthropic require to continue reasoning after a tool call, so they
 * are preserved even though the plain-text alias is dropped. When a message
 * carries both, only the alias is removed.
 */
function stripReasoningContent(
  msgs: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  return msgs.map((msg) => {
    if (msg.role !== 'assistant') return msg;
    if (!('reasoning_content' in msg) || !msg.reasoning_content) return msg;
    const { reasoning_content: _omitted, ...rest } = msg as Record<string, unknown>;
    return rest as OpenAI.Chat.Completions.ChatCompletionMessageParam;
  });
}

/** Number of trailing messages kept fully intact in economy mode. */
const ECONOMY_RECENT_WINDOW = 24;
/** How many leading characters of an elided tool output are kept as context. */
const ECONOMY_TOOL_HEAD_CHARS = 200;
/** Tool outputs shorter than this are left alone even outside the window. */
const ECONOMY_TOOL_MIN_ELIDE = 400;

/** Maximum number of consecutive AI steps per user message in economy mode (normal mode: 50). */
const ECONOMY_MAX_STEPS = 25;

/**
 * Tools that actually change the project. Any of these resets the self-test
 * loop counters, because after a change a new verification is meaningful.
 */
const FILE_MUTATING_TOOLS = new Set([
  'write',
  'edit',
  'shell',
  'npm_add_package',
  'npm_remove_package',
]);

/**
 * Consecutive `build_project` calls without an intervening file change before
 * a warning is injected, and before the step loop is force-stopped.
 *
 * Some models fall into build → read console → build → … loops that burn
 * credits without changing anything. Prompt rules alone don't reliably stop
 * them, so the loop is also enforced technically.
 */
const REDUNDANT_BUILD_WARN = 2;
const REDUNDANT_BUILD_STOP = 4;

/** Same idea for repeated console reads with no changes in between. */
const REDUNDANT_CONSOLE_WARN = 3;

/**
 * Economy mode: replace the content of older tool messages (outside the
 * recent window) with a compact placeholder. Tool outputs (file contents,
 * command output, search results) are the biggest token hogs in long agent
 * sessions and are re-sent verbatim on every step. The AI can always re-run
 * the tool if it needs the data again.
 *
 * Send-time transformation only — the session history keeps full outputs.
 */
function elideOldToolOutputs(msgs: AIMessage[]): AIMessage[] {
  const cutoff = msgs.length - ECONOMY_RECENT_WINDOW;
  if (cutoff <= 0) return msgs;

  return msgs.map((msg, idx) => {
    if (idx >= cutoff || msg.role !== 'tool') return msg;

    if (typeof msg.content === 'string') {
      if (msg.content.length <= ECONOMY_TOOL_MIN_ELIDE) return msg;
      const head = msg.content.slice(0, ECONOMY_TOOL_HEAD_CHARS);
      const omitted = msg.content.length - ECONOMY_TOOL_HEAD_CHARS;
      return {
        ...msg,
        content: `${head}\n… [${omitted} characters omitted to save credits (economy mode). Re-run the tool if you need this data again.]`,
      };
    }

    // Elide only text. Image attachments are limited separately by
    // evictOldToolImages(), and must never be flattened into base64 text.
    const text = msg.content.flatMap((part) => part.type === 'text' ? [part.text] : []).join('\n');
    if (text.length <= ECONOMY_TOOL_MIN_ELIDE) return msg;
    const head = text.slice(0, ECONOMY_TOOL_HEAD_CHARS);
    const omitted = text.length - ECONOMY_TOOL_HEAD_CHARS;
    return {
      ...msg,
      content: [
        { type: 'text' as const, text: `${head}\n… [${omitted} characters omitted to save credits (economy mode). Re-run the tool if you need this data again.]` },
        ...msg.content.filter((part) => part.type === 'image_url'),
      ],
    };
  });
}

/** Retain recent tool images while removing older ones without losing context. */
function evictOldToolImages(msgs: AIMessage[]): AIMessage[] {
  let kept = 0;
  const result: AIMessage[] = [];

  for (let i = msgs.length - 1; i >= 0; i--) {
    const msg = msgs[i];
    if (msg.role !== 'tool' || !Array.isArray(msg.content) || !msg.content.some((part) => part.type === 'image_url')) {
      result.unshift(msg);
      continue;
    }

    const content = [...msg.content].reverse().map((part) => {
      if (part.type !== 'image_url') return part;
      if (kept < MAX_TOOL_IMAGES) {
        kept++;
        return part;
      }
      return {
        type: 'text' as const,
        text: '[Image shown to you earlier, now removed from the context to save tokens. Read the file again to see it.]',
      };
    }).reverse();
    result.unshift({ ...msg, content } as AIMessage);
  }
  return result;
}

/** Move image-bearing tool results into API-valid user messages. */
function moveToolImagesToUserMessages(msgs: AIMessage[]): AIMessage[] {
  const result: AIMessage[] = [];
  let pending: OpenAI.Chat.Completions.ChatCompletionContentPartImage[] = [];

  const flush = () => {
    if (pending.length === 0) return;
    result.push({
      role: 'user',
      content: [{ type: 'text', text: 'Images from the tool results above:' }, ...pending],
    });
    pending = [];
  };

  for (const msg of msgs) {
    if (msg.role !== 'tool') flush();
    if (msg.role === 'tool' && Array.isArray(msg.content)) {
      const text = msg.content.flatMap((part) => part.type === 'text' ? [part.text] : []).join('\n');
      pending.push(...msg.content.flatMap((part) => part.type === 'image_url' ? [part] : []));
      result.push({ role: 'tool', tool_call_id: msg.tool_call_id, content: text });
    } else {
      result.push(msg);
    }
  }
  flush();
  return result;
}

export interface SessionState {
  projectId: string;
  tools: Record<string, OpenAI.Chat.Completions.ChatCompletionTool>;
  customTools: Record<string, Tool<unknown>>;
  maxSteps?: number;
  messages: AIMessage[];
  streamingMessage?: {
    role: 'assistant';
    content: string;
    reasoning_content?: string;
    tool_calls?: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[];
  };
  isLoading: boolean;
  sessionName: string;
  /**
   * Messages the user sent while the AI was working. They are added to the
   * conversation once the current turn ends, so a thought is not lost to a
   * spinner, and they survive a reload (persisted to `.git/ai/QUEUE.json`).
   */
  queuedMessages: QueuedMessage[];
  lastActivity: Date;
  abortController?: AbortController;
  totalCost?: number; // Total cost in USD for this session
  lastInputTokens?: number; // Input tokens from the last AI request
  imagesNotSupported?: boolean; // Track if this session's model doesn't support images
  lastFinishReason?: string | null; // Last finish reason from AI generation
}

export interface SessionManagerEvents {
  sessionCreated: (projectId: string) => void;
  sessionDeleted: (projectId: string) => void;
  messageAdded: (projectId: string, message: AIMessage) => void;
  streamingUpdate: (projectId: string, content: string, reasoningContent?: string, toolCalls?: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[]) => void;
  loadingChanged: (projectId: string, isLoading: boolean) => void;
  costUpdated: (projectId: string, totalCost: number) => void;
  contextUsageUpdated: (projectId: string, inputTokens: number) => void;
  fileChanged: (projectId: string, filePath: string) => void;
  finishReasonChanged: (projectId: string, finishReason: string | null) => void;
  /** The queue of messages waiting for the current turn to end changed. */
  queueChanged: (projectId: string, queuedMessages: QueuedMessage[]) => void;
}

/**
 * Global session manager that handles AI chat sessions keyed by project ID.
 * Only one session can be active per project at once.
 */
export class SessionManager {
  private sessions = new Map<string, SessionState>();
  /**
   * Per-project write chains for the message queue.
   *
   * Each write waits for the previous one, so an older queue can never land on
   * disk after a newer one when the user types quickly.
   */
  private queueWrites = new Map<string, Promise<void>>();
  private listeners: Partial<Record<keyof SessionManagerEvents, Set<(...args: unknown[]) => void>>> = {};
  private fs: JSRuntimeFS;
  private nostr: NPool;
  private getSettings: () => { providers: AIProvider[]; imageModel?: string; imageModelFallback?: string; modelThinkingLevels?: Record<string, import('@/contexts/AISettingsContext').ThinkingLevel> };
  private getConfig: () => AppConfig;
  private getDefaultConfig: () => AppConfig;
  private getProviderModels?: () => Array<{ id: string; provider: string; contextLength?: number; pricing?: { prompt: Decimal; completion: Decimal } }>;
  private getCurrentUser?: () => { user?: NUser; metadata?: NostrMetadata };

  constructor(
    fs: JSRuntimeFS,
    nostr: NPool,
    getSettings: () => { providers: AIProvider[]; imageModel?: string; imageModelFallback?: string; modelThinkingLevels?: Record<string, import('@/contexts/AISettingsContext').ThinkingLevel> },
    getConfig: () => AppConfig,
    getDefaultConfig: () => AppConfig,
    getProviderModels?: () => Array<{ id: string; provider: string; contextLength?: number; pricing?: { prompt: Decimal; completion: Decimal } }>,
    getCurrentUser?: () => { user?: NUser; metadata?: NostrMetadata },
  ) {
    this.fs = fs;
    this.nostr = nostr;
    this.getSettings = getSettings;
    this.getConfig = getConfig;
    this.getDefaultConfig = getDefaultConfig;
    this.getProviderModels = getProviderModels;
    this.getCurrentUser = getCurrentUser;
  }

  private get git(): Git {
    const config = this.getConfig();
    return new Git({ fs: this.fs, nostr: this.nostr, corsProxy: config.corsProxy });
  }

  /**
   * Create a new session for a project
   */
  async loadSession(
    projectId: string,
    tools: Record<string, OpenAI.Chat.Completions.ChatCompletionTool>,
    customTools: Record<string, Tool<unknown>>,
    maxSteps?: number
  ): Promise<SessionState> {
    let messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    let sessionName = DotAI.generateSessionName();
    let lastFinishReason: string | null | undefined;

    // Try to load existing history
    try {
      const config = this.getConfig();
      const dotAI = new DotAI(this.fs, `${config.fsPathProjects}/${projectId}`);
      const lastSession = await dotAI.readLastSessionHistory();
      if (lastSession) {
        messages = lastSession.messages;
        sessionName = lastSession.sessionName;
      }

      // Load last finish reason
      lastFinishReason = await dotAI.readFinishReason();
    } catch (error) {
      console.warn('Failed to load session history:', error);
    }

    // Messages queued before a reload are still waiting.
    let queuedMessages: QueuedMessage[] = [];
    try {
      const dotAI = new DotAI(this.fs, `${this.getConfig().fsPathProjects}/${projectId}`);
      const stored = await dotAI.readQueue();
      queuedMessages = stored.map(({ id, content }) => ({
        id,
        content: content as UserMessageContent,
      }));
    } catch {
      // No queue on disk — the normal case for a fresh session.
    }

    const session = this.sessions.get(projectId) ?? {
      projectId,
      tools,
      customTools,
      maxSteps,
      isLoading: false,
      lastActivity: new Date(),
      totalCost: 0,
      lastInputTokens: 0,
      lastFinishReason,
      messages,
      sessionName,
      queuedMessages,
    };
    // An existing session keeps its queue, but a fresh one takes the one read
    // from disk (which may be non-empty after a reload).
    session.queuedMessages ??= queuedMessages;

    // Update session configuration
    session.projectId = projectId;
    session.tools = tools;

    session.customTools = customTools;
    session.maxSteps = maxSteps;

    this.sessions.set(projectId, session);

    this.emit('sessionCreated', projectId);

    return session;
  }

  /**
   * Get a session by project ID
   */
  getSession(projectId: string): SessionState | undefined {
    return this.sessions.get(projectId);
  }

  /**
   * Get all active sessions
   */
  getAllSessions(): SessionState[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Delete a session
   */
  async deleteSession(projectId: string): Promise<void> {
    const session = this.sessions.get(projectId);
    session?.abortController?.abort('Session deleted');

    this.sessions.delete(projectId);

    this.emit('sessionDeleted', projectId);
  }

  /**
   * Add a message to a session
   */
  async addMessage(projectId: string, message: AIMessage): Promise<void> {
    const session = this.sessions.get(projectId);
    if (!session) return;

    session.messages.push(message);
    session.lastActivity = new Date();

    await this.saveSessionHistory(projectId);
    this.emit('messageAdded', projectId, message);
  }

  /**
   * Send a message and start AI generation
   */
  async sendMessage(
    projectId: string,
    content: UserMessageContent,
    providerModel: string
  ): Promise<void> {
    const session = this.sessions.get(projectId);
    if (!session) return;

    // While the AI is working, the message waits instead of being dropped.
    if (session.isLoading) {
      this.queueMessage(projectId, content);
      return;
    }

    // Messages left over from a turn that was stopped go first, in the order
    // they were written.
    await this.flushQueue(projectId);
    await this.addMessage(projectId, { role: 'user', content });
    await this.startGeneration(projectId, providerModel);
  }

  /**
   * Queue a user message to be added once the current turn ends.
   */
  queueMessage(projectId: string, content: UserMessageContent): void {
    const session = this.sessions.get(projectId);
    if (!session) return;

    this.setQueue(projectId, [...session.queuedMessages, { id: crypto.randomUUID(), content }]);
  }

  /** Remove a queued message before it is sent. */
  removeQueuedMessage(projectId: string, id: string): void {
    const session = this.sessions.get(projectId);
    if (!session) return;

    this.setQueue(projectId, session.queuedMessages.filter((message) => message.id !== id));
  }

  /**
   * Replace a session's queue, notify listeners, and persist it.
   *
   * Writes are chained per project so they land in the order they were made;
   * typing quickly can otherwise leave an older queue on disk.
   */
  private setQueue(projectId: string, queue: QueuedMessage[]): void {
    const session = this.sessions.get(projectId);
    if (!session) return;

    session.queuedMessages = queue;
    this.emit('queueChanged', projectId, queue);

    const dotAI = new DotAI(this.fs, `${this.getConfig().fsPathProjects}/${projectId}`);
    const previous = this.queueWrites.get(projectId) ?? Promise.resolve();
    const write = previous.then(() =>
      dotAI.writeQueue(this.sessions.get(projectId)?.queuedMessages ?? []),
    );
    this.queueWrites.set(projectId, write);
  }

  /**
   * Add every queued message to the conversation. Returns whether there were any.
   *
   * The queue is cleared only *after* the messages are in the history, so a
   * reload in the middle of a flush cannot lose them.
   */
  async flushQueue(projectId: string): Promise<boolean> {
    const session = this.sessions.get(projectId);
    if (!session || session.queuedMessages.length === 0) return false;

    const queued = session.queuedMessages;
    for (const { content } of queued) {
      await this.addMessage(projectId, { role: 'user', content });
    }

    // Anything queued meanwhile stays.
    const flushed = new Set(queued.map(({ id }) => id));
    this.setQueue(projectId, session.queuedMessages.filter(({ id }) => !flushed.has(id)));
    return true;
  }

  /**
   * The system prompt for this step, honouring the project's caching choice.
   *
   * **Caching off (default, Marlowe's long-standing behaviour):** the prompt is
   * rendered fresh on every step. Simple and always current, but the rendered
   * text drifts between steps (the mode flips from init to agent after the first
   * commit, README/AGENTS change), and every change invalidates the provider's
   * prompt cache for the whole conversation.
   *
   * **Caching on (ported from Shakespeare 9.22.0):** the prompt is rendered once
   * per session and stored next to the session history. It is only re-rendered
   * when the model or the custom template changes — both of which miss the cache
   * anyway. Anything that *did* change about the environment (date, deploy URL,
   * repository URL) is reported as a system reminder at the end of the history
   * instead, so the prompt itself stays byte-identical.
   */
  private async resolveSystemPrompt(opts: {
    promptCaching: boolean;
    cwd: string;
    projectId: string;
    commits: Awaited<ReturnType<Git['log']>>;
    config: AppConfig;
    defaultConfig: AppConfig;
    user?: NUser;
    metadata?: NostrMetadata;
    repositoryUrl?: string;
    projectTemplate?: { name: string; description: string; url: string };
    modelInfo: { id: string; fullId: string };
    providerInfo: { id: string; name: string; baseURL: string };
    providerModel: string;
    settings: ReturnType<SessionManager['getSettings']>;
    economyMode: boolean;
    sessionName: string;
  }): Promise<string> {
    const {
      promptCaching, cwd, projectId, commits, config, defaultConfig, user, metadata,
      repositoryUrl, projectTemplate, modelInfo, providerInfo, providerModel,
      settings, economyMode, sessionName,
    } = opts;

    const render = (template?: string) => makeSystemPrompt({
      cwd,
      fs: this.fs,
      mode: commits.length > 1 ? 'agent' : 'init',
      tools: Object.values(this.sessions.get(projectId)?.tools ?? {}),
      config,
      defaultConfig,
      user,
      metadata,
      repositoryUrl,
      template,
      projectTemplate,
      model: modelInfo,
      provider: providerInfo,
      imageModel: resolveImageModel(settings).main,
      imageModelFallback: resolveImageModel(settings).fallback,
      economyMode,
    });

    if (!promptCaching) {
      return render(config.systemPrompt);
    }

    const dotai = new DotAI(this.fs, cwd);
    const template = config.systemPrompt || null;
    const environment: PromptEnvironment = {
      date: formatPromptDate(),
      repositoryUrl,
      deployedUrl: await readDeployedUrl(this.fs, cwd),
    };

    const snapshot = await dotai.readSystemPrompt(sessionName);
    if (snapshot && snapshot.model === providerModel && snapshot.template === template) {
      const changes = describeEnvironmentChanges(snapshot.environment, environment);
      if (changes) {
        await this.addMessage(projectId, makeSystemReminder(changes));
        snapshot.environment = environment;
        await dotai.writeSystemPrompt(sessionName, snapshot);
      }
      return snapshot.prompt;
    }

    const prompt = await render(config.systemPrompt);
    await dotai.writeSystemPrompt(sessionName, {
      prompt,
      model: providerModel,
      template,
      environment,
    });
    return prompt;
  }

  /**
   * Start AI generation for a session
   */
  async startGeneration(projectId: string, providerModel: string): Promise<void> {
    console.log('Starting AI generation for project:', projectId, 'with model:', providerModel);
    let session = this.sessions.get(projectId);

    if (!session) {
      throw new Error('Session not found');
    }
    if (session.messages.length === 0) {
      throw new Error('No messages in session');
    }

    session.isLoading = true;
    session.abortController = new AbortController();
    session.lastActivity = new Date();
    this.sessions.set(projectId, session);

    // Every user prompt (generation run) gets a fresh allowance for asking the
    // user to open the preview tab on small screens.
    resetPreviewReminderBudget(projectId);

    this.emit('loadingChanged', projectId, true);

    try {
      // Get latest config and settings
      const config = this.getConfig();
      const defaultConfig = this.getDefaultConfig();
      const settings = this.getSettings();

      // Parse provider and model
      const parsed = parseProviderModel(providerModel, settings.providers);
      const provider = parsed.provider;
      const model = parsed.model;

      // Initialize OpenAI client
      const { user, metadata } = this.getCurrentUser?.() ?? {};
      const openai = createAIClient(provider, user, config.corsProxy);

      let stepCount = 0;
      const maxSteps = session.maxSteps || 50;

      // Self-test loop detection. Counters track how many verification steps
      // ran without any file change in between, so a model that only builds
      // and reads the console (but changes nothing) is stopped early instead
      // of burning credits until the step budget runs out.
      let buildsSinceChange = 0;
      let consoleReadsSinceChange = 0;

      // Main AI generation loop
      while (stepCount < maxSteps) {
        const currentSession = this.sessions.get(projectId);
        if (!currentSession || !currentSession.isLoading) {
          break;
        }
        session = currentSession;

        stepCount++;

        // Initialize streaming message
        session.streamingMessage = {
          role: 'assistant',
          content: '',
          reasoning_content: '',
          tool_calls: undefined
        };

        // Get repository URL if available
        let repositoryUrl: string | undefined;
        try {
          const remoteUrl = await this.git.getRemoteURL(`${config.fsPathProjects}/${projectId}`, 'origin');
          repositoryUrl = remoteUrl || undefined;
        } catch {
          // No repository URL available
        }

        // Get project template metadata if available
        let projectTemplate: { name: string; description: string; url: string } | undefined;
        try {
          const dotai = new DotAI(this.fs, `${config.fsPathProjects}/${projectId}`);
          const template = await dotai.readTemplate();
          projectTemplate = template || undefined;
        } catch {
          // Template metadata not available
        }

        // Build model and provider info objects
        const modelInfo = {
          id: model,
          fullId: providerModel,
        };

        const providerInfo = {
          id: provider.id,
          name: provider.name,
          baseURL: provider.baseURL,
        };

        const cwd = `${config.fsPathProjects}/${projectId}`;
        const commits = await this.git.log({ dir: cwd });
        const settings = this.getSettings();

        // Read economy mode setting for this project
        let economyMode = false;
        let sendReasoning = false;
        let promptCaching = false;
        try {
          const dotaiForEconomy = new DotAI(this.fs, cwd);
          economyMode = await dotaiForEconomy.readEconomyMode();
          sendReasoning = await dotaiForEconomy.readSendReasoning();
          promptCaching = await dotaiForEconomy.readPromptCaching();
        } catch {
          // Default to false if reading fails
        }

        // Economy mode also caps consecutive tool-call steps, since every
        // step re-sends the whole (growing) conversation to the provider.
        if (economyMode && stepCount > ECONOMY_MAX_STEPS) {
          break;
        }

        const systemPrompt = await this.resolveSystemPrompt({
          promptCaching,
          cwd,
          projectId,
          commits,
          config,
          defaultConfig,
          user,
          metadata,
          repositoryUrl,
          projectTemplate,
          modelInfo,
          providerInfo,
          providerModel,
          settings,
          economyMode,
          sessionName: session.sessionName,
        });

        // Normal mode keeps user-attached reference images. Economy mode keeps
        // only the most recent image-bearing user message and replaces older
        // images with a short note; the VFS path remains so they can be re-read.
        const evictSeenImages = (msgs: AIMessage[]): AIMessage[] => {
          // Find the latest user message that actually contains an upload,
          // rather than merely the latest user message (which may be text-only).
          let lastUserImageIdx = -1;
          for (let i = msgs.length - 1; i >= 0; i--) {
            const msg = msgs[i];
            if (msg.role === 'user' && Array.isArray(msg.content) && msg.content.some((part) => part.type === 'image_url')) {
              lastUserImageIdx = i;
              break;
            }
          }

          return msgs.map((msg, idx) => {
            if (msg.role !== 'user' || typeof msg.content === 'string' || !Array.isArray(msg.content)) return msg;

            let imageRemoved = false;
            const content = msg.content.map((part) => {
              if (part.type !== 'image_url') return part;
              if (idx === lastUserImageIdx) return part;
              imageRemoved = true;
              return {
                type: 'text' as const,
                text: '[Image from an earlier user message, omitted in economy mode. Read the added file again to see it.]',
              };
            });
            return imageRemoved ? { ...msg, content } : msg;
          });
        };

        // Helper function to filter out unsupported image formats (keep only JPG/JPEG/PNG)
        const filterSupportedImages = (msgs: OpenAI.Chat.Completions.ChatCompletionMessageParam[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] => {
          return msgs.map(msg => {
            if (msg.role === 'user' && typeof msg.content !== 'string' && Array.isArray(msg.content)) {
              const filteredContent = msg.content.filter(part => {
                if (part.type !== 'image_url') return true;

                const imagePart = part as OpenAI.Chat.Completions.ChatCompletionContentPartImage;
                const url = imagePart.image_url.url.toLowerCase();

                // Keep only JPG/JPEG/PNG images
                // Check file extension or data URL MIME type
                return /\.(jpg|jpeg|png)(\?|$)/.test(url) ||
                       url.startsWith('data:image/jpeg') ||
                       url.startsWith('data:image/png') ||
                       url.startsWith('data:image/jpg');
              });

              return {
                ...msg,
                content: filteredContent
              };
            }
            return msg;
          });
        };

        // Helper function to strip all image_url parts but keep text parts (including VFS paths)
        const stripImageUrls = (msgs: OpenAI.Chat.Completions.ChatCompletionMessageParam[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] => {
          return msgs.map(msg => {
            if (msg.role === 'user' && typeof msg.content !== 'string' && Array.isArray(msg.content)) {
              // Keep only text parts (this includes "Added file: <filename>" paths)
              const textParts = msg.content.filter(part => part.type === 'text');

              // If we had images, convert to string content (or empty if no text)
              if (textParts.length > 0) {
                return {
                  ...msg,
                  content: textParts,
                };
              }

              // If no text parts, return empty string
              return {
                ...msg,
                content: ''
              };
            }
            return msg;
          });
        };

        // Prepare messages for AI. These transformations affect only the request,
        // never the stored history or the images shown in the chat. Economy
        // filtering happens before tool images become synthetic user messages.
        let history: AIMessage[] = session.messages;
        if (economyMode) {
          history = evictSeenImages(history);
          history = elideOldToolOutputs(history);
        }
        const preparedHistory = moveToolImagesToUserMessages(evictOldToolImages(history));
        let messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = (systemPrompt
          ? [{ role: 'system', content: systemPrompt }, ...preparedHistory]
          : preparedHistory) as OpenAI.Chat.Completions.ChatCompletionMessageParam[];

        // Filter out unsupported image formats (keep only JPG/JPEG/PNG for API)
        // This ensures the UI shows all image types, but API only receives supported formats
        messages = filterSupportedImages(messages);

        // If this session has already determined images aren't supported, strip them proactively
        if (session.imagesNotSupported) {
          messages = stripImageUrls(messages);
        }

        // By default, reasoning content is stripped before sending — it would
        // be re-billed as input tokens on every turn and providers don't need
        // it back. Can be re-enabled per project for provider/model combos
        // that behave better with reasoning in context (e.g. cache coherence).
        if (!sendReasoning) {
          messages = stripReasoningContent(messages);
        }

        // Prepare completion options
        const completionOptions: OpenAI.Chat.Completions.ChatCompletionCreateParams = {
          model,
          messages,
          tools: session.tools && Object.keys(session.tools).length > 0 ? Object.values(session.tools) : undefined,
          stream: true,
          stream_options: {
            include_usage: true,
          },
        };

        // Apply reasoning effort override if configured for this model.
        // The OpenAI API accepts "low", "medium", or "high" for
        // reasoning_effort. "auto" = don't send the param (model default).
        const thinkingLevel = settings.modelThinkingLevels?.[providerModel];
        if (thinkingLevel && thinkingLevel !== 'auto') {
          (completionOptions as Record<string, unknown>).reasoning_effort = thinkingLevel;
        }

        // Check if messages contain any images (for retry logic)
        const hasImages = messages.some(msg => {
          if (msg.role === 'user' && typeof msg.content !== 'string' && Array.isArray(msg.content)) {
            return msg.content.some(part => part.type === 'image_url');
          }
          return false;
        });

        // Generate streaming response with retry logic for models that don't support images
        // or that reject the reasoning_effort parameter.
        let stream: AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>;
        let retriedWithoutImages = false;
        let retriedWithoutReasoning = false;

        try {
          stream = await openai.chat.completions.create(completionOptions, {
            signal: session.abortController?.signal
          });
        } catch (error) {
          // Check if this might be an image-related error and we have images to strip
          const errorObj = error as Record<string, unknown>;
          const errorStatus = typeof errorObj?.status === 'number' ? errorObj.status : undefined;
          const isPotentialImageError = errorStatus === 400 || errorStatus === 404 || errorStatus === 500;

          if (isPotentialImageError && hasImages && !retriedWithoutImages) {
            console.warn('API call failed with images, retrying without image_url parts (keeping VFS paths):', error);
            retriedWithoutImages = true;

            // Strip image_url parts but keep text parts (including VFS paths)
            const messagesWithoutImages = stripImageUrls(messages);

            // Update completion options with stripped messages
            const retryOptions: OpenAI.Chat.Completions.ChatCompletionCreateParams = {
              ...completionOptions,
              messages: messagesWithoutImages
            };

            try {
              // Retry the API call - if this succeeds, we know images were the problem
              stream = await openai.chat.completions.create(retryOptions, {
                signal: session.abortController?.signal
              });

              // SUCCESS: The retry without images worked, so this model doesn't support images
              // Mark this session as not supporting images to avoid future retries
              session.imagesNotSupported = true;
              console.log('Retry without images succeeded - marking this session as not supporting images');
            } catch (retryError) {
              // The retry without images ALSO failed — the error wasn't about images.
              // It might be the reasoning_effort parameter that the model doesn't support.
              // Try once more without reasoning_effort (but with images restored).
              const hasReasoningEffort = 'reasoning_effort' in completionOptions;
              if (hasReasoningEffort && !retriedWithoutReasoning) {
                retriedWithoutReasoning = true;
                console.warn('Retry without images also failed, trying without reasoning_effort (with images restored):', retryError);

                const noReasoningOptions = { ...completionOptions } as Record<string, unknown>;
                delete noReasoningOptions.reasoning_effort;

                stream = await openai.chat.completions.create(noReasoningOptions as OpenAI.Chat.Completions.ChatCompletionCreateParams, {
                  signal: session.abortController?.signal
                });

                // SUCCESS without reasoning_effort — the model doesn't support that param.
                // Don't mark imagesNotSupported since images weren't the problem.
                console.log('Retry without reasoning_effort succeeded — model does not support reasoning_effort');
              } else {
                // Neither images nor reasoning_effort was the issue, re-throw
                throw retryError;
              }
            }
          } else {
            // Re-throw if not a potential image error or already retried
            throw error;
          }
        }

        let accumulatedContent = '';
        let accumulatedReasoningContent = '';
        // Structured reasoning blocks (OpenRouter/Anthropic). These carry a
        // signature and must be echoed back to let the model continue thinking
        // after a tool call.
        const accumulatedReasoningDetails: ReasoningDetail[] = [];
        const accumulatedToolCalls: Map<number, OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall> = new Map();
        let finishReason: string | null = null;

        // Process the stream
        let usage: { prompt_tokens: number; completion_tokens: number; cost?: number } | undefined;
        for await (const chunk of stream) {
          // Check if session was cancelled
          if (!session.isLoading) break;

          const delta = chunk.choices[0]?.delta as OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta | undefined;

          if (delta?.content) {
            accumulatedContent += delta.content;
            if (session.streamingMessage) {
              session.streamingMessage.content += delta.content;
              this.emit('streamingUpdate', projectId, session.streamingMessage.content, session.streamingMessage.reasoning_content, session.streamingMessage.tool_calls);
            }
          }

          // Handle reasoning content if present (some providers may include this)
          let reasoningContent: string | undefined;
          // LiteLLM, Z.ai, etc. use 'reasoning_content'
          if (delta && 'reasoning_content' in delta && typeof delta.reasoning_content === 'string') {
            reasoningContent = delta.reasoning_content;
            // ollama uses 'reasoning'
          } else if (delta && 'reasoning' in delta && typeof delta.reasoning === 'string') {
            reasoningContent = delta.reasoning;
          }
          // OpenRouter also sends structured blocks, which must be sent back for
          // Claude to keep its thinking.
          if (delta && 'reasoning_details' in delta && Array.isArray(delta.reasoning_details)) {
            mergeReasoningDetails(accumulatedReasoningDetails, delta.reasoning_details as ReasoningDetail[]);
          }
          if (reasoningContent) {
            accumulatedReasoningContent += reasoningContent;
            if (session.streamingMessage) {
              session.streamingMessage.reasoning_content += reasoningContent;
              this.emit('streamingUpdate', projectId, session.streamingMessage.content, session.streamingMessage.reasoning_content, session.streamingMessage.tool_calls);
            }
          }

          if (delta?.tool_calls) {
            for (let i = 0; i < delta.tool_calls.length; i++) {
              const toolCallDelta = delta.tool_calls[i];
              const index = toolCallDelta.index ?? i; // Fix for Gemini models

              let toolCall = accumulatedToolCalls.get(index);

              if (!toolCall) {
                toolCall = {
                  id: '',
                  type: 'function',
                  function: { name: '', arguments: '' },
                };
              }

              if (toolCallDelta.id) toolCall.id = toolCallDelta.id;
              if (toolCallDelta.function?.name) toolCall.function.name = toolCallDelta.function.name;
              if (toolCallDelta.function?.arguments) toolCall.function.arguments += toolCallDelta.function.arguments;

              accumulatedToolCalls.set(index, toolCall);
            }

            if (session.streamingMessage && accumulatedToolCalls.size > 0) {
              const sortedToolCalls = [...accumulatedToolCalls.entries()]
                .sort((a, b) => a[0] - b[0])
                .map(entry => entry[1]);

              session.streamingMessage.tool_calls = sortedToolCalls;
              this.emit('streamingUpdate', projectId, session.streamingMessage.content, session.streamingMessage.reasoning_content, session.streamingMessage.tool_calls);
            }
          }

          if (chunk.choices[0]?.finish_reason) {
            finishReason = chunk.choices[0].finish_reason;
          }

          // Capture usage data if available (some providers include it in the final chunk)
          if (chunk.usage) {
            const cost = 'cost' in chunk.usage && typeof chunk.usage.cost === 'number'
              ? chunk.usage.cost
              : undefined;

            usage = {
              prompt_tokens: chunk.usage.prompt_tokens || 0,
              completion_tokens: chunk.usage.completion_tokens || 0,
              cost,
            };

            // Debug: helps reconcile client-side cost estimates with the
            // provider's actual balance deduction (cache pricing, reasoning
            // token surcharges, etc.)
            const u = chunk.usage as Record<string, unknown>;
            console.debug(
              `[AI usage] ${providerModel} — prompt: ${usage.prompt_tokens}, completion: ${usage.completion_tokens}` +
              (typeof u.prompt_cache_hit_tokens === 'number' ? `, cache-hit: ${u.prompt_cache_hit_tokens}` : '') +
              (typeof u.prompt_cache_miss_tokens === 'number' ? `, cache-miss: ${u.prompt_cache_miss_tokens}` : '') +
              (typeof u.cached_tokens === 'number' ? `, cached: ${u.cached_tokens}` : '') +
              (typeof u.reasoning_tokens === 'number' ? `, reasoning: ${u.reasoning_tokens}` : '') +
              (cost !== undefined ? `, provider-reported cost: $${cost}` : '')
            );
          }
        }

        // Fix tool calls with empty arguments or names
        for (const toolCall of accumulatedToolCalls.values()) {
          if (toolCall.type === 'function') {
            toolCall.function.arguments = toolCall.function.arguments || '{}';

            // Log and handle empty tool names (malformed AI response)
            if (!toolCall.function.name || toolCall.function.name.trim() === '') {
              console.error('Malformed tool call detected: missing function name', {
                projectId,
                providerModel,
                toolCallId: toolCall.id,
                toolCall: JSON.stringify(toolCall),
              });
            }
          }
        }

        // Create final assistant message
        const assistantMessage: AIMessage = {
          role: 'assistant',
          content: accumulatedContent,
          ...(accumulatedReasoningContent && { reasoning_content: accumulatedReasoningContent }),
          ...(accumulatedReasoningDetails.length > 0 && { reasoning_details: accumulatedReasoningDetails }),
          ...(accumulatedToolCalls.size > 0 && { tool_calls: [...accumulatedToolCalls.values()] })
        };

        // Check if the assistant message is empty (no content, reasoning, or tool calls)
        if (isEmptyMessage(assistantMessage) && finishReason !== 'stop') {
          console.error('Empty assistant message detected', {
            projectId,
            providerModel,
            finishReason,
          });

          throw new EmptyMessageError(
            'The AI generated an empty response. This may be due to a provider issue or model configuration problem.',
            providerModel,
          );
        }

        // Add final message but keep streaming message until finally block
        await this.addMessage(projectId, assistantMessage);

        // Update cost if usage data is available
        if (usage) {
          this.updateSessionCost(projectId, usage, providerModel);
        }

        // Handle tool calls
        if (accumulatedToolCalls?.size) {
          for (const toolCall of accumulatedToolCalls.values()) {
            if (toolCall.type !== 'function') continue;

            const functionToolCall = toolCall as OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall;
            const toolName = functionToolCall.function.name;

            // Check for missing/empty tool name (malformed AI response)
            if (!toolName || toolName.trim() === '') {
              // Add detailed technical error to tool message for debugging
              await this.addToolMessage(
                projectId,
                functionToolCall.id,
                `Error: Malformed tool call received from AI provider (missing function name). This is likely a provider-specific issue. Tool call ID: ${functionToolCall.id}`
              );

              // Throw custom error to trigger Quilly UI with user-friendly message
              throw new MalformedToolCallError(
                'The AI provider sent an incomplete response. This may be due to a network interruption or provider issue.',
                functionToolCall.id,
                providerModel
              );
            }

            const tool = session.customTools[toolName];

            if (!tool) {
              await this.addToolMessage(projectId, functionToolCall.id, `Tool "${toolName}" not found`);
              continue;
            }

            try {
              let toolArgs: unknown;
              if (tool.inputSchema) {
                toolArgs = tool.inputSchema.parse(JSON.parse(functionToolCall.function.arguments || '{}'));
              } else {
                // For tools without inputSchema, use empty object or parsed arguments as-is
                const rawArgs = functionToolCall.function.arguments;
                toolArgs = rawArgs ? JSON.parse(rawArgs) : {};
              }
              const result = await tool.execute(toolArgs);
              let toolContent = result.content;

              // --- Self-test loop guard -------------------------------------
              // Verification steps that don't change anything are counted. A
              // model that only builds and reads the console gets stopped
              // before it burns the whole step budget on identical rounds.
              // The two counters are independent: a console read does not
              // reset the build counter, because alternating
              // build→console→build→console is the most common loop shape.
              if (FILE_MUTATING_TOOLS.has(toolName)) {
                buildsSinceChange = 0;
                consoleReadsSinceChange = 0;
              } else if (toolName === 'build_project') {
                buildsSinceChange++;

                if (buildsSinceChange >= REDUNDANT_BUILD_WARN) {
                  toolContent += `\n\n⚠️ Self-test loop guard: this is consecutive build #${buildsSinceChange} without any file change in between. Do NOT build again — the previous build already succeeded. Either change code, or stop and report the result.`;
                }
              } else if (toolName === 'read_console_messages') {
                consoleReadsSinceChange++;

                if (consoleReadsSinceChange >= REDUNDANT_CONSOLE_WARN) {
                  toolContent += `\n\n⚠️ Self-test loop guard: this is consecutive console read #${consoleReadsSinceChange} without any file change in between. Nothing new can appear. Stop reading the console: fix the code, rebuild once, or report the result.`;
                }
              }
              // --------------------------------------------------------------

              await this.addToolMessage(projectId, functionToolCall.id, toolContent, result.images);

              // Update session cost if tool returned a cost
              if (result.cost !== undefined) {
                const updatedSession = this.sessions.get(projectId);
                if (updatedSession) {
                  const currentCost = updatedSession.totalCost || 0;
                  updatedSession.totalCost = currentCost + result.cost;
                  this.sessions.set(projectId, updatedSession);
                  this.emit('costUpdated', projectId, updatedSession.totalCost);

                  // Accumulate tool cost to project total
                  await this.accumulateProjectCost(projectId, result.cost);
                }
              }
            } catch (error) {
              const errorMsg = error instanceof Error ? error.message : 'Unknown error';
              await this.addToolMessage(projectId, functionToolCall.id, `Error with tool ${toolName}: ${errorMsg}`);
            }
          }
        }

        // Update and save the finish reason
        session.lastFinishReason = finishReason;
        this.emit('finishReasonChanged', projectId, finishReason);
        await this.saveFinishReason(projectId, finishReason);

        // Hard stop for genuine self-test loops: several builds in a row with
        // no code change in between. Continuing would only cost credits.
        if (buildsSinceChange >= REDUNDANT_BUILD_STOP) {
          console.warn(
            `[Self-test loop guard] Stopping generation for ${projectId}: ` +
            `${buildsSinceChange} consecutive builds without any file change.`,
          );
          await this.addMessage(projectId, {
            role: 'assistant',
            content: `ℹ️ Stopped an automatic self-test loop: the project was built ${buildsSinceChange} times in a row without any code change in between. The last build succeeded — further verification would not produce new information.`,
          });
          break;
        }

        // Check if we should stop
        if (finishReason === 'stop') {
          // The turn is over. A message written while the AI was working starts
          // a new turn, so its step budget and self-test counters begin fresh.
          //
          // Resetting the loop-guard counters is not optional: without it a user
          // who types during a build/verify cycle inherits the previous turn's
          // counts and gets their new turn force-stopped for "consecutive builds
          // without a change" that happened in the *last* turn.
          if (session.isLoading && (await this.flushQueue(projectId))) {
            stepCount = 0;
            buildsSinceChange = 0;
            consoleReadsSinceChange = 0;
            continue;
          }
          break;
        }
      }
    } catch (error) {
      // Handle user cancellation first: stopping generation is a normal action,
      // not a failure, so it must not be logged as an error. (A stop-message
      // abort surfaces as a plain Error whose message is "Request was aborted.",
      // which is why the message is checked too.)
      const isAbort =
        error instanceof OpenAI.APIUserAbortError ||
        (error instanceof Error && error.name === 'AbortError') ||
        (error instanceof Error && /request was aborted/i.test(error.message));

      if (isAbort) {
        return; // User cancelled
      }

      console.error('AI generation error:', error);

      // Log unexpected TypeErrors to Sentry for investigation
      if (error instanceof TypeError) {
        getSentryInstance()?.captureException(error);
      }

      // Re-throw service errors to be handled at the UI level
      throw error;
    } finally {
      if (session) {
        session.isLoading = false;
        session.streamingMessage = undefined;
        session.abortController = undefined;
      }

      this.emit('loadingChanged', projectId, false);
    }
  }

  /**
   * Stop AI generation for a session
   */
  stopGeneration(projectId: string): void {
    const session = this.sessions.get(projectId);
    if (!session) return;

    session.abortController?.abort('User stopped generation');
    session.isLoading = false;
    session.streamingMessage = undefined;
    session.abortController = undefined;

    this.emit('loadingChanged', projectId, false);
  }

  /**
   * Start a new session (clear messages but keep configuration)
   *
   * @param carryOverNote Optional text summarizing the previous chat's context.
   *  If provided, it will be added as the first message of the new session so
   *  the AI has continuity from the prior conversation.
   */
  async startNewSession(projectId: string, carryOverNote?: string): Promise<void> {
    const session = this.sessions.get(projectId);
    if (!session) return;

    this.stopGeneration(projectId);

    session.messages = [];
    session.streamingMessage = undefined;
    session.sessionName = DotAI.generateSessionName();
    session.lastActivity = new Date();
    session.totalCost = 0;
    session.lastInputTokens = 0;
    session.lastFinishReason = null;

    this.emit('costUpdated', projectId, 0);
    this.emit('contextUsageUpdated', projectId, 0);
    this.emit('finishReasonChanged', projectId, null);

    if (carryOverNote && carryOverNote.trim()) {
      await this.addMessage(projectId, { role: 'user', content: carryOverNote.trim() });
    } else {
      // Persist the cleared session under its new session name. Without this,
      // a reload before the first message would resurrect the previous chat,
      // because readLastSessionHistory() picks the most recent history file —
      // which until now was still the old session's file.
      await this.saveSessionHistory(projectId);
    }
  }

  /**
   * Check if content exceeds size/line limits
   */
  private exceedsLimits(content: string): boolean {
    const MAX_SIZE_BYTES = 50 * 1024; // 50 KiB
    const MAX_LINES = 2000;

    const sizeBytes = new Blob([content]).size;
    const lineCount = content.split('\n').length;

    return sizeBytes > MAX_SIZE_BYTES || lineCount > MAX_LINES;
  }

  /**
   * Save content to tmpDir and return the file path
   */
  private async saveToTmpFile(projectId: string, content: string, toolCallId: string): Promise<string> {
    const config = this.getConfig();
    const timestamp = Date.now();
    const filename = `tool-output-${toolCallId}-${timestamp}.txt`;
    const filepath = `${config.fsPathTmp}/${filename}`;

    await this.fs.writeFile(filepath, content, 'utf8');
    return filepath;
  }

  /**
   * Helper to add tool messages and update conversation
   */
  private async addToolMessage(projectId: string, toolCallId: string, content: string, images: string[] = []): Promise<void> {
    let finalContent = content;

    // Check if content exceeds limits
    if (this.exceedsLimits(content)) {
      // Save full content to tmp file
      const filepath = await this.saveToTmpFile(projectId, content, toolCallId);

      // Create placeholder message
      finalContent = `The tool call succeeded but the output was truncated. Full output saved to: ${filepath}\nUse \`grep\` to search the full content or \`read\` with offset/limit to view specific sections.`;
    }

    const toolMessage: AIMessage = images.length > 0
      ? {
        role: 'tool',
        content: [
          { type: 'text', text: finalContent },
          ...images.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
        ],
        tool_call_id: toolCallId,
      }
      : {
        role: 'tool',
        content: finalContent,
        tool_call_id: toolCallId,
      };

    await this.addMessage(projectId, toolMessage);
  }

  /**
   * Add an actual PayPerQ balance deduction to the current session and project.
   * Called when a newer balance response is lower than the previous response.
   */
  async addPayPerQBalanceCost(projectId: string, deduction: number): Promise<void> {
    if (!Number.isFinite(deduction) || deduction <= 0) return;

    const session = this.sessions.get(projectId);
    if (!session) return;

    session.totalCost = (session.totalCost || 0) + deduction;
    this.sessions.set(projectId, session);
    this.emit('costUpdated', projectId, session.totalCost);
    await this.accumulateProjectCost(projectId, deduction);
  }

  /**
   * Update session cost and context usage based on usage data
   */
  private async updateSessionCost(projectId: string, usage: { prompt_tokens: number; completion_tokens: number; cost?: number }, providerModel: string): Promise<void> {
    if (!this.getProviderModels) return;

    const session = this.sessions.get(projectId);
    if (!session) return;

    // Always update input tokens for context usage tracking, regardless of
    // whether the provider gives a direct cost or we need to calculate it.
    session.lastInputTokens = usage.prompt_tokens;
    this.emit('contextUsageUpdated', projectId, usage.prompt_tokens);

    // PayPerQ costs are reconciled from actual balance deltas in ChatPane.
    // Adding direct or token-estimated usage cost here as well would double
    // count the same charge when the next balance response arrives.
    try {
      const { provider } = parseProviderModel(providerModel, this.getSettings().providers);
      if (isPPQProvider(provider)) return;
    } catch {
      // Preserve the existing cost fallback if a provider cannot be resolved.
    }

    // If provider gives direct cost, use it
    if (typeof usage.cost === 'number') {
      session.totalCost = (session.totalCost || 0) + usage.cost;
      this.emit('costUpdated', projectId, session.totalCost);

      // Accumulate cost to project total
      await this.accumulateProjectCost(projectId, usage.cost);
      return;
    }

    // Otherwise, get the cost from the models endpoint
    try {
      const settings = this.getSettings();
      const parsed = parseProviderModel(providerModel, settings.providers);
      const modelName = parsed.model;
      const provider = parsed.provider;

      // Find the model in provider models to get pricing and context length
      const models = this.getProviderModels();
      const model = models.find(m => m.id === modelName && m.provider === provider.id);

      if (!model?.pricing) {
        return;
      }

      // Calculate cost for this request
      const promptCost = model.pricing.prompt.times(usage.prompt_tokens);
      const completionCost = model.pricing.completion.times(usage.completion_tokens);
      const requestCost = promptCost.add(completionCost).toNumber();

      console.debug(
        `[AI cost] ${providerModel} — estimated $${requestCost.toFixed(6)} ` +
        `(in ${usage.prompt_tokens} × $${model.pricing.prompt.times(1_000_000).toNumber()}/1M ` +
        `+ out ${usage.completion_tokens} × $${model.pricing.completion.times(1_000_000).toNumber()}/1M)`
      );

      // Update session total cost
      session.totalCost = (session.totalCost || 0) + requestCost;
      this.emit('costUpdated', projectId, session.totalCost);

      // Accumulate cost to project total
      await this.accumulateProjectCost(projectId, requestCost);
    } catch (error) {
      console.warn('Failed to calculate session cost:', error);
    }
  }

  /**
   * Save session history to file
   */
  private async saveSessionHistory(projectId: string): Promise<void> {
    const session = this.sessions.get(projectId);
    if (!session) return;

    try {
      const config = this.getConfig();
      const dotAI = new DotAI(this.fs, `${config.fsPathProjects}/${session.projectId}`);
      // Cast to ChatCompletionMessageParam[] - user messages with image arrays are valid
      await dotAI.setHistory(session.sessionName, session.messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[]);
    } catch (error) {
      console.warn('Failed to save session history:', error);
    }
  }

  /**
   * Save finish reason to file
   */
  private async saveFinishReason(projectId: string, finishReason: string | null): Promise<void> {
    try {
      const config = this.getConfig();
      const dotAI = new DotAI(this.fs, `${config.fsPathProjects}/${projectId}`);
      await dotAI.writeFinishReason(finishReason);
    } catch (error) {
      console.warn('Failed to save finish reason:', error);
    }
  }

  /**
   * Accumulate request cost to the project's total cost file
   */
  private async accumulateProjectCost(projectId: string, requestCost: number): Promise<void> {
    try {
      const config = this.getConfig();
      const dotAI = new DotAI(this.fs, `${config.fsPathProjects}/${projectId}`);

      // Read current project total
      const currentTotal = await dotAI.readCost();

      // Add this request's cost
      const newTotal = currentTotal + requestCost;

      // Write back the new total
      await dotAI.writeCost(newTotal);
    } catch (error) {
      console.warn('Failed to accumulate project cost:', error);
    }
  }

  /**
   * Simplified event system
   */
  on<K extends keyof SessionManagerEvents>(event: K, listener: SessionManagerEvents[K]): void {
    if (!this.listeners[event]) this.listeners[event] = new Set();
    this.listeners[event]!.add(listener as (...args: unknown[]) => void);
  }

  off<K extends keyof SessionManagerEvents>(event: K, listener: SessionManagerEvents[K]): void {
    this.listeners[event]?.delete(listener as (...args: unknown[]) => void);
  }

  emit<K extends keyof SessionManagerEvents>(event: K, ...args: Parameters<SessionManagerEvents[K]>): void {
    this.listeners[event]?.forEach(listener => {
      try {
        listener(...args);
      } catch (error) {
        console.error('Event listener error:', error);
      }
    });
  }

  /**
   * Cleanup - stop all sessions and clear data
   */
  async cleanup(): Promise<void> {
    this.sessions.forEach((_, projectId) => this.stopGeneration(projectId));

    this.sessions.clear();
    this.listeners = {};
  }
}