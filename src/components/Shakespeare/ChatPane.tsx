import { useState, useRef, useEffect, forwardRef, useImperativeHandle, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OnboardingDialog } from '@/components/OnboardingDialog';
import { ChevronDown, Play } from 'lucide-react';
import { useAISettings } from '@/hooks/useAISettings';
import { useFS } from '@/hooks/useFS';
import { useFSPaths } from '@/hooks/useFSPaths';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useKeepAlive } from '@/hooks/useKeepAlive';
import { useAppContext } from '@/hooks/useAppContext';
import { useAIChat } from '@/hooks/useAIChat';
import { useProviderModels } from '@/hooks/useProviderModels';
import { useSessionManager } from '@/hooks/useSessionManager';
import { useMCPTools } from '@/hooks/useMCPTools';
import { useQueryClient } from '@tanstack/react-query';
import { AIMessageItem } from '@/components/AIMessageItem';
import { ToolCallDisplay } from '@/components/ToolCallDisplay';
import { ReadTool } from '@/lib/tools/ReadTool';
import { WriteTool } from '@/lib/tools/WriteTool';
import { EditTool } from '@/lib/tools/EditTool';
import { GlobTool } from '@/lib/tools/GlobTool';
import { GrepTool } from '@/lib/tools/GrepTool';
import { NpmAddPackageTool } from '@/lib/tools/NpmAddPackageTool';
import { NpmRemovePackageTool } from '@/lib/tools/NpmRemovePackageTool';
import { GitCommitTool } from '@/lib/tools/GitCommitTool';
import { BuildProjectTool } from '@/lib/tools/BuildProjectTool';
import { NostrReadNipTool } from '@/lib/tools/NostrReadNipTool';
import { NostrFetchEventTool } from '@/lib/tools/NostrFetchEventTool';
import { NostrReadKindTool } from '@/lib/tools/NostrReadKindTool';
import { NostrReadTagTool } from '@/lib/tools/NostrReadTagTool';
import { NostrReadProtocolTool } from '@/lib/tools/NostrReadProtocolTool';
import { NostrReadNipsIndexTool } from '@/lib/tools/NostrReadNipsIndexTool';
import { NostrGenerateKindTool } from '@/lib/tools/NostrGenerateKindTool';
import { NostrPublishEventsTool } from '@/lib/tools/NostrPublishEventsTool';
import { NostrEncodeTool } from '@/lib/tools/NostrEncodeTool';
import { NostrDecodeTool } from '@/lib/tools/NostrDecodeTool';
import { BlossomUploadTool } from '@/lib/tools/BlossomUploadTool';
import { ShellTool } from '@/lib/tools/ShellTool';
import { ReadConsoleMessagesTool } from '@/lib/tools/ReadConsoleMessagesTool';
import { SkillTool } from '@/lib/tools/SkillTool';
import { GenerateImageTool } from '@/lib/tools/GenerateImageTool';
import { EditImageTool } from '@/lib/tools/EditImageTool';
import { ViewAvailableModelsTool } from '@/lib/tools/ViewAvailableModelsTool';
import { ConfigureImageGenerationTool } from '@/lib/tools/ConfigureImageGenerationTool';
import { WebFetchTool } from '@/lib/tools/WebFetchTool';
import { WebSearchTool } from '@/lib/tools/WebSearchTool';
import { createMCPTools } from '@/lib/tools/MCPTool';
import { TodoWriteTool } from '@/lib/tools/TodoWriteTool';
import { TodoReadTool } from '@/lib/tools/TodoReadTool';
import { AppTool } from '@/lib/tools/AppTool';
import { useEconomyMode } from '@/hooks/useEconomyMode';
import { usePromptCaching } from '@/hooks/usePromptCaching';
import { useQueuedMessages } from '@/hooks/useQueuedMessages';
import { QueuedMessages } from '@/components/Shakespeare/QueuedMessages';
import { useSendReasoning } from '@/hooks/useSendReasoning';
import { aiCreditsQueryKey, useAICredits } from '@/hooks/useAICredits';
import { isPPQProvider } from '@/lib/ppq';
import { NostrReadCustomNipTool } from '@/lib/tools/NostrReadCustomNipTool';
import { ReadBipTool } from '@/lib/tools/ReadBipTool';
import { ReadBoltTool } from '@/lib/tools/ReadBoltTool';
import { ReadBudTool } from '@/lib/tools/ReadBudTool';
import { ReadCordTool } from '@/lib/tools/ReadCordTool';
import { ReadMipTool } from '@/lib/tools/ReadMipTool';
import { ReadNutTool } from '@/lib/tools/ReadNutTool';
import { ReadCyberspaceTool } from '@/lib/tools/ReadCyberspaceTool';
import { ProjectPreviewConsoleError, clearConsoleMessages } from '@/lib/consoleMessages';
import { toolToOpenAI } from '@/lib/tools/openai-adapter';
import { Tool } from '@/lib/tools/Tool';
import OpenAI from 'openai';
import { useGit } from '@/hooks/useGit';
import { Quilly } from '@/components/Quilly';
import { ShakespeareLogo } from '@/components/ShakespeareLogo';
import { ChatInput, SlashCommand } from '@/components/Shakespeare/ChatInput';
import { BuildProgressIndicator } from '@/components/Shakespeare/BuildProgressIndicator';
import { ToolsDialog } from '@/components/Shakespeare/ToolsDialog';
import { buildMessageContent } from '@/lib/buildMessageContent';
import { DotAI } from '@/lib/DotAI';
import { parseProviderModel } from '@/lib/parseProviderModel';
import { DEFAULT_FAL_FALLBACK_MODEL, getFalImageModels, isFalProvider, resolveImageModel } from '@/lib/falai';
import type { AIProvider } from '@/contexts/AISettingsContext';
import type { ImageGenerationTarget } from '@/lib/tools/GenerateImageTool';
import { AIMessage } from '@/lib/SessionManager';
import { getAllSkills } from '@/lib/skills';
import { NewChatDialog } from '@/components/NewChatDialog';
import { buildContextCarryOverNote } from '@/lib/chatContextCarryOver';
import { parsePartialJsonObject } from '@/lib/partialJson';

// Clean interfaces now handled by proper hooks

interface ChatPaneProps {
  projectId: string;
  onNewChat: () => void;
  onFirstInteraction?: () => void;
  onLoadingChange?: (isLoading: boolean) => void;
  isLoading?: boolean;
  isBuildLoading?: boolean;
  consoleError?: ProjectPreviewConsoleError | null;
  onDismissConsoleError?: () => void;
}

export interface ChatPaneRef {
  startNewSession: () => void;
}

export const ChatPane = forwardRef<ChatPaneRef, ChatPaneProps>(({
  projectId,
  onNewChat,
  onFirstInteraction,
  onLoadingChange,
  isLoading: externalIsLoading,
  isBuildLoading: externalIsBuildLoading,
  consoleError,
  onDismissConsoleError,
}, ref) => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { fs } = useFS();
  const { git } = useGit();
  const { user } = useCurrentUser();
  const { models } = useProviderModels();
  const { config } = useAppContext();
  const { projectsPath, tmpPath, pluginsPath } = useFSPaths();
  const queryClient = useQueryClient();
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const scrolledProjectsRef = useRef(new Set<string>());
  const shouldScrollToBottomRef = useRef(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const [aiError, setAIError] = useState<Error | null>(null);

  // Economy mode — per-project credit-saving toggle
  const { economyMode, toggleEconomyMode } = useEconomyMode(projectId);
  const { promptCaching, setPromptCaching } = usePromptCaching(projectId);
  const togglePromptCaching = () => setPromptCaching(!promptCaching);
  const { queuedMessages, removeQueuedMessage } = useQueuedMessages(projectId);

  // Send reasoning history — per-project toggle for reasoning-context providers
  const { sendReasoning, toggleSendReasoning } = useSendReasoning(projectId);
  const [templateInfo, setTemplateInfo] = useState<{ name: string; description: string; url: string } | null>(null);
  const [showTemplateInfo, setShowTemplateInfo] = useState(false);
  const [showToolsDialog, setShowToolsDialog] = useState(false);
  const [availableSkills, setAvailableSkills] = useState<Array<{ name: string; description: string; path: string; plugin: string }>>([]);
  const [showNewChatDialog, setShowNewChatDialog] = useState(false);

  // Determine which error to show - AI errors take priority over console errors
  // since they are more immediately relevant to the user's current action
  const displayError = aiError || consoleError;

  // Use external state if provided, otherwise default to false
  const isBuildLoading = externalIsBuildLoading || false;
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const aiSettings = useAISettings();
  const { isConfigured, settings, addRecentlyUsedModel, isLoading: isLoadingSettings } = aiSettings;
  const [providerModel, setProviderModel] = useState(() => {
    // Initialize with first recently used model if available, otherwise empty
    return settings.recentlyUsedModels?.[0] || '';
  });
  // State to control model selector dropdown
  const [isModelSelectorOpen, setIsModelSelectorOpen] = useState(false);
  const [shouldAutostart, setShouldAutostart] = useState(false);
  const autostartedRef = useRef(false);

  // Memoize model selector onChange handler to prevent unnecessary re-renders
  const handleModelChange = useCallback((newModel: string) => {
    setProviderModel(newModel);
  }, []);

  useEffect(() => {
    if (!providerModel && settings.recentlyUsedModels?.length) {
      setProviderModel(settings.recentlyUsedModels[0]);
    }
  }, [providerModel, settings.recentlyUsedModels]);

  useEffect(() => {
    const urlModel = searchParams.get('model');
    const autostart = searchParams.get('autostart');

    if (urlModel && !providerModel) {
      setProviderModel(urlModel);
    }
    if (autostart === 'true') {
      setShouldAutostart(true);
    }

    // Clear the autostart and model parameters
    const newSearchParams = new URLSearchParams(searchParams);
    newSearchParams.delete('autostart');
    newSearchParams.delete('model');
    setSearchParams(newSearchParams, { replace: true });
  }, [providerModel, searchParams, setSearchParams])

  // Reset error state when navigating between projects and switching models
  useEffect(() => {
    setAIError(null);
  }, [projectId, providerModel]);

  // Initialize AI chat with tools
  const cwd = `${projectsPath}/${projectId}`;
  const esmUrlRef = useRef(config.esmUrl);
  const sessionManager = useSessionManager();

  // Callback to emit file changes for auto-build
  const handleFileChanged = useCallback((filePath: string) => {
    // Emit the fileChanged event through the session manager
    sessionManager.emit('fileChanged', projectId, filePath);
  }, [sessionManager, projectId]);

  // Callback to trigger sync after git commits
  const handleCommit = useCallback(() => {
    // Invalidate the git-sync query to trigger an immediate sync
    queryClient.invalidateQueries({ queryKey: ['git-sync', cwd] });
  }, [queryClient, cwd]);

  // Load available skills
  useEffect(() => {
    const loadSkills = async () => {
      const skills = await getAllSkills(fs, pluginsPath, cwd);
      setAvailableSkills(skills);
    };
    
    loadSkills().catch(err => {
      console.error('Failed to load skills:', err);
      setAvailableSkills([]);
    });
  }, [fs, pluginsPath, cwd]);

  // Fetch MCP tools
  const { tools: mcpOpenAITools, clients: mcpClients } = useMCPTools();

  // Separate built-in tools from MCP tools for clarity
  const builtInTools = useMemo(() => {
    const tools: Record<string, Tool<unknown>> = {
      // File operation tools (OpenCode-compatible API)
      read: new ReadTool(fs, cwd, { projectsPath }),
      write: new WriteTool(fs, cwd, { projectsPath, tmpPath, onFileChanged: handleFileChanged }),
      edit: new EditTool(fs, cwd, { projectsPath, tmpPath, onFileChanged: handleFileChanged }),
      glob: new GlobTool(fs, cwd),
      grep: new GrepTool(fs, cwd),
      
      // Other tools
      git_commit: new GitCommitTool(fs, cwd, git, { onCommit: handleCommit }),
      npm_add_package: new NpmAddPackageTool(fs, cwd),
      npm_remove_package: new NpmRemovePackageTool(fs, cwd),
      build_project: new BuildProjectTool(fs, cwd, esmUrlRef.current),
      nostr_read_nip: new NostrReadNipTool(),
      nostr_fetch_event: new NostrFetchEventTool(),
      nostr_read_kind: new NostrReadKindTool(),
      nostr_read_tag: new NostrReadTagTool(),
      nostr_read_protocol: new NostrReadProtocolTool(),
      nostr_read_nips_index: new NostrReadNipsIndexTool(),
      nostr_generate_kind: new NostrGenerateKindTool(),
      nostr_publish_events: new NostrPublishEventsTool(),
      nostr_encode: new NostrEncodeTool(),
      nostr_decode: new NostrDecodeTool(),
      nostr_read_custom_nip: new NostrReadCustomNipTool(),
      read_bip: new ReadBipTool(),
      read_bolt: new ReadBoltTool(),
      read_bud: new ReadBudTool(),
      read_cord: new ReadCordTool(),
      read_mip: new ReadMipTool(),
      read_nut: new ReadNutTool(),
      read_cyberspace: new ReadCyberspaceTool(),
      blossom_upload: new BlossomUploadTool(fs, cwd, user?.signer),
      shell: new ShellTool(fs, cwd, git, config.corsProxy, user?.signer),
      read_console_messages: new ReadConsoleMessagesTool({ cwd }),
      skill: new SkillTool(fs, availableSkills),
      webfetch: new WebFetchTool({ corsProxy: config.corsProxy }),
      websearch: new WebSearchTool(),
      todowrite: new TodoWriteTool(fs, projectId, { projectsPath }),
      todoread: new TodoReadTool(fs, projectId, { projectsPath }),
      app: new AppTool(
        fs,
        cwd,
        user?.signer,
        user?.pubkey,
        config.relayMetadata.relays.filter(r => r.write).map(r => r.url),
      ),
    };

    // fal.ai model paths cannot be discovered via an OpenAI-compatible model
    // list, so surface the preset + configured fal.ai paths as synthetic entries
    const falProvider = settings.providers.find(isFalProvider);
    const modelsWithFal = falProvider
      ? [...models, ...getFalImageModels(falProvider, settings.imageModel, settings.imageModelFallback)]
      : models;

    // Resolve the effective image model: the explicit setting, or the fal.ai
    // preset main model when a fal.ai provider is configured (the paths are
    // preset in Settings > AI and may never have been persisted)
    const { main: effectiveImageModel, fallback: fallbackImageModel } = resolveImageModel(settings);

    let imageTarget: { provider: AIProvider; model: string; mode: 'chat' | 'image' } | undefined;

    if (effectiveImageModel) {
      try {
        const { provider, model } = parseProviderModel(effectiveImageModel, settings.providers);

        // Find the model data to determine the generation mode
        const providerModel = modelsWithFal.find(m => m.fullId === effectiveImageModel);

        // Determine mode: 'chat' if model supports image output modality, otherwise 'image'
        let mode: 'chat' | 'image' = 'image';

        if (providerModel?.type) {
          switch (providerModel.type) {
            case 'chat':
              mode = 'chat';
              break;
            case 'image':
              mode = 'image';
              break;
          }
        } else if (providerModel?.modalities?.includes('image')) {
          mode = 'chat';
        }

        imageTarget = { provider, model, mode };
      } catch (error) {
        console.warn('Failed to parse imageModel:', error);
      }
    }

    // Add generate_image tool if an image model is configured (or resolvable)
    if (imageTarget) {
      const { provider, model, mode } = imageTarget;

      // Resolve the fallback image model (used when the main model fails)
      let fallback: ImageGenerationTarget | undefined;
      if (fallbackImageModel) {
        try {
          const parsed = parseProviderModel(fallbackImageModel, settings.providers);
          fallback = { provider: parsed.provider, model: parsed.model };
        } catch (fallbackError) {
          console.warn('Failed to parse imageModelFallback:', fallbackError);
        }
      }

      // fal.ai providers always get a fallback (preset default) unless the
      // main model already is the fallback model
      if (!fallback && isFalProvider(provider) && model !== DEFAULT_FAL_FALLBACK_MODEL) {
        fallback = { provider, model: DEFAULT_FAL_FALLBACK_MODEL };
      }

      const generateImage = new GenerateImageTool(
        fs,
        tmpPath,
        provider,
        model,
        mode,
        user,
        config.corsProxy,
        fallback
      );
      tools.generate_image = generateImage;

      // Editing reuses the configured image model, so it exists exactly when
      // generation does — and shares its fallback chain.
      tools.edit_image = new EditImageTool(fs, cwd, generateImage);
    } else {
      // If image generation is not configured, provide tools to help configure it
      tools.view_available_models = new ViewAvailableModelsTool(
        modelsWithFal,
        settings.imageModel
      );
      tools.configure_image_generation = new ConfigureImageGenerationTool(
        aiSettings,
        modelsWithFal
      );
    }

    return tools;
  }, [fs, git, cwd, user, projectsPath, tmpPath, config.corsProxy, config.relayMetadata, settings, aiSettings, models, handleFileChanged, handleCommit, projectId, availableSkills]);

  // MCP tools wrapped for execution
  const mcpToolWrappers = useMemo(() => createMCPTools(mcpClients), [mcpClients]);

  // Get the set of disabled built-in tools from settings
  const disabledBuiltinTools = useMemo(
    () => new Set(settings.disabledBuiltinTools ?? []),
    [settings.disabledBuiltinTools],
  );

  // Combined tool executors (for SessionManager to call), with disabled tools filtered out
  const customTools = useMemo(() => {
    const filtered: Record<string, Tool<unknown>> = {};
    for (const [name, tool] of Object.entries(builtInTools)) {
      if (!disabledBuiltinTools.has(name)) {
        filtered[name] = tool;
      }
    }
    return {
      ...filtered,
      ...mcpToolWrappers,
    };
  }, [builtInTools, mcpToolWrappers, disabledBuiltinTools]);

  // Convert tools to OpenAI format for AI provider
  const tools = useMemo(() => {
    const result: Record<string, OpenAI.Chat.Completions.ChatCompletionTool> = {};

    // Convert built-in tools to OpenAI format, skipping disabled ones
    for (const [name, tool] of Object.entries(builtInTools)) {
      if (!disabledBuiltinTools.has(name)) {
        result[name] = toolToOpenAI(name, tool as Tool<unknown>);
      }
    }

    // Add MCP tools (already in OpenAI format from useMCPTools)
    Object.assign(result, mcpOpenAITools);

    return result;
  }, [builtInTools, mcpOpenAITools, disabledBuiltinTools]);

  // Keep-alive functionality to prevent tab throttling during AI processing
  const { updateMetadata, isActive: keepAliveActive } = useKeepAlive({
    enabled: externalIsLoading || isBuildLoading,
    title: 'Marlowe',
    artist: `Working on ${projectId}...`,
    artwork: [
      {
        src: '/marlowe-icon.webp',
        sizes: '512x512',
        type: 'image/png'
      }
    ]
  });

  // Memoize the metadata update callback to avoid unnecessary re-renders
  const onUpdateMetadata = useCallback((title: string, description: string) => {
    updateMetadata(title, description);
  }, [updateMetadata]);

  // Handle AI errors from the SessionManager
  const onAIError = useCallback((error: Error) => {
    setAIError(error);
  }, []);

  const {
    messages,
    streamingMessage,
    isLoading: internalIsLoading,
    isLoadingHistory,
    totalCost,
    lastInputTokens,
    lastFinishReason,
    addMessage,
    sendMessage,
    startGeneration,
    stopGeneration,
    startNewSession: internalStartNewSession,
  } = useAIChat({
    projectId,
    tools,
    customTools,
    onUpdateMetadata,
    onAIError,
  });

  // Check if we should show the template info banner
  useEffect(() => {
    const checkTemplateInfo = async () => {
      try {
        // Only check if we have at least 1 message
        if (messages.length === 0) {
          setShowTemplateInfo(false);
          return;
        }

        const projectCwd = `${projectsPath}/${projectId}`;
        const dotAI = new DotAI(fs, projectCwd);

        // Check if template.json exists
        const template = await dotAI.readTemplate();
        if (!template) {
          setShowTemplateInfo(false);
          return;
        }

        // Check if exactly 1 history file exists
        const historyDirExists = await dotAI.historyDirExists();
        if (!historyDirExists) {
          setShowTemplateInfo(false);
          return;
        }

        const historyDir = `${projectCwd}/.git/ai/history`;
        const files = await fs.readdir(historyDir);
        const historyFiles = files.filter(file => file.endsWith('.jsonl'));

        if (historyFiles.length === 1) {
          setTemplateInfo(template);
          setShowTemplateInfo(true);
        } else {
          setShowTemplateInfo(false);
        }
      } catch (error) {
        console.warn('Failed to check template info:', error);
        setShowTemplateInfo(false);
      }
    };

    checkTemplateInfo();
  }, [fs, projectsPath, projectId, messages.length]);

  // Handle console error help requests
  const handleConsoleErrorHelp = useCallback(async () => {
    const tool = new ReadConsoleMessagesTool({ cwd });
    const toolCallId = `call_${crypto.randomUUID().replace(/-/g, '')}`;

    await addMessage({
      role: 'assistant',
      content: 'Let me take a look at the console messages to help diagnose the issue.',
      tool_calls: [
        {
          id: toolCallId,
          type: 'function',
          function: {
            name: 'read_console_messages',
            arguments: '{}',
          }
        }
      ]
    });

    const result = await tool.execute({ filter: 'error' });

    await addMessage({
      role: 'tool',
      content: result.content,
      tool_call_id: toolCallId,
    });

    await startGeneration(providerModel);
  }, [addMessage, cwd, providerModel, startGeneration]);

  // Handle error dismissal
  const handleErrorDismiss = useCallback(() => {
    if (consoleError && onDismissConsoleError) {
      onDismissConsoleError();
    } else {
      setAIError(null);
    }
  }, [consoleError, onDismissConsoleError]);

  // Use external loading state if provided, otherwise use internal state
  const isLoading = externalIsLoading !== undefined ? externalIsLoading : internalIsLoading;

  // Resolve the currently selected provider (for credit balance display)
  const currentProvider = useMemo(() => {
    if (!providerModel.trim()) return undefined;
    try {
      return parseProviderModel(providerModel, settings.providers).provider;
    } catch {
      return undefined;
    }
  }, [providerModel, settings.providers]);

  // Live credit balance. PayPerQ is polled throughout generation and for a
  // short settling window afterwards because charges can be posted post-hoc.
  /** Consecutive balance failures after which polling gives up. */
  const CREDITS_MAX_FAILURES = 3;
  const ppqProvider = currentProvider && isPPQProvider(currentProvider) ? currentProvider : undefined;
  const ppqScope = ppqProvider ? aiCreditsQueryKey(ppqProvider).join(':') : undefined;
  const { data: creditsData, refetch: refetchCredits } = useAICredits(currentProvider);
  const creditsBalance = creditsData?.amount;
  const wasLoadingRef = useRef(false);
  const creditsFetchingRef = useRef(false);
  /** Consecutive failed balance reads; resets on success. */
  const creditsFailureStreakRef = useRef(0);
  /** Set once the balance endpoint keeps failing, so polling stops. */
  const creditsPollingSuspendedRef = useRef(false);
  const previousPPQBalanceRef = useRef<{ scope: string; projectId: string; balance: number } | null>(null);

  const refreshCredits = useCallback(() => {
    // Do not cancel or stack a slow balance request when the polling interval
    // fires again. React Query still owns caching and error handling.
    if (creditsFetchingRef.current) return;
    creditsFetchingRef.current = true;
    void refetchCredits().then(
      (result) => {
        creditsFetchingRef.current = false;
        if (result.status === 'error') {
          creditsFailureStreakRef.current++;
        } else {
          creditsFailureStreakRef.current = 0;
          creditsPollingSuspendedRef.current = false;
        }
      },
      () => { creditsFetchingRef.current = false; },
    );
  }, [refetchCredits]);

  useEffect(() => {
    const justFinished = wasLoadingRef.current && !isLoading;
    wasLoadingRef.current = isLoading;

    // Poll one balance reading at a time, and give up after a few consecutive
    // failures (provider offline, CORS, endpoint moved) instead of firing a
    // doomed request every two seconds for the whole run.
    const tick = () => {
      if (creditsPollingSuspendedRef.current) return;
      if (creditsFailureStreakRef.current >= CREDITS_MAX_FAILURES) {
        creditsPollingSuspendedRef.current = true;
        return;
      }
      refreshCredits();
    };

    if (isLoading) {
      if (!ppqProvider) return;
      creditsFailureStreakRef.current = 0;
      creditsPollingSuspendedRef.current = false;
      tick();
      const interval = setInterval(tick, 2000);
      return () => clearInterval(interval);
    }

    if (!justFinished) return;

    creditsFailureStreakRef.current = 0;
    creditsPollingSuspendedRef.current = false;
    tick();
    if (ppqProvider) {
      const interval = setInterval(tick, 2000);
      const timeout = setTimeout(() => {
        clearInterval(interval);
      }, 15000);
      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
      };
    }

    // Other credit-bearing providers keep the original post-hoc refresh.
    const timer = setTimeout(tick, 5000);
    return () => clearTimeout(timer);
  }, [isLoading, ppqProvider, refreshCredits]);

  // Reconcile PayPerQ session costs from actual balance deductions instead of
  // token estimates. Balance increases are top-ups/rebases, never negative cost.
  useEffect(() => {
    if (!ppqProvider || !ppqScope || typeof creditsBalance !== 'number') {
      previousPPQBalanceRef.current = null;
      return;
    }

    const previous = previousPPQBalanceRef.current;
    if (!previous || previous.scope !== ppqScope || previous.projectId !== projectId) {
      previousPPQBalanceRef.current = { scope: ppqScope, projectId, balance: creditsBalance };
      return;
    }

    if (previous.balance === creditsBalance) return;

    const deduction = previous.balance - creditsBalance;
    previousPPQBalanceRef.current = { scope: ppqScope, projectId, balance: creditsBalance };

    if (deduction > 0) {
      void sessionManager.addPayPerQBalanceCost(projectId, deduction);
    }
  }, [creditsBalance, projectId, ppqProvider, ppqScope, sessionManager]);

  const resetPPQCostTracking = useCallback(() => {
    wasLoadingRef.current = false;
    previousPPQBalanceRef.current = ppqProvider && ppqScope && typeof creditsBalance === 'number'
      ? { scope: ppqScope, projectId, balance: creditsBalance }
      : null;
  }, [creditsBalance, projectId, ppqProvider, ppqScope]);

  // Calculate context usage percentage
  const currentModel = useMemo(() => {
    if (!providerModel.trim()) return null;
    return models.find(model => model.fullId === providerModel.trim());
  }, [models, providerModel]);

  const contextUsagePercentage = useMemo(() => {
    if (!currentModel?.contextLength || !lastInputTokens) return 0;
    return Math.min((lastInputTokens / currentModel.contextLength) * 100, 100);
  }, [currentModel, lastInputTokens]);

  // Notify parent of loading state changes
  useEffect(() => {
    if (onLoadingChange) {
      onLoadingChange(internalIsLoading);
    }
  }, [internalIsLoading, onLoadingChange]);

  // Timer to detect when AI appears stuck during tool generation
  useEffect(() => {
    // Start a 2-second timer
    const timer = streamingMessage
      ? setTimeout(() => setIsStuck(true), 2000)
      : undefined;

    return () => {
      setIsStuck(false);
      clearTimeout(timer);
    };
  }, [streamingMessage]);

  // Function to scroll to bottom
  const scrollToBottom = useCallback(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, []);

  // Function to open model selector dropdown
  const openModelSelector = useCallback(() => {
    setIsModelSelectorOpen(true);
  }, []);

  // Scroll to bottom when any error occurs (AI error or console error)
  useEffect(() => {
    if (displayError) {
      scrollToBottom();
    }
  }, [displayError, scrollToBottom]);

  // Check for autostart parameter and trigger AI generation
  useEffect(() => {
    if (autostartedRef.current) return;

    if (shouldAutostart && providerModel && isConfigured) {
      // Start AI generation
      addRecentlyUsedModel(providerModel);
      startGeneration(providerModel);
      autostartedRef.current = true;
    }
  }, [addRecentlyUsedModel, isConfigured, providerModel, shouldAutostart, startGeneration]);

  // Simple scroll event listener
  useEffect(() => {
    const container = scrollAreaRef.current;
    if (!container) return;

    const handleScroll = () => {
      const threshold = 100;
      const isNearBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - threshold;
      const hasScrollableContent = container.scrollHeight > container.clientHeight;

      setShowScrollToBottom(!isNearBottom && hasScrollableContent);
    };

    container.addEventListener('scroll', handleScroll);

    // Check immediately
    handleScroll();

    return () => {
      container.removeEventListener('scroll', handleScroll);
    };
  }, [messages]); // Re-run when messages change to ensure proper setup

  useEffect(() => {
    if (scrollAreaRef.current && (messages || streamingMessage)) {
      const threshold = 100;
      const container = scrollAreaRef.current;
      const isNearBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - threshold;

      // Auto-scroll if:
      // 1. User just sent a message (shouldScrollToBottomRef is true), OR
      // 2. User was already near the bottom
      if (shouldScrollToBottomRef.current || isNearBottom) {
        // Double requestAnimationFrame ensures scroll happens after layout and paint
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (scrollAreaRef.current) {
              scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
            }
          });
        });
        shouldScrollToBottomRef.current = false; // Reset the flag
      }
    }
  }, [messages, streamingMessage, isLoading]);

  // Remove project from scrolled set when loading starts (so it can scroll again after loading)
  useEffect(() => {
    if (isLoadingHistory) {
      scrolledProjectsRef.current.delete(projectId);
    }
  }, [projectId, isLoadingHistory]);

  // Scroll to bottom when first visiting a project (including page refresh)
  useEffect(() => {
    if (projectId && !scrolledProjectsRef.current.has(projectId) && !isLoadingHistory && messages.length > 0) {
      // Use double RAF to ensure DOM is fully rendered after isLoadingHistory becomes false
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollToBottom();
          scrolledProjectsRef.current.add(projectId);
        });
      });
    }
  }, [projectId, isLoadingHistory, messages.length, scrollToBottom]);

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) {
      setIsDragOver(true);
    }
  }, [isDragOver]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Only reset drag state if we're actually leaving the container
    // This prevents flickering when dragging over child elements
    const container = e.currentTarget;
    const relatedTarget = e.relatedTarget as Node;

    if (!container.contains(relatedTarget)) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleSend = useCallback(async (input: string, attachedFiles: File[]) => {
    if ((!input.trim() && attachedFiles.length === 0) || isLoading) return;

    // If AI is not configured, show onboarding dialog
    if (!isConfigured) {
      setShowOnboarding(true);
      return;
    }

    // If configured but no model selected, don't proceed
    if (!providerModel.trim()) return;

    setAIError(null);

    const modelToUse = providerModel.trim();

    // Build message content from input and attached files
    // Images are converted to base64-encoded data URLs
    const messageContent = await buildMessageContent(
      input,
      attachedFiles,
      fs,
      tmpPath
    );

    // Add model to recently used when sending a message
    addRecentlyUsedModel(modelToUse);

    // Mark that we should scroll to bottom when the message is added
    shouldScrollToBottomRef.current = true;

    await sendMessage(messageContent, modelToUse);
  }, [addRecentlyUsedModel, fs, isConfigured, isLoading, providerModel, sendMessage, tmpPath]);

  // Handle textarea focus - show onboarding if not configured
  const handleTextareaFocus = useCallback(() => {
    if (!isConfigured) {
      setShowOnboarding(true);
    }
    if (onFirstInteraction) {
      onFirstInteraction();
    }
  }, [isConfigured, onFirstInteraction]);

  // Handle first user interaction to enable audio context
  const handleFirstInteraction = useCallback(() => {
    // This will be handled automatically by the useKeepAlive hook
    // when isLoading becomes true after user interaction
    if (onFirstInteraction) {
      onFirstInteraction();
    }
  }, [onFirstInteraction]);

  // Open the new-chat confirmation dialog instead of clearing immediately,
  // so the user can choose to carry over context from the current chat.
  const requestNewChat = useCallback(() => {
    setShowNewChatDialog(true);
  }, []);

  const handleStartFresh = useCallback(() => {
    setShowNewChatDialog(false);
    resetPPQCostTracking();
    internalStartNewSession();
    onNewChat();
  }, [internalStartNewSession, onNewChat, resetPPQCostTracking]);

  const handleCarryOverContext = useCallback(() => {
    setShowNewChatDialog(false);
    resetPPQCostTracking();
    const carryOverNote = buildContextCarryOverNote(messages);
    internalStartNewSession(carryOverNote);
    onNewChat();
  }, [internalStartNewSession, onNewChat, messages, resetPPQCostTracking]);

  // Slash commands
  const slashCommands: SlashCommand[] = [
    {
      name: 'new',
      description: 'Start a new chat session',
      action: requestNewChat,
    },
    {
      name: 'tools',
      description: "View the current session's available tools",
      action: () => setShowToolsDialog(true),
    },
  ];

  // Expose startNewSession function via ref
  useImperativeHandle(ref, () => ({
    startNewSession: () => {
      requestNewChat();
    }
  }), [requestNewChat]);

  /** Render streaming message, loading skeleton, or tool loading state */
  const renderStreamingMessage = () => {
    if (streamingMessage) {
      const streamingToolCall = streamingMessage.tool_calls?.[0];
      return (
        <>
          {/* Show streaming message if text is streaming */}
          {(streamingMessage.content || streamingMessage.reasoning_content) && (
            <AIMessageItem
              key="streaming-message"
              message={streamingMessage}
              isCurrentlyLoading={isLoading}
              projectId={projectId}
            />
          )}
          {/* Show tool call in "calling" state if streaming tool call is in progress */}
          {(streamingToolCall?.type === 'function') ? (
            <ToolCallDisplay
              key="tool-calls-loading"
              toolName={streamingToolCall.function.name}
              toolArgs={parsePartialJsonObject(streamingToolCall.function.arguments)}
              state="calling"
              projectId={projectId}
            />
          ) : (
            <>
              {/* Show loading skeleton if AI appears stuck generating tools */}
              {isStuck && (
                <div key="stuck-loading-skeleton" className="flex">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )
    }

    const lastMessage = messages[messages.length - 1] as AIMessage | undefined;
    const lastToolCall = lastMessage?.role === 'assistant' ? lastMessage?.tool_calls?.[0] : undefined;

    // Show tool call in "waiting" state if last tool call is still executing
    if (lastToolCall?.type === 'function') {
      return (
        <ToolCallDisplay
          key="tool-running-loading"
          toolName={lastToolCall.function.name}
          toolArgs={parsePartialJsonObject(lastToolCall.function.arguments)}
          state="waiting"
          projectId={projectId}
        />
      );
    }

    // Fallback skeleton if AI is loading
    if (isLoading) {
      return (
        <div key="streaming-loading" className="flex">
          <div className="flex-1 min-w-0">
            <div className="text-sm space-y-2">
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        </div>
      );
    }
  };

  return (
    <div className="h-full flex flex-col relative">

      <div className="flex-1 overflow-y-scroll overflow-x-hidden" ref={scrollAreaRef}>
        <div className="p-4 space-y-4">
          {/* Template info banner - shown when conditions are met */}
          {showTemplateInfo && templateInfo && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase tracking-wide">
              <div className="flex-1 h-px bg-border" />
              <span>
                Vibing with{' '}
                <a
                  href={templateInfo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground transition-colors"
                >
                  {templateInfo.name}
                </a>
              </span>
              <div className="flex-1 h-px bg-border" />
            </div>
          )}

          {/* Loading skeleton while loading history */}
          {isLoadingHistory && (
            <div className="space-y-6">
              {/* User message skeleton */}
              <div className="flex justify-end py-6">
                <div className="max-w-[80%] bg-secondary rounded-2xl rounded-br-md px-4 py-3">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-64" />
                    <Skeleton className="h-4 w-48" />
                  </div>
                </div>
              </div>

              {/* Assistant message skeleton */}
              <div className="flex py-6">
                <div className="flex-1 min-w-0">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-4/5" />
                  </div>
                </div>
              </div>

              {/* Another user message skeleton */}
              <div className="flex justify-end py-6">
                <div className="max-w-[80%] bg-secondary rounded-2xl rounded-br-md px-4 py-3">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-56" />
                  </div>
                </div>
              </div>

              {/* Another assistant message skeleton */}
              <div className="flex py-6">
                <div className="flex-1 min-w-0">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-11/12" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Empty state when no messages and not loading */}
          {!isLoadingHistory && messages.length === 0 && !streamingMessage && !isLoading && (
            <div className="flex-1 flex items-center justify-center min-h-[400px]">
              <div className="text-center space-y-4 max-w-md mx-auto">
                <div className="mb-6">
                  <ShakespeareLogo className="w-16 h-16 mx-auto" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-2 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                    {t('welcomeToShakespeare')}
                  </h3>
                  <p className="text-muted-foreground mb-6 leading-relaxed">
                    {t('aiAssistantReady')}
                  </p>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>{t('askMeFeatures')}</p>
                    <p>{t('requestEdits')}</p>
                    <p>{t('getHelp')}</p>
                    <p>{t('buildDeploy')}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!isLoadingHistory && messages.map((message, index) => {
            // Find the corresponding tool call for tool messages
            let toolCall: OpenAI.Chat.Completions.ChatCompletionMessageToolCall | undefined = undefined;
            if (message.role === 'tool') {
              // Look backwards to find the assistant message with matching tool call
              for (let i = index - 1; i >= 0; i--) {
                const prevMessage = messages[i];
                if (prevMessage.role === 'assistant' && 'tool_calls' in prevMessage && prevMessage.tool_calls) {
                  toolCall = prevMessage.tool_calls.find(tc => tc.id === message.tool_call_id);
                  if (toolCall) break;
                }
              }
            }

            return (
              <AIMessageItem
                key={`${index}-${message.role}-${typeof message.content === 'string' ? message.content.slice(0, 50) : 'content'}`}
                message={message}
                toolCall={toolCall}
                projectId={projectId}
              />
            );
          })}

          {!isLoadingHistory && renderStreamingMessage()}

          {/* Resume button - shown when not loading and finish reason is not "stop" or "length" (or no finish reason) */}
          {!isLoadingHistory && !isLoading && (!lastFinishReason || (lastFinishReason !== 'stop' && lastFinishReason !== 'length')) && messages.length > 0 && (
            <div className="flex justify-center py-4">
              <Button
                onClick={() => startGeneration(providerModel)}
                variant="outline"
                size="sm"
                disabled={!providerModel.trim() || !isConfigured}
                className="gap-2"
              >
                <Play className="h-4 w-4" />
                {t('resume')}
              </Button>
            </div>
          )}

          {/* Error Alert (Console or AI) - Don't show while assistant is loading */}
          {displayError && !isLoading && (
            <Quilly
              error={displayError}
              onDismiss={handleErrorDismiss}
              onNewChat={requestNewChat}
              onOpenModelSelector={openModelSelector}
              onTryAgain={() => startGeneration(providerModel)}
              onRequestConsoleErrorHelp={handleConsoleErrorHelp}
              onClearConsole={clearConsoleMessages}
              providerModel={providerModel}
            />
          )}
        </div>
      </div>

      {/* Scroll to bottom button */}
      {showScrollToBottom && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-10">
          <Button
            onClick={scrollToBottom}
            size="sm"
            variant="secondary"
            className="h-10 w-10 rounded-full shadow-lg border bg-background/80 backdrop-blur-sm hover:bg-background/90 transition-all duration-200"
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Live build progress - visible in the chat even when the preview pane
          is not mounted (e.g. the small-screen tab layout) */}
      <BuildProgressIndicator projectId={projectId} className="border-t px-4 py-2" />

      {/* Messages written while the AI was working, waiting for their turn */}
      <QueuedMessages messages={queuedMessages} onRemove={removeQueuedMessage} />

      <ChatInput
        key={projectId}
        projectId={projectId}
        isLoading={isLoading}
        isConfigured={isConfigured}
        isLoadingSettings={isLoadingSettings}
        providerModel={providerModel}
        onProviderModelChange={handleModelChange}
        onSend={handleSend}
        onStop={stopGeneration}
        onFocus={handleTextareaFocus}
        onFirstInteraction={handleFirstInteraction}
        isModelSelectorOpen={isModelSelectorOpen}
        onModelSelectorOpenChange={setIsModelSelectorOpen}
        contextUsagePercentage={contextUsagePercentage}
        currentModelContextLength={currentModel?.contextLength}
        lastInputTokens={lastInputTokens}
        totalCost={totalCost}
        creditsBalance={creditsBalance}
        keepAliveActive={keepAliveActive}
        isDragOver={isDragOver}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        slashCommands={slashCommands}
        onNewChat={requestNewChat}
        economyMode={economyMode}
        onToggleEconomyMode={toggleEconomyMode}
        promptCaching={promptCaching}
        onTogglePromptCaching={togglePromptCaching}
        sendReasoning={sendReasoning}
        onToggleSendReasoning={toggleSendReasoning}
      />

      {/* Onboarding Dialog */}
      <OnboardingDialog
        open={showOnboarding}
        onOpenChange={setShowOnboarding}
      />

      {/* Tools Dialog */}
      <ToolsDialog
        open={showToolsDialog}
        onOpenChange={setShowToolsDialog}
        tools={tools}
      />

      {/* New Chat Confirmation Dialog */}
      <NewChatDialog
        open={showNewChatDialog}
        onOpenChange={setShowNewChatDialog}
        hasPriorContext={messages.some((m) => m.role === 'user' || m.role === 'assistant')}
        onStartFresh={handleStartFresh}
        onCarryOverContext={handleCarryOverContext}
      />
    </div>
  );
});
