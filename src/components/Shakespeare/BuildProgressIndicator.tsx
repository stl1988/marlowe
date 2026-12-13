import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Check } from 'lucide-react';
import { useBuildProgress, type BuildProgressState } from '@/hooks/useBuildProgress';
import { cn } from '@/lib/utils';

interface BuildProgressIndicatorProps {
  projectId: string;
  className?: string;
}

/** Human-readable label for a build phase, reusing the shared translation keys. */
export function useBuildPhaseLabel(progress: BuildProgressState | null): string {
  const { t } = useTranslation();

  if (!progress) return t('building');
  const counts = { current: progress.current ?? 0, total: progress.total ?? 0 };

  switch (progress.phase) {
    case 'init': return t('buildPhaseInit');
    case 'bundle': return t('buildPhaseBundle');
    case 'workers': return t('buildPhaseWorkers', counts);
    case 'assets': return t('buildPhaseAssets', counts);
    case 'write': return t('buildPhaseWrite', counts);
    case 'public': return t('buildPhasePublic');
    case 'done': return t('buildPhaseDone');
    default: return t('building');
  }
}

/**
 * Seconds since the build started, counted locally.
 *
 * Deliberately a local interval inside this small component rather than a
 * global heartbeat: the build pipeline dispatches a `buildProgress` window
 * event per tick, and every subscriber re-renders — including the preview pane.
 * A ticking interval competing with a large esbuild-wasm run starved the main
 * thread and made long builds look hung. This only re-renders this one row.
 */
function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!active) {
      setSeconds(0);
      return;
    }

    const startedAt = Date.now();
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => clearInterval(timer);
  }, [active]);

  return seconds;
}

/**
 * Compact live build progress row.
 *
 * Renders the current build phase with a spinner while the in-browser build
 * pipeline runs, then a brief "Build complete" confirmation. Used in the chat
 * so progress is visible even when the preview pane is not mounted (small
 * screens) and when the AI triggers the build through its `build_project` tool.
 */
export function BuildProgressIndicator({ projectId, className }: BuildProgressIndicatorProps) {
  const progress = useBuildProgress(projectId);
  const label = useBuildPhaseLabel(progress);
  const elapsed = useElapsedSeconds(Boolean(progress?.active));

  if (!progress) return null;

  const isDone = progress.phase === 'done';

  return (
    <div
      className={cn(
        'flex items-center gap-2 px-3 py-1.5 text-xs',
        isDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {isDone ? (
        <Check className="h-3.5 w-3.5 flex-shrink-0" />
      ) : (
        <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-primary" />
      )}
      <span className="font-medium">{label}</span>
      {!isDone && elapsed >= 5 && (
        <span className="tabular-nums text-[10px] text-muted-foreground/70">
          {elapsed}s
        </span>
      )}
      {progress.detail && (
        <span className="truncate font-mono text-[10px] text-muted-foreground/80">
          {progress.detail}
        </span>
      )}
    </div>
  );
}
