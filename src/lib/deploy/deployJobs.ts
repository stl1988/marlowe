import type { DeployProgress, DeployResult } from './types';

/**
 * A project's deploy, as far as it has got.
 *
 * Kept outside React so a deploy outlives whatever started it: closing the
 * deploy popover, or switching to another project, does not stop an upload.
 * The adapters stream progress into it, and the UI reads it back whenever it
 * is mounted again.
 */
export type DeployJob =
  | { status: 'running'; providerId: string; progress?: DeployProgress }
  | { status: 'succeeded'; providerId: string; result: DeployResult }
  | { status: 'failed'; providerId: string; error: string }
  | { status: 'cancelled'; providerId: string };

interface Entry {
  job: DeployJob;
  controller?: AbortController;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function set(projectId: string, entry: Entry | undefined): void {
  if (entry) entries.set(projectId, entry);
  else entries.delete(projectId);
  for (const listener of listeners) listener();
}

/** The project's current deploy, running or finished, if it has one. */
export function getDeployJob(projectId: string): DeployJob | undefined {
  return entries.get(projectId)?.job;
}

export function subscribeDeployJobs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Run a deploy for a project, replacing whatever finished one it had.
 *
 * Resolves with the job it ended as. Never rejects: a failure is a state of the
 * job, not an exception, because the job outlives the component that started it.
 *
 * The task receives `signal`, which is aborted by {@link cancelDeployJob}.
 */
export async function runDeployJob(
  projectId: string,
  providerId: string,
  task: (ctx: { onProgress: (progress: DeployProgress) => void; signal: AbortSignal }) => Promise<DeployResult>,
): Promise<DeployJob> {
  const controller = new AbortController();
  set(projectId, { job: { status: 'running', providerId }, controller });

  const onProgress = (progress: DeployProgress) => {
    // Only update if it is still running: a late progress event from an
    // abandoned deploy must not overwrite a finished one.
    const current = entries.get(projectId)?.job;
    if (current?.status === 'running') {
      const entry = entries.get(projectId);
      if (entry) set(projectId, { ...entry, job: { status: 'running', providerId, progress } });
    }
  };

  try {
    const result = await task({ onProgress, signal: controller.signal });
    const job: DeployJob = { status: 'succeeded', providerId, result };
    set(projectId, { job });
    return job;
  } catch (error) {
    if (controller.signal.aborted) {
      const job: DeployJob = { status: 'cancelled', providerId };
      set(projectId, { job });
      return job;
    }

    const job: DeployJob = {
      status: 'failed',
      providerId,
      error: error instanceof Error ? error.message : String(error),
    };
    set(projectId, { job });
    return job;
  }
}

/**
 * Stop a running deploy.
 *
 * The adapter sees an aborted signal and stops where it can (between uploads,
 * before publishing). A blob already uploaded stays uploaded — this stops the
 * work, it does not roll anything back.
 */
export function cancelDeployJob(projectId: string): void {
  const entry = entries.get(projectId);
  if (entry?.job.status !== 'running') return;

  entry.controller?.abort();
  // Mark it at once so the UI stops showing a spinner, even if the adapter
  // takes a moment to notice.
  set(projectId, { job: { status: 'cancelled', providerId: entry.job.providerId } });
}

/** Forget a project's deploy (e.g. when starting a fresh one from the dialog). */
export function clearDeployJob(projectId: string): void {
  set(projectId, undefined);
}
