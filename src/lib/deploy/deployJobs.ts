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
  | { status: 'failed'; providerId: string; error: string };

interface Entry {
  job: DeployJob;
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
 */
export async function runDeployJob(
  projectId: string,
  providerId: string,
  task: (onProgress: (progress: DeployProgress) => void) => Promise<DeployResult>,
): Promise<DeployJob> {
  set(projectId, { job: { status: 'running', providerId } });

  try {
    const result = await task((progress) => {
      // Only update if it is still running: a late progress event from an
      // abandoned deploy must not overwrite a finished one.
      const current = entries.get(projectId)?.job;
      if (current?.status === 'running') {
        set(projectId, { job: { status: 'running', providerId, progress } });
      }
    });

    const job: DeployJob = { status: 'succeeded', providerId, result };
    set(projectId, { job });
    return job;
  } catch (error) {
    const job: DeployJob = {
      status: 'failed',
      providerId,
      error: error instanceof Error ? error.message : String(error),
    };
    set(projectId, { job });
    return job;
  }
}

/** Forget a project's deploy (e.g. when a new one is started from scratch). */
export function clearDeployJob(projectId: string): void {
  set(projectId, undefined);
}
