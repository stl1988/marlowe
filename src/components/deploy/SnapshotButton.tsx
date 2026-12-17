import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, ExternalLink, History, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useSnapshots, type SnapshotEntry } from '@/hooks/useSnapshots';
import { useDeploySettings } from '@/hooks/useDeploySettings';
import { useProjectDeploySettings } from '@/hooks/useProjectDeploySettings';
import { useFS } from '@/hooks/useFS';
import { useFSPaths } from '@/hooks/useFSPaths';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { readNsiteVfsConfig } from '@/lib/nsiteConfig';
import { DEFAULT_SNAPSHOT_GATEWAY } from '@/lib/utils/nsite';
import { useQuery } from '@tanstack/react-query';

interface SnapshotButtonProps {
  projectId: string;
  projectName: string;
  className?: string;
  disabled?: boolean;
}

/** `Oct 23, 2026, 17:08` in the reader's locale. */
function formatWhen(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * The snapshot area, next to Deploy.
 *
 * Snapshots are kept separate from deploying because they answer a different
 * question: "what did this site look like before?" rather than "put it live".
 * The history is not stored by Marlowe — it is read back from the relays, since
 * every snapshot is an ordinary NIP-5A event (kind 5128).
 */
export function SnapshotButton({ projectId, projectName, className, disabled }: SnapshotButtonProps) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn('size-8 p-0 group', className)}
          aria-label={t('snapshotButtonTooltip')}
          disabled={disabled}
          title={t('snapshotButtonTooltip')}
        >
          <Camera
            className={cn(
              'size-5 group-hover:text-foreground',
              open ? 'text-foreground' : 'text-muted-foreground',
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 max-h-[min(600px,80dvh)] overflow-y-auto">
        <SnapshotPanel projectId={projectId} projectName={projectName} />
      </PopoverContent>
    </Popover>
  );
}

function SnapshotPanel({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { t } = useTranslation();
  const { fs } = useFS();
  const { projectsPath } = useFSPaths();
  const { settings } = useDeploySettings();
  const { user } = useCurrentUser();

  const projectPath = `${projectsPath}/${projectId}`;

  // Which site these snapshots belong to. A gateway deploy (npanel) names the
  // site by the subdomain it claimed, which lives in the project's deploy
  // record; a plain nsite deploy uses the d-tag in `.nsite/config.json`.
  const deploySettings = useProjectDeploySettings(projectId);

  const config = useQuery({
    queryKey: ['nsite-config', projectPath],
    queryFn: () => readNsiteVfsConfig(fs, projectPath),
  });

  const siteIdentifier = useMemo(() => {
    for (const record of Object.values(deploySettings.settings.providers)) {
      const subdomain = (record as { data?: { subdomain?: string } }).data?.subdomain;
      if (typeof subdomain === 'string' && subdomain) return subdomain;
      const dTag = (record as { data?: { dTag?: string } }).data?.dTag;
      if (typeof dTag === 'string' && dTag) return dTag;
    }
    return config.data?.id ?? undefined;
  }, [deploySettings.settings.providers, config.data]);

  /** Where snapshot links point — the same rule the deploy path uses. */
  const gateway = useMemo(() => {
    const configured = config.data?.gatewayHostnames?.[0];
    if (configured) return configured;
    const nsite = settings.providers.find((p) => p.type === 'nsite');
    return nsite?.type === 'nsite' ? nsite.gateway : DEFAULT_SNAPSHOT_GATEWAY;
  }, [config.data, settings.providers]);

  const snapshots = useSnapshots({
    siteIdentifier,
    gateway,
    enabled: !!user,
  });

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold mb-1">{t('snapshotsTitle')}</h3>
        <p className="text-sm text-muted-foreground">
          {t('snapshotsDescription', { project: projectName })}
        </p>
      </div>

      {!user ? (
        <p className="text-sm text-muted-foreground">{t('snapshotsNeedsLogin')}</p>
      ) : snapshots.isPending || config.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : snapshots.isError ? (
        <div className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-400">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{t('snapshotsLoadFailed')}</span>
        </div>
      ) : snapshots.data.length === 0 ? (
        <div className="rounded-md border border-dashed p-4 text-center">
          <p className="text-sm text-muted-foreground">{t('snapshotsEmpty')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('snapshotsEmptyHint')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              {t('snapshotsCount', { count: snapshots.data.length })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => snapshots.refetch()}
              disabled={snapshots.isFetching}
            >
              {snapshots.isFetching ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <RefreshCw className="size-3" />
              )}
              <span className="ml-1">{t('snapshotsRefresh')}</span>
            </Button>
          </div>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {snapshots.data.map((entry) => (
              <SnapshotRow key={entry.event.id} entry={entry} />
            ))}
          </div>
        </div>
      )}

      {snapshots.data && snapshots.data.length > 0 && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {t('snapshotsGatewayNote', { gateway })}
        </p>
      )}

      <div className="rounded-md border bg-muted/30 p-3">
        <div className="flex items-start gap-2">
          <History className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('snapshotsHowToCreate')}
          </p>
        </div>
      </div>
    </div>
  );
}

function SnapshotRow({ entry }: { entry: SnapshotEntry }) {
  const { t } = useTranslation();

  return (
    <div className="flex items-start gap-2 rounded-md border p-2">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xs font-medium">{formatWhen(entry.event.created_at)}</span>
          {entry.fileCount > 0 && (
            <span className="text-[11px] text-muted-foreground">
              {t('snapshotsFileCount', { count: entry.fileCount })}
            </span>
          )}
        </div>
        {entry.title && (
          <p className="truncate text-[11px] text-muted-foreground">{entry.title}</p>
        )}
        <Input
          value={entry.url}
          readOnly
          className="h-6 bg-transparent px-1.5 font-mono text-[10px]"
          onFocus={(e) => e.currentTarget.select()}
        />
        {entry.aggregateHash && (
          <p className="truncate font-mono text-[9px] text-muted-foreground/70">
            {entry.aggregateHash}
          </p>
        )}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="size-7 shrink-0 p-0"
        onClick={() => window.open(entry.url, '_blank', 'noopener')}
        aria-label={t('snapshotsOpen')}
      >
        <ExternalLink className="size-3.5" />
      </Button>
    </div>
  );
}
