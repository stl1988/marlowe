import { useCallback, useSyncExternalStore } from 'react';
import { getDeployJob, subscribeDeployJobs, type DeployJob } from '@/lib/deploy/deployJobs';

/**
 * The project's current deploy, running or finished, if it has one.
 *
 * Reads from the module-level store, so a deploy started before this component
 * mounted is still visible — which is the point: it survives the popover.
 */
export function useDeployJob(projectId: string): DeployJob | undefined {
  const getSnapshot = useCallback(() => getDeployJob(projectId), [projectId]);
  return useSyncExternalStore(subscribeDeployJobs, getSnapshot, getSnapshot);
}
