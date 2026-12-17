import { useQuery } from '@tanstack/react-query';
import type { NostrEvent } from '@nostrify/nostrify';

import { useNostr } from '@nostrify/react';
import { useCurrentUser } from './useCurrentUser';
import { NSITE_SNAPSHOT_KIND, hexToBase36 } from '@/lib/utils/nsite';

/** One snapshot, as the deploy that published it would have shown it. */
export interface SnapshotEntry {
  /** The kind-5128 event itself. */
  event: NostrEvent;
  /** NIP-5A address for this exact version. */
  url: string;
  /** The site version this snapshot captured. */
  aggregateHash?: string;
  /** Only the files that are still listed in the snapshot. */
  fileCount: number;
  /** Commit subject or site title, whichever the snapshot carries. */
  title?: string;
}

interface UseSnapshotsOptions {
  /** The site's `d` tag for a named site; absent for a root site. */
  siteIdentifier?: string;
  /** Gateway that snapshot links point at. */
  gateway: string;
  enabled?: boolean;
}

/**
 * Every snapshot published for one site, newest first.
 *
 * Snapshots are ordinary nsite events (NIP-5A kind 5128) that any client can
 * read back, so the history needs no storage of ours: it is whatever the relays
 * still hold, filtered by the site's `a` tag. That also means an older
 * snapshot may have been dropped by every relay, which is why the UI treats an
 * empty result as "none found" rather than "none exist".
 */
export function useSnapshots({ siteIdentifier, gateway, enabled = true }: UseSnapshotsOptions) {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();

  return useQuery<SnapshotEntry[]>({
    queryKey: ['snapshots', user?.pubkey, siteIdentifier ?? 'root', gateway],
    enabled: enabled && !!user?.pubkey,
    queryFn: async ({ signal }) => {
      if (!user?.pubkey) return [];

      const events = await nostr.query(
        [
          {
            kinds: [NSITE_SNAPSHOT_KIND],
            authors: [user.pubkey],
            '#a': [siteCoordinateFor(user.pubkey, siteIdentifier)],
            limit: 100,
          },
        ],
        // Snapshots accumulate over months, so this asks for a real answer
        // rather than the fastest one.
        { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) },
      );

      return events
        .map((event) => toEntry(event, gateway))
        .sort((a, b) => b.event.created_at - a.event.created_at);
    },
  });
}

/**
 * The `a` tag a snapshot uses to name the site it captured.
 *
 * Built here rather than imported from the deploy adapter because this needs
 * only the coordinate string, and the adapter's helper is aimed at publishing.
 */
export function siteCoordinateFor(pubkey: string, siteIdentifier?: string): string {
  return siteIdentifier
    ? `35128:${pubkey}:${siteIdentifier}`
    : `15128:${pubkey}:`;
}

function toEntry(event: NostrEvent, gateway: string): SnapshotEntry {
  const aggregateHash = event.tags.find(([name]) => name === 'x')?.[1];
  const title = event.tags.find(([name]) => name === 'title')?.[1];
  const fileCount = event.tags.filter(([name]) => name === 'path').length;

  return {
    event,
    url: `https://v${hexToBase36(event.id)}.${gateway}`,
    aggregateHash,
    fileCount,
    title,
  };
}
