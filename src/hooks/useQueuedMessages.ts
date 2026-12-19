import { useState, useEffect, useCallback } from 'react';
import { useSessionManager } from './useSessionManager';
import { useSessionSubscription } from './useSessionSubscription';
import type { QueuedMessage } from '@/lib/SessionManager';

/**
 * The messages waiting for the AI to finish its turn, for one project.
 *
 * Subscribes to `queueChanged` so the list updates as messages are queued,
 * removed, or flushed into the conversation.
 */
export function useQueuedMessages(projectId: string) {
  const sessionManager = useSessionManager();
  const [queuedMessages, setQueuedMessages] = useState<QueuedMessage[]>([]);

  // Read whatever is already queued (e.g. persisted before a reload).
  useEffect(() => {
    const session = sessionManager.getSession(projectId);
    setQueuedMessages(session?.queuedMessages ?? []);
  }, [sessionManager, projectId]);

  useSessionSubscription('queueChanged', (changedProjectId, queue) => {
    if (changedProjectId === projectId) setQueuedMessages(queue);
  }, [projectId]);

  const removeQueuedMessage = useCallback((id: string) => {
    sessionManager.removeQueuedMessage(projectId, id);
  }, [sessionManager, projectId]);

  return { queuedMessages, removeQueuedMessage };
}
