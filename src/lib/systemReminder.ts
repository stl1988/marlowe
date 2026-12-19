import type OpenAI from 'openai';
import type { PromptEnvironment } from './system';

const OPEN = '<system-reminder>';
const CLOSE = '</system-reminder>';

/**
 * A user message that tells the model something changed since the system prompt
 * was written.
 *
 * It is stored in the history like any other message, so the prompt and
 * everything before it stay byte-identical — which is what keeps the provider's
 * prompt cache warm. Without it the prompt would have to be re-rendered with the
 * new date or deploy URL, and a changed system prompt invalidates the cache for
 * the whole conversation.
 */
export function makeSystemReminder(text: string): OpenAI.Chat.Completions.ChatCompletionUserMessageParam {
  return { role: 'user', content: `${OPEN}\n${text}\n${CLOSE}` };
}

/** Whether a message is entirely a system reminder (and so not something the user wrote) */
export function isSystemReminder(message: { role: string; content?: unknown }): boolean {
  if (message.role !== 'user' || typeof message.content !== 'string') return false;
  const text = message.content.trim();
  return text.startsWith(OPEN) && text.endsWith(CLOSE) && text.indexOf(OPEN, OPEN.length) === -1;
}

/** Describe how the environment changed since the system prompt stated it, or undefined if it didn't */
export function describeEnvironmentChanges(before: PromptEnvironment, after: PromptEnvironment): string | undefined {
  const lines: string[] = [];

  if (after.date !== before.date) {
    lines.push(`The current date is now ${after.date}.`);
  }

  if (after.deployedUrl !== before.deployedUrl) {
    lines.push(after.deployedUrl
      ? `The project is now deployed at ${after.deployedUrl}.`
      : 'The project is no longer deployed.');
  }

  if (after.repositoryUrl !== before.repositoryUrl) {
    if (after.repositoryUrl) {
      lines.push(
        `The project's repository URL is now ${after.repositoryUrl}.`,
        `An "Edit with Marlowe" button can now be created: [![Edit with Marlowe](${new URL('/marlowe-badge.svg', location.origin).toString()})](${cloneUrl(after.repositoryUrl)})`,
      );
    } else {
      lines.push('The project no longer has a repository URL.');
    }
  }

  return lines.length > 0 ? lines.join('\n') : undefined;
}

/** The clone link for a repository, as the "Edit with Marlowe" button points at it. */
function cloneUrl(repositoryUrl: string): string {
  const url = new URL('/clone', location.origin);
  url.searchParams.set('url', repositoryUrl);
  return url.toString();
}
