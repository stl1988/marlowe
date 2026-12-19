import { useState, useCallback, memo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { CircularProgress } from '@/components/ui/circular-progress';
import { FileAttachment } from '@/components/ui/file-attachment';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Square, ArrowUp, PlusSquare, AlertTriangle, Leaf, Wallet, BrainCircuit, AudioLines, Database } from 'lucide-react';
import { ModelSelector } from '@/components/ModelSelector';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useAISettings } from '@/hooks/useAISettings';
import type { ThinkingLevel } from '@/contexts/AISettingsContext';
import { Brain } from 'lucide-react';
import { readChatDraft, writeChatDraft } from '@/lib/chatDrafts';

export interface SlashCommand {
  name: string;
  description: string;
  action: () => void;
}

interface ChatInputProps {
  /** Unsent text is saved per project (see `lib/chatDrafts`). */
  projectId: string;
  isLoading: boolean;
  isConfigured: boolean;
  isLoadingSettings: boolean;
  providerModel: string;
  onProviderModelChange: (model: string) => void;
  onSend: (input: string, files: File[]) => void;
  onStop: () => void;
  onFocus: () => void;
  onFirstInteraction: () => void;
  isModelSelectorOpen: boolean;
  onModelSelectorOpenChange: (open: boolean) => void;
  contextUsagePercentage: number;
  currentModelContextLength?: number;
  lastInputTokens?: number;
  totalCost: number;
  /** Remaining credit balance for the current provider (e.g. PayPerQ), if available */
  creditsBalance?: number;
  /** Whether background keep-alive audio is actually playing. */
  keepAliveActive?: boolean;
  isDragOver: boolean;
  onDragEnter: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  slashCommands?: SlashCommand[];
  onNewChat?: () => void;
  economyMode?: boolean;
  onToggleEconomyMode?: () => void;
  /** Whether the system prompt is cached for the session (opt-in). */
  promptCaching?: boolean;
  onTogglePromptCaching?: () => void;
  /** Whether reasoning traces are sent back to the provider (default: false) */
  sendReasoning?: boolean;
  onToggleSendReasoning?: () => void;
}

const THINKING_LABELS: Record<ThinkingLevel, string> = {
  auto: 'Auto',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

const THINKING_DESCRIPTIONS: Record<ThinkingLevel, string> = {
  auto: 'Default reasoning effort — model decides how much to think.',
  low: 'Minimal reasoning — fastest and cheapest, good for simple tasks.',
  medium: 'Balanced reasoning — moderate thinking for most tasks.',
  high: 'Maximum reasoning — slowest but best for complex problems.',
};

export const ChatInput = memo(function ChatInput({
  projectId,
  isLoading,
  isConfigured,
  isLoadingSettings,
  providerModel,
  onProviderModelChange,
  onSend,
  onStop,
  onFocus,
  onFirstInteraction,
  isModelSelectorOpen,
  onModelSelectorOpenChange,
  contextUsagePercentage,
  currentModelContextLength,
  lastInputTokens,
  totalCost,
  creditsBalance,
  keepAliveActive = false,
  isDragOver,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  slashCommands = [],
  onNewChat,
  economyMode = false,
  onToggleEconomyMode,
  promptCaching = false,
  onTogglePromptCaching,
  sendReasoning = false,
  onToggleSendReasoning,
}: ChatInputProps) {
  const { t } = useTranslation();
  const { getModelThinkingLevel, setModelThinkingLevel } = useAISettings();
  const [input, setInput] = useState(() => readChatDraft(projectId));
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [showSlashCommands, setShowSlashCommands] = useState(false);
  const [filteredCommands, setFilteredCommands] = useState<SlashCommand[]>([]);
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Persist unsent text so an accidental reload doesn't lose it.
  useEffect(() => {
    writeChatDraft(projectId, input);
  }, [projectId, input]);

  // Size the textarea to a restored draft, as typing would.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !textarea.value) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 128) + 'px';
  }, []);

  const handleFileSelect = useCallback((file: File) => {
    setAttachedFiles(prev => [...prev, file]);
  }, []);

  const handleFileRemove = useCallback((fileToRemove: File) => {
    setAttachedFiles(prev => prev.filter(file => file !== fileToRemove));
  }, []);

  const handleSend = useCallback(() => {
    if ((!input.trim() && attachedFiles.length === 0) || isLoading) return;
    if (!isConfigured || !providerModel.trim()) return;

    const currentInput = input;
    const currentFiles = [...attachedFiles];

    setInput('');
    setAttachedFiles([]);

    onSend(currentInput, currentFiles);
  }, [input, attachedFiles, isLoading, isConfigured, providerModel, onSend]);

  const executeSlashCommand = useCallback((command: SlashCommand) => {
    setInput('');
    setShowSlashCommands(false);
    setSelectedCommandIndex(0);
    command.action();
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Handle arrow key navigation when slash commands are showing
    if (showSlashCommands && filteredCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCommandIndex(prev => 
          prev < filteredCommands.length - 1 ? prev + 1 : 0
        );
        return;
      }
      
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCommandIndex(prev => 
          prev > 0 ? prev - 1 : filteredCommands.length - 1
        );
        return;
      }

      // If slash commands are showing and user presses Enter or Tab, select the highlighted command
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault();
        executeSlashCommand(filteredCommands[selectedCommandIndex]);
        return;
      }

      // If slash commands are showing and user presses Escape, close the popover
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSlashCommands(false);
        setSelectedCommandIndex(0);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend, showSlashCommands, filteredCommands, selectedCommandIndex, executeSlashCommand]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInput(value);

    // Check if slash command autocomplete should be shown
    if (value.startsWith('/') && !value.includes(' ') && slashCommands.length > 0) {
      const query = value.slice(1).toLowerCase();
      const filtered = slashCommands.filter(cmd => 
        cmd.name.toLowerCase().includes(query)
      );
      setFilteredCommands(filtered);
      setShowSlashCommands(filtered.length > 0);
      setSelectedCommandIndex(0); // Reset selection when filtering
    } else {
      setShowSlashCommands(false);
      setSelectedCommandIndex(0);
    }
  }, [slashCommands]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Call parent's drop handler for visual state management
    onDrop(e);
    
    // Extract files from the drop event
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Add all files without validation
    setAttachedFiles(prev => [...prev, ...files]);
  }, [onDrop]);

  // Close popover when clicking outside
  useEffect(() => {
    if (!showSlashCommands) return;

    const handleClickOutside = (e: MouseEvent) => {
      // Check if click is outside the popover and textarea
      const target = e.target as Node;
      if (textareaRef.current && !textareaRef.current.contains(target)) {
        setShowSlashCommands(false);
      }
    };

    // Use a slight delay to avoid closing immediately on focus
    const timeoutId = setTimeout(() => {
      document.addEventListener('click', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('click', handleClickOutside);
    };
  }, [showSlashCommands]);

  // Context warning thresholds
  const isContextWarning = contextUsagePercentage >= 75 && contextUsagePercentage < 90;
  const isContextCritical = contextUsagePercentage >= 90;

  return (
    <div className="border-t p-4">
      {/* Context window warning banner */}
      {(isContextWarning || isContextCritical) && currentModelContextLength && lastInputTokens && (
        <div className={`flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs ${isContextCritical ? 'bg-destructive/10 text-destructive border border-destructive/20' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'}`}>
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="flex-1">
            Context window {isContextCritical ? 'almost full' : 'filling up'}: {lastInputTokens.toLocaleString()} / {currentModelContextLength.toLocaleString()} tokens ({contextUsagePercentage.toFixed(0)}%)
          </span>
          {onNewChat && (
            <button
              type="button"
              onClick={onNewChat}
              className="flex items-center gap-1 font-medium underline underline-offset-2 hover:opacity-70 transition-opacity whitespace-nowrap ml-1"
            >
              <PlusSquare className="h-3.5 w-3.5" />
              New chat
            </button>
          )}
        </div>
      )}

      {/* Chat Input Container */}
      <div
        className={`flex flex-col rounded-2xl border border-input bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 transition-all ${
          isDragOver ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : ''
        }`}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={handleDrop}
      >
        <div className="relative">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onPasteImage={(file) => setAttachedFiles(prev => [...prev, file])}
            onFocus={onFocus}
            placeholder={
              !isConfigured
                ? t('askToAddFeatures')
                : providerModel.trim()
                  ? t('askToAddFeatures')
                  : t('selectModelFirst')
            }
            className="flex-1 resize-none border-0 bg-transparent px-4 py-3 text-sm focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground"
            disabled={isLoadingSettings || (isConfigured && !providerModel.trim())}
            rows={1}
            aria-label="Chat message input"
            style={{
              height: 'auto',
              minHeight: '96px'
            }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = 'auto';
              target.style.height = Math.min(target.scrollHeight, 128) + 'px';
            }}
          />
          {showSlashCommands && filteredCommands.length > 0 && (
            <div className="absolute bottom-full left-0 mb-2 w-80 rounded-lg border bg-popover p-0 text-popover-foreground shadow-md z-50">
              <Command value={filteredCommands[selectedCommandIndex]?.name}>
                <CommandList>
                  <CommandGroup>
                    {filteredCommands.map((command) => (
                      <CommandItem
                        key={command.name}
                        value={command.name}
                        onSelect={() => executeSlashCommand(command)}
                        className="cursor-pointer"
                      >
                        <div className="flex flex-col gap-1">
                          <div className="font-medium">/{command.name}</div>
                          <div className="text-xs text-muted-foreground">{command.description}</div>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </div>
          )}
        </div>

        {/* Bottom Controls Row */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-4 px-2 py-2">
          {/* File Attachment ("contents" lets the chips wrap as direct flex items on small screens) */}
          <FileAttachment
            onFileSelect={handleFileSelect}
            onFileRemove={handleFileRemove}
            selectedFiles={attachedFiles}
            disabled={isLoadingSettings}
            multiple={true}
            className="contents"
          />

          {/* Context Usage Wheel */}
          {contextUsagePercentage >= 10 && currentModelContextLength && lastInputTokens && lastInputTokens > 0 && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className={`cursor-help flex items-center gap-1 ${isContextCritical ? 'text-destructive' : isContextWarning ? 'text-amber-500' : ''}`}>
                    <CircularProgress
                      value={contextUsagePercentage}
                      size={20}
                      strokeWidth={2}
                      className={isContextCritical ? '[&_.text-primary]:text-destructive' : isContextWarning ? '[&_.text-primary]:text-amber-500' : ''}
                    />
                    {isContextCritical && (
                      <span className="text-xs font-medium tabular-nums">{contextUsagePercentage.toFixed(0)}%</span>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t('contextUsage', {
                    tokens: lastInputTokens.toLocaleString(),
                    total: currentModelContextLength.toLocaleString(),
                    percentage: contextUsagePercentage.toFixed(1)
                  })}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Cost Display */}
          {totalCost >= 0.01 && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="text-xs text-muted-foreground px-2 py-1 bg-muted/50 rounded-md whitespace-nowrap cursor-help">
                    ${totalCost.toFixed(2)}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t('totalCostSession')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Remaining credit balance (e.g. PayPerQ) */}
          {typeof creditsBalance === 'number' && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground px-2 py-1 bg-muted/50 rounded-md whitespace-nowrap cursor-help">
                    <Wallet className="h-3 w-3" />
                    ${creditsBalance.toFixed(2)}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t('creditsRemaining')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Keep-alive indicator: visible only while audio is actually playing */}
          {keepAliveActive && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium bg-teal-500/15 text-teal-600 dark:text-teal-400 cursor-help"
                    aria-label={t('keepAliveActive')}
                  >
                    <AudioLines className="h-3.5 w-3.5" />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="font-medium mb-1">{t('keepAliveActive')}</p>
                  <p className="text-xs text-muted-foreground">{t('keepAliveActiveHint')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Economy Mode Toggle */}
          {onToggleEconomyMode && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleEconomyMode}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      economyMode
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                    aria-pressed={economyMode}
                    aria-label="Toggle economy mode"
                  >
                    <Leaf className="h-3.5 w-3.5" />
                    {economyMode && <span>Eco</span>}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="font-medium mb-1">{economyMode ? 'Economy Mode ON' : 'Economy Mode OFF'}</p>
                  <p className="text-xs text-muted-foreground">
                    {economyMode
                      ? 'AI will minimise tool calls, keep replies short, elide old outputs and keep only the latest user image in context. Read older files again when needed.'
                      : 'Click to enable credit-saving mode. User images stay in context; the three latest tool images are kept in both modes.'}
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Reasoning History Toggle */}
          {onToggleSendReasoning && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleSendReasoning}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      sendReasoning
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500/25'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                    aria-pressed={sendReasoning}
                    aria-label="Toggle sending reasoning history to the provider"
                  >
                    <BrainCircuit className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="font-medium mb-1">
                    {sendReasoning ? t('sendReasoningOn') : t('sendReasoningOff')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {sendReasoning
                      ? t('sendReasoningOnHint')
                      : t('sendReasoningOffHint')}
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Prompt Caching Toggle */}
          {onTogglePromptCaching && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onTogglePromptCaching}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      promptCaching
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                    aria-pressed={promptCaching}
                    aria-label={t('promptCachingLabel')}
                  >
                    <Database className="h-3.5 w-3.5" />
                    {promptCaching && <span>Cache</span>}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="font-medium mb-1">
                    {t('promptCachingLabel')} {promptCaching ? 'ON' : 'OFF'}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('promptCachingDescription')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* Thinking Level Toggle */}
          {providerModel.trim() && (
            <Popover>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                          getModelThinkingLevel(providerModel) !== 'auto'
                            ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 hover:bg-violet-500/25'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                        aria-label="Set thinking level"
                      >
                        <Brain className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{THINKING_LABELS[getModelThinkingLevel(providerModel)]}</span>
                      </button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <p className="font-medium mb-1">Thinking: {THINKING_LABELS[getModelThinkingLevel(providerModel)]}</p>
                    <p className="text-xs text-muted-foreground">
                      {THINKING_DESCRIPTIONS[getModelThinkingLevel(providerModel)]}
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <PopoverContent align="center" className="w-56 p-1">
                <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  Thinking level for this model
                </div>
                {(['auto', 'low', 'medium', 'high'] as ThinkingLevel[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setModelThinkingLevel(providerModel, level)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted ${
                      getModelThinkingLevel(providerModel) === level ? 'bg-muted font-medium' : ''
                    }`}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    <span>{THINKING_LABELS[level]}</span>
                    <span className="ml-auto text-xs text-muted-foreground truncate max-w-[120px]">
                      {level === 'auto' ? 'default' : level}
                    </span>
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          )}

          {/* Model Selector (own full-width row on small screens) */}
          <div className="order-last basis-full min-w-0 overflow-hidden sm:order-none sm:basis-auto sm:flex-1 sm:max-w-72 sm:ml-auto">
            <ModelSelector
              value={providerModel}
              onChange={onProviderModelChange}
              disabled={isLoadingSettings}
              placeholder={t('chooseModel')}
              open={isModelSelectorOpen}
              onOpenChange={onModelSelectorOpenChange}
            />
          </div>

          {/* Send/Stop Button */}
          <div className="ml-auto sm:ml-0">
            {isLoading ? (
              <Button
                onClick={onStop}
                size="sm"
                variant="ghost"
                className="size-8 rounded-full p-0 bg-foreground/10 [&_svg]:size-3.5 [&_svg]:fill-foreground hover:bg-foreground/20"
              >
                <Square />
              </Button>
            ) : (
              <Button
                onClick={handleSend}
                onMouseDown={onFirstInteraction}
                disabled={isLoadingSettings || (!input.trim() && attachedFiles.length === 0) || (isConfigured && !providerModel.trim())}
                size="sm"
                className="size-8 [&_svg]:size-5 rounded-full p-0"
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
