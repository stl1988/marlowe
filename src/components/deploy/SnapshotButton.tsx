import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNostr } from '@nostrify/react';
import {
  Camera,
  ExternalLink,
  History,
  Loader2,
  Plus,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useSnapshots, type SnapshotEntry } from '@/hooks/useSnapshots';
import { useDeploySettings } from '@/hooks/useDeploySettings';
import { useProjectDeploySettings } from '@/hooks/useProjectDeploySettings';
import { useFS } from '@/hooks/useFS';
import { useFSPaths } from '@/hooks/useFSPaths';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useGit } from '@/hooks/useGit';
import { useToast } from '@/hooks/useToast';
import { readNsiteVfsConfig } from '@/lib/nsiteConfig';
import { DEFAULT_SNAPSHOT_GATEWAY } from '@/lib/utils/nsite';
import { NsiteAdapter } from '@/lib/deploy/NsiteAdapter';
import type { DeployProgress } from '@/lib/deploy/types';
import { NostrURI } from '@/lib/NostrURI';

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
 * Snapshots answer a different question from deploying — "what did this look
 * like before?" rather than "put it live" — so both halves live here: taking a
 * snapshot of the current build, and reading back the ones already taken.
 *
 * Nothing is stored locally: each snapshot is an ordinary NIP-5A event (kind
 * 5128), so the history is whatever the relays still hold.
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
  const { nostr } = useNostr();
  const { git } = useGit();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const projectPath = `${projectsPath}/${projectId}`;

  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState<DeployProgress | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  // Which site these snapshots belong to. A gateway deploy (npanel) names the
  // site by the subdomain it claimed, which lives in the project's deploy
  // record; a plain nsite deploy uses the d-tag in `.nsite/config.json`.
  const deploySettings = useProjectDeploySettings(projectId);

  const config = useQuery({
    queryKey: ['nsite-config', projectPath],
    queryFn: () => readNsiteVfsConfig(fs, projectPath),
  });

  const siteRecord = useMemo(() => {
    for (const record of Object.values(deploySettings.settings.providers)) {
      const data = (record as { data?: { subdomain?: string; dTag?: string } }).data;
      const identifier = data?.subdomain || data?.dTag;
      if (identifier) return { data, identifier };
    }
    return undefined;
  }, [deploySettings.settings.providers]);

  const siteIdentifier = siteRecord?.identifier ?? config.data?.id ?? undefined;

  /** The plain-nsite provider, which is where relays and Blossom servers live. */
  const nsiteProvider = useMemo(
    () => settings.providers.find((p) => p.type === 'nsite'),
    [settings.providers],
  );

  /** Where snapshot links point — the same rule the deploy path uses. */
  const gateway = useMemo(() => {
    const configured = config.data?.gatewayHostnames?.[0];
    if (configured) return configured;
    return nsiteProvider?.type === 'nsite' ? nsiteProvider.gateway : DEFAULT_SNAPSHOT_GATEWAY;
  }, [config.data, nsiteProvider]);

  const snapshots = useSnapshots({
    siteIdentifier,
    gateway,
    enabled: !!user,
  });

  /**
   * Record the current `dist/` as a snapshot.
   *
   * Runs the same adapter a deploy uses with `snapshotOnly`, so the recorded
   * version is byte-identical to what a deploy would publish — including the
   * blob check, which is what stops a snapshot that serves nothing.
   */
  const createSnapshot = useCallback(async () => {
    if (!user) return;

    setCreating(true);
    setError(null);
    setProgress(undefined);

    try {
      if (nsiteProvider?.type !== 'nsite') {
        throw new Error(t('snapshotsNoProvider'));
      }

      const sourceUrl = await resolveSourceUrl(await git.getRemoteURL(projectPath, 'origin'));

      const adapter = new NsiteAdapter({
        fs,
        nostr,
        signer: user.signer,
        gateway: nsiteProvider.gateway,
        snapshotGateway: gateway,
        relayUrls: nsiteProvider.relayUrls,
        blossomServers: nsiteProvider.blossomServers,
        siteTitle: config.data?.title,
        siteDescription: config.data?.description,
        sourceUrl,
        siteIdentifier,
        publishSnapshot: true,
        snapshotOnly: true,
      });

      await adapter.deploy({
        projectId,
        projectPath,
        onProgress: setProgress,
      });

      toast({ title: t('snapshotsCreated') });
      await queryClient.invalidateQueries({ queryKey: ['snapshots'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  }, [
    user, nsiteProvider, fs, nostr, gateway, config.data, siteIdentifier,
    git, projectPath, projectId, toast, queryClient, t,
  ]);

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
      ) : (
        <>
          {/* Taking a snapshot */}
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium">{t('snapshotsCreateTitle')}</Label>
                <p className="text-xs text-muted-foreground">{t('snapshotsCreateDescription')}</p>
              </div>
              <Button
                size="sm"
                className="shrink-0"
                onClick={createSnapshot}
                disabled={creating}
              >
                {creating ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                <span className="ml-1">{t('snapshotsCreateAction')}</span>
              </Button>
            </div>

            {/* Live progress: checking every blob against every server is the slow part */}
            {creating && progress && (
              <div className="space-y-1" aria-live="polite">
                <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                  <span>{progress.stageKey ? t(progress.stageKey) : progress.stage}</span>
                  {progress.detail && (
                    <span className="shrink-0 font-mono tabular-nums">{progress.detail}</span>
                  )}
                </div>
                {typeof progress.fraction === 'number' && (
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-[width] duration-300"
                      style={{ width: `${String(Math.round(progress.fraction * 100))}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span className="min-w-0 break-words">{error}</span>
              </div>
            )}
          </div>

          {/* History */}
          {snapshots.isPending || config.isPending ? (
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
        </>
      )}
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

/** A remote URL the manifest can name as its source, when it is one git can express. */
async function resolveSourceUrl(remoteUrl: string | null): Promise<string | undefined> {
  if (!remoteUrl) return undefined;
  if (/^https?:\/\//i.test(remoteUrl)) return remoteUrl;
  if (remoteUrl.startsWith('nostr://')) {
    const nostrURI = await NostrURI.parse(remoteUrl);
    return nostrURI.toString();
  }
  return undefined;
}
