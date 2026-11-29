import { useEffect, useRef, useState } from 'react';
import type { BuildProgress } from '@/lib/build';

export interface BuildProgressState extends BuildProgress {
  /** `true` while a build is running, `false` once it finished or failed. */
  active: boolean;
}

/** How long the "Build complete" confirmation stays visible. */
const DONE_VISIBLE_MS = 2500;

/**
 * Subscribe to the in-browser build pipeline's progress events for one project.
 *
 * `buildProject()` dispatches `buildProgress` events itself, so this works for
 * *every* build trigger — the preview's Build button, a file save, automatic
 * rebuilds and the AI's `build_project` tool alike. The chat uses it to show
 * the current phase while the AI builds, even though the preview pane may not
 * be mounted at all (small screens).
 */
export function useBuildProgress(projectId: string | undefined): BuildProgressState | null {
  const [progress, setProgress] = useState<BuildProgressState | null>(null);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearDoneTimer = () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };

    if (!projectId) {
      clearDoneTimer();
      setProgress(null);
      return;
    }

    // Reset when switching projects so a stale phase can't leak across.
    setProgress(null);

    const handleBuildProgress = (event: Event) => {
      const detail = (event as CustomEvent<BuildProgress & { projectId?: string }>).detail;
      if (!detail || detail.projectId !== projectId) return;

      clearDoneTimer();

      if (detail.phase === 'done') {
        // Keep a short confirmation, then disappear. A build can also fail,
        // in which case there is nothing positive to confirm.
        setProgress({ phase: 'done', active: false });
        doneTimerRef.current = setTimeout(() => {
          setProgress(null);
          doneTimerRef.current = null;
        }, DONE_VISIBLE_MS);
        return;
      }

      setProgress({
        phase: detail.phase,
        current: detail.current,
        total: detail.total,
        detail: detail.detail,
        active: true,
      });
    };

    const handleBuildComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail || detail.projectId !== projectId) return;
      clearDoneTimer();
      setProgress(null);
    };

    window.addEventListener('buildProgress', handleBuildProgress);
    window.addEventListener('buildComplete', handleBuildComplete);

    return () => {
      clearDoneTimer();
      window.removeEventListener('buildProgress', handleBuildProgress);
      window.removeEventListener('buildComplete', handleBuildComplete);
    };
  }, [projectId]);

  return progress;
}
