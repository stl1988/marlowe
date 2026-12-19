import { memo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { MarkdownContent } from '@/components/MarkdownContent';
import { Lightbulb, Loader2 } from 'lucide-react';
import type { AIMessage } from '@/lib/SessionManager';
import { cn } from '@/lib/utils';
import { UserMessage } from '@/components/UserMessage';
import { ImageLightbox } from '@/components/ImageLightbox';
import { ToolCallDisplay } from '@/components/ToolCallDisplay';
import OpenAI from 'openai';
import { useTheme } from '@/hooks/useTheme';
import { isEmptyMessage } from '@/lib/isEmptyMessage';
import { userMessageText } from '@/lib/messageText';
import { isSystemReminder } from '@/lib/systemReminder';
import { CopyButton } from '@/components/CopyButton';

// Type guard to check if message has reasoning content
function hasReasoningContent(message: AIMessage): message is AIMessage & { reasoning_content: string } {
  return message.role === 'assistant' && 'reasoning_content' in message && typeof (message as { reasoning_content?: unknown }).reasoning_content === 'string';
}

interface AIMessageItemProps {
  message: AIMessage;
  isCurrentlyLoading?: boolean;
  toolCall?: OpenAI.Chat.Completions.ChatCompletionMessageToolCall | undefined; // Tool call data passed from the assistant message
  projectId: string; // Current project ID for path display
}

export const AIMessageItem = memo(({
  message,
  isCurrentlyLoading = false,
  toolCall,
  projectId,
}: AIMessageItemProps) => {
  const [isReasoningExpanded, setIsReasoningExpanded] = useState(false);
  const [expandedImageUrl, setExpandedImageUrl] = useState<string | null>(null);
  const [actionsRevealed, setActionsRevealed] = useState(false);
  const { displayTheme } = useTheme();

  // Touch screens can't hover, so a tap shows the message actions. Long presses
  // are left to text selection.
  const handleTap = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse') return;
    if ((e.target as Element).closest('a, button, img, input, textarea, summary, [role="button"]')) return;
    if (window.getSelection()?.toString()) return;
    setActionsRevealed((revealed) => !revealed);
  };

  // Shown on hover where hover exists, when revealed by a tap, or when a button
  // inside has keyboard focus. Opacity only, so the row keeps its space and the
  // text never shifts.
  const actionsClassName = cn(
    'transition-opacity focus-within:opacity-100',
    '[@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto',
    actionsRevealed ? 'opacity-100' : 'opacity-0 pointer-events-none',
  );

  // Get content to display
  const getContent = () => {
    if (typeof message.content === 'string') {
      return message.content;
    }
    if (Array.isArray(message.content)) {
      // Handle array content (like images, text blocks)
      return message.content
        .map(item => {
          if (typeof item === 'string') return item;
          if (item.type === 'text') return item.text;
          if (item.type === 'image_url') return '[Image attached to this tool result]';
          return '[Unknown content]';
        })
        .join('\n');
    }
    return '';
  };

  // Special rendering for tool messages
  if (message.role === 'tool') {
    const content = getContent();
    const imageUrls = Array.isArray(message.content)
      ? message.content.flatMap((part) => part.type === 'image_url' ? [part.image_url.url] : [])
      : [];

    // Get tool call arguments
    let toolArgs: Record<string, unknown> = {};
    let toolName = '';
    if (toolCall?.type === 'function') {
      toolName = toolCall.function.name;
      try {
        toolArgs = JSON.parse(toolCall.function.arguments);
      } catch {
        toolArgs = {};
      }
    }

    return (
      <>
        <ToolCallDisplay
          toolName={toolName}
          toolArgs={toolArgs}
          state="completed"
          result={content}
          projectId={projectId}
        />
        {imageUrls.length > 0 && (
          <div className="mt-1 flex max-w-sm flex-col gap-2">
            {imageUrls.map((url, index) => (
              <button
                key={`${index}-${url.slice(0, 40)}`}
                type="button"
                className="overflow-hidden rounded-lg border border-border text-left transition-opacity hover:opacity-90"
                onClick={() => setExpandedImageUrl(url)}
                aria-label={`Open tool image ${index + 1}`}
              >
                <img
                  src={url}
                  alt={`Tool result ${index + 1}`}
                  className="max-h-80 w-full bg-muted object-contain"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        )}
      </>
    );
  }

  // Regular rendering for non-tool messages
  if (message.role === 'user') {
    // Reminders are written by Marlowe for the model, not by the user.
    if (isSystemReminder(message)) return null;

    // User messages: right-aligned bubble without avatar/name
    // Extract text and image parts from message content
    const contentArray = Array.isArray(message.content) ? message.content : null;

    // Extract image URLs from content array
    const imageUrls = contentArray
      ? contentArray
        .filter(part => part.type === 'image_url')
        .map(part => (part as OpenAI.Chat.Completions.ChatCompletionContentPartImage).image_url.url)
      : [];

    return (
      <>
        <div className="group flex justify-end py-6">
          <div className="max-w-[80%] bg-secondary rounded-2xl rounded-br-md px-4 py-3">
            <div className="text-sm break-words space-y-2">
              {/* Render text content and attachments first */}
              <UserMessage content={message.content} />
              {/* Render images after text and attachments */}
              {imageUrls.length > 0 && (
                <div className="space-y-2">
                  {imageUrls.map((url, index) => (
                    <div
                      key={index}
                      className="rounded-lg overflow-hidden border border-border cursor-pointer hover:opacity-90 transition-opacity"
                      onClick={() => setExpandedImageUrl(url)}
                    >
                      <img
                        src={url}
                        alt={`User uploaded image ${index + 1}`}
                        className="max-w-full h-auto max-h-96 object-contain"
                        loading="lazy"
                        onError={(e) => {
                          // Fallback if image fails to load
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                          const fallback = document.createElement('div');
                          fallback.className = 'p-2 text-xs text-muted-foreground bg-muted rounded';
                          fallback.textContent = `Image failed to load: ${url}`;
                          target.parentElement?.appendChild(fallback);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Copy action, revealed on hover or tap */}
          <div className={cn('ml-1 flex items-start pt-1', actionsClassName)}>
            <CopyButton text={userMessageText(message.content)} />
          </div>
        </div>

        {/* Image expansion lightbox */}
        <ImageLightbox
          imageUrl={expandedImageUrl}
          onClose={() => setExpandedImageUrl(null)}
        />
      </>
    );
  }

  if (message.role !== 'assistant') {
    return null; // Only render assistant and user messages
  }

  // If the message is empty (no content or reasoning), render nothing
  if (isEmptyMessage({ ...message, tool_calls: [] })) {
    return null;
  }

  // Assistant messages: left-aligned without avatar/name
  const assistantContent = (
    <div className="group flex" onPointerUp={handleTap}>
      <div className="flex-1 min-w-0">
        <div className="text-sm space-y-3">
          {/* Reasoning content display */}
          {hasReasoningContent(message) && message.reasoning_content.trim() && (
            <div>
              <button
                onClick={() => setIsReasoningExpanded(!isReasoningExpanded)}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1 text-xs",
                  "hover:bg-muted/30 rounded transition-colors duration-200"
                )}
              >
                {!getContent().trim() && isCurrentlyLoading ? (
                  <Loader2 className="h-3 w-3 text-muted-foreground flex-shrink-0 animate-spin" />
                ) : (
                  <Lightbulb className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                )}
                <span className="text-muted-foreground font-medium flex-1 text-left">
                  Thinking
                </span>
              </button>

              {isReasoningExpanded && (
                <div className="mt-1 p-3 bg-muted/30 rounded border text-xs">
                  <MarkdownContent
                    className='size-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0'
                    theme={displayTheme === 'dark' ? 'dark' : 'light'}
                  >
                    {message.reasoning_content}
                  </MarkdownContent>
                </div>
              )}
            </div>
          )}

          {/* Main content display */}
          {getContent().trim() && (
            <div className="break-words">
              <MarkdownContent
                className='size-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0'
                theme={displayTheme === 'dark' ? 'dark' : 'light'}
              >
                {getContent()}
              </MarkdownContent>
            </div>
          )}

          {/* Tool calls are now hidden from assistant messages */}
        </div>
      </div>

      {/* Copy action, revealed on hover or tap */}
      {!isCurrentlyLoading && getContent().trim() && (
        <div className={cn('ml-1 flex items-start pt-0.5', actionsClassName)}>
          <CopyButton text={getContent()} />
        </div>
      )}
    </div>
  );

  return (
    <>
      {assistantContent}

      {/* Image expansion lightbox */}
      <ImageLightbox
        imageUrl={expandedImageUrl}
        onClose={() => setExpandedImageUrl(null)}
      />
    </>
  );
});

AIMessageItem.displayName = 'AIMessageItem';