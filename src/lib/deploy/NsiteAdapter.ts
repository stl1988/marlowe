import type { NostrEvent, NostrSigner } from '@nostrify/nostrify';
import { signEventWithRetry } from './signerUtils';
import { publishToRelays } from './publishToRelays';
import mime from 'mime';
import { nip19 } from 'nostr-tools';
import type { JSRuntimeFS } from '../JSRuntime';
import type { DeployAdapter, DeployOptions, DeployProgress, DeployResult, NsiteDeployConfig } from './types';
import {
  buildNsiteUrl,
  buildNsiteSnapshotUrl,
  computeAggregateHash,
  siteCoordinate,
  NSITE_NAMED_SITE_KIND,
  NSITE_ROOT_SITE_KIND,
  NSITE_SNAPSHOT_KIND,
} from '../utils/nsite';

/** BUD-02 Blossom authorization event kind */
const BLOSSOM_AUTH_KIND = 24242;

/** Max number of sha256 hashes covered by one batch auth event */
const UPLOAD_AUTH_BATCH_SIZE = 20;

/** Max concurrent uploads per Blossom server */
const UPLOAD_CONCURRENCY = 4;

/** The largest plaintext the original NIP-44 can encrypt, before its v2 extension */
const NIP44_LEGACY_MAX_BYTES = 65535;

/** Timeout for individual HTTP requests (ms) */
const FETCH_TIMEOUT_MS = 15_000;

/**
 * Assumed minimum upload throughput (bytes/second) used to scale PUT upload
 * timeouts with file size. Large blobs get proportionally more time so slow
 * connections don't abort legitimate uploads; HEAD checks keep the short
 * fixed timeout above.
 */
const MIN_UPLOAD_BYTES_PER_SECOND = 100_000; // ~100 KB/s

/**
 * Compute the timeout for a PUT upload based on the file's size.
 * Floors at FETCH_TIMEOUT_MS, then scales at MIN_UPLOAD_BYTES_PER_SECOND
 * (e.g. a 15 MB blob gets ~150 s).
 */
function uploadTimeoutMs(byteLength: number): number {
  return Math.max(
    FETCH_TIMEOUT_MS,
    Math.ceil(byteLength / MIN_UPLOAD_BYTES_PER_SECOND) * 1000,
  );
}

/** A byte count in the units a person reads, e.g. "1.2 MB". */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Why the manifest could not be signed, in words that say what to do next.
 *
 * A remote signer that never answers surfaces as Nostrify's bare "The signal
 * has been aborted" once its request times out. The usual reason with a large
 * site is size: a bunker request is NIP-44 encrypted, and signers still on the
 * original NIP-44 cannot read a payload over 64 KB, so they drop it without
 * replying.
 */
function describeSigningFailure(
  error: unknown,
  template: Omit<NostrEvent, 'id' | 'pubkey' | 'sig'>,
  fileCount: number,
): string {
  const { name, message } = (error ?? {}) as { name?: unknown; message?: unknown };

  if (name !== 'AbortError' && name !== 'TimeoutError') {
    const reason = typeof message === 'string' && message ? message : String(error);
    return `Couldn't sign the site manifest: ${reason}`;
  }

  // Roughly what a bunker request carries: the template, serialized, as a
  // string inside the JSON-RPC request.
  const requestBytes = new TextEncoder().encode(JSON.stringify(JSON.stringify(template))).byteLength;

  if (requestBytes <= NIP44_LEGACY_MAX_BYTES) {
    return 'Your signer didn\'t respond to the request to sign the site manifest. Make sure your signer app is open and connected, then try again.';
  }

  return [
    `Your signer didn't respond to the request to sign the site manifest.`,
    `This site has ${fileCount} files, which makes the signing request ${formatBytes(requestBytes)}.`,
    `Remote signers that haven't updated their NIP-44 encryption can't read requests over 64 KB, and ignore them.`,
    `Update your signer app, or log in with a browser extension or a signer that supports large payloads.`,
  ].join(' ');
}

interface FileEntry {
  /** Absolute path in the manifest, e.g. "/index.html" */
  path: string;
  /** Raw file bytes as a concrete ArrayBuffer (for Web Crypto + File constructor compatibility) */
  data: ArrayBuffer;
  /** Lower-case hex SHA-256 of data */
  sha256: string;
  /** MIME type */
  contentType: string;
}

/**
 * Encode an ArrayBuffer / Uint8Array as a lower-case hex string.
 */
function encodeHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compute the SHA-256 of a Uint8Array and return the hex digest.
 * The Uint8Array must already be backed by a concrete ArrayBuffer
 * (use raw.slice() before calling this to ensure no SharedArrayBuffer).
 */
async function sha256Hex(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', data.buffer as ArrayBuffer);
  return encodeHex(new Uint8Array(buf));
}

/**
 * Build a BUD-02 kind-24242 upload-auth event template covering multiple blobs.
 * The signed event is base64-encoded and returned as the full Authorization header value.
 */
async function createBatchUploadAuth(
  signer: NostrSigner,
  sha256Hashes: string[],
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const template = {
    kind: BLOSSOM_AUTH_KIND,
    created_at: now,
    tags: [
      ['t', 'upload'],
      ...sha256Hashes.map(h => ['x', h]),
      ['expiration', String(now + 3600)],
    ],
    content: 'Upload blobs',
  };
  const signed = await signEventWithRetry(signer, template);
  return `Nostr ${btoa(JSON.stringify(signed))}`;
}

/**
 * Vanity subdomain name rules from VANITY.md:
 *  - 1–49 characters long
 *  - lowercase letters, digits, and hyphens only
 *  - cannot start or end with a hyphen
 */
const VANITY_NAME_REGEX = /^[a-z0-9]([a-z0-9-]{0,47}[a-z0-9])?$/;

const VANITY_RESERVED_NAMES = new Set([
  'www', 'api', 'status', 'admin', 'mail', 'smtp', 'imap', 'pop', 'ftp',
  'ns1', 'ns2', 'ns3', 'ns4', 'localhost', 'autoconfig', 'autodiscover', '_dmarc',
]);

/**
 * Check whether a site identifier qualifies as a valid vanity name candidate.
 * This is a client-side pre-check — the gateway is the source of truth.
 */
function isVanityCandidate(name: string): boolean {
  return (
    name.length >= 1 &&
    name.length <= 49 &&
    VANITY_NAME_REGEX.test(name) &&
    !VANITY_RESERVED_NAMES.has(name)
  );
}

/**
 * After a named-site deploy, probe the gateway to see if a vanity subdomain was
 * assigned. Not all gateways support vanity subdomains, so this is best-effort.
 *
 * Returns the vanity URL (e.g. "https://ditto.shakespeare.wtf") if the gateway
 * confirms the vanity name belongs to this pubkey, or `undefined` otherwise.
 */
async function probeVanityUrl(
  gateway: string,
  siteIdentifier: string,
  pubkey: string,
): Promise<string | undefined> {
  // Quick client-side guard — skip the network request if the name is obviously invalid
  if (!isVanityCandidate(siteIdentifier)) {
    return undefined;
  }

  const vanityOrigin = `https://${siteIdentifier}.${gateway}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const resp = await fetch(`${vanityOrigin}/`, {
        method: 'HEAD',
        signal: controller.signal,
      });

      // Check for the X-Nsite-* headers that indicate vanity support
      const nsitePubkey = resp.headers.get('x-nsite-pubkey');
      const nsiteName = resp.headers.get('x-nsite-name');

      // Vanity name is confirmed when the gateway returns the name header
      // AND the pubkey matches ours (i.e. we own this vanity name).
      if (nsiteName && nsitePubkey === pubkey) {
        return vanityOrigin;
      }

      // If the response is a 404 with X-Nsite-Available: true, the name hasn't
      // been reserved yet. It will likely be claimed once the gateway processes
      // our manifest, but we can't confirm it right now — return undefined and
      // let the next deploy pick it up.
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Network error, gateway doesn't support vanity, CORS blocked, etc.
    return undefined;
  }
}

/**
 * Check whether a blob already exists on a Blossom server.
 * Returns true if the server responds 2xx to a HEAD request.
 */
async function blobExistsOnServer(serverBase: string, sha256: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const resp = await fetch(`${serverBase}/${sha256}`, {
        method: 'HEAD',
        signal: controller.signal,
      });
      return resp.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

/** Result of a single-file upload attempt against one Blossom server */
interface UploadAttempt {
  ok: boolean;
  /** Human-readable failure reason (HTTP status, timeout, network error) */
  reason?: string;
}

/**
 * Upload a single file to a single Blossom server using a pre-signed auth header.
 * Skips the upload if the blob already exists on the server.
 * The PUT timeout scales with file size so large blobs aren't aborted early.
 */
async function uploadToServer(
  serverBase: string,
  file: FileEntry,
  authHeader: string,
): Promise<UploadAttempt> {
  // Skip if already present
  if (await blobExistsOnServer(serverBase, file.sha256)) {
    return { ok: true };
  }

  const blob = new File([file.data], file.path.split('/').pop() || 'file', {
    type: file.contentType,
  });

  const timeoutMs = uploadTimeoutMs(file.data.byteLength);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${serverBase}/upload`, {
        method: 'PUT',
        headers: {
          Authorization: authHeader,
          'Content-Type': file.contentType,
        },
        body: blob,
        signal: controller.signal,
      });
      if (resp.ok) {
        return { ok: true };
      }
      const bodySnippet = (await resp.text().catch(() => '')).slice(0, 120).trim();
      return {
        ok: false,
        reason: `HTTP ${resp.status}${bodySnippet ? ` (${bodySnippet})` : ''}`,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, reason: `timeout after ${Math.round(timeoutMs / 1000)}s` };
    }
    return { ok: false, reason: err instanceof Error ? err.message : 'network error' };
  }
}

/**
 * Run an async task queue with a fixed concurrency limit.
 */
async function runConcurrent<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const item = items[index++];
      await fn(item);
    }
  }
  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
}

/**
 * Nsite Deploy Adapter — v2 implementation
 *
 * Deploys a built project as a Nostr static site using the nsite v2 spec:
 * - Uses the logged-in user's NostrSigner — no dedicated per-site keypair needed
 * - Pre-hashes all files with SHA-256 (Web Crypto API)
 * - Signs batched BUD-02 kind-24242 auth tokens (20 files per signing call)
 * - HEAD-checks each file on each Blossom server before uploading
 * - PUTs files to Blossom servers with pre-signed auth headers
 * - Publishes a single kind-15128 (root) or kind-35128 (named) site manifest event
 *   containing all ["path", "/path", sha256] tags, ["server", url] Blossom hints,
 *   and ["relay", url] relay hints — no separate kind 10002 or kind 10063 published
 *
 * Named sites (kind 35128, siteIdentifier set):
 *   URL = https://{base36pubkey}{siteIdentifier}.{gateway}
 * Root sites (kind 15128, no siteIdentifier):
 *   URL = https://{npub}.{gateway}
 */
export class NsiteAdapter implements DeployAdapter {
  private fs: JSRuntimeFS;
  private nostr: NsiteDeployConfig['nostr'];
  private signer: NostrSigner;
  private gateway: string;
  /**
   * Where a published snapshot is linked. Separate from {@link gateway} because
   * a gateway-backed deploy serves its site under a claimed name and has no
   * `v{snapshotId}` host, so the snapshot must point at a real nsite gateway.
   */
  private snapshotGateway: string;
  private relayUrls: string[];
  private blossomServers: string[];
  private siteTitle?: string;
  private siteDescription?: string;
  private sourceUrl?: string;
  private siteIdentifier?: string;
  private publishSnapshot: boolean;
  private snapshotOnly: boolean;

  constructor(config: NsiteDeployConfig) {
    this.fs = config.fs;
    this.nostr = config.nostr;
    this.signer = config.signer;
    this.gateway = config.gateway;
    this.snapshotGateway = config.snapshotGateway || config.gateway;
    this.relayUrls = config.relayUrls;
    this.blossomServers = config.blossomServers;
    this.siteTitle = config.siteTitle;
    this.siteDescription = config.siteDescription;
    this.sourceUrl = config.sourceUrl;
    this.siteIdentifier = config.siteIdentifier;
    this.publishSnapshot = config.publishSnapshot ?? false;
    this.snapshotOnly = config.snapshotOnly ?? false;
  }

  async deploy(options: DeployOptions): Promise<DeployResult> {
    const { projectPath, signal } = options;
    const distPath = `${projectPath}/dist`;

    /** Throw if the user cancelled, so the deploy stops where it is. */
    const throwIfCancelled = () => {
      if (signal?.aborted) throw new DOMException('Deployment cancelled', 'AbortError');
    };

    // Verify build output exists
    try {
      await this.fs.readFile(`${distPath}/index.html`, 'utf8');
    } catch {
      throw new Error('No index.html found in dist directory. Please build the project first.');
    }

    const pubkey = await this.signer.getPublicKey();
    const npub = nip19.npubEncode(pubkey);

    const { onProgress } = options;
    /** Report progress, tolerating an adapter call with no reporter. */
    const progress = (stageKey: string, detail?: string, fraction?: number) =>
      onProgress?.({ stage: stageKey, stageKey, detail, fraction });

    // ── Step 1: Walk dist/ and read + hash all files ──────────────────────────
    progress('deployStageHashing');
    const allFiles: FileEntry[] = [];
    await this.collectFiles(distPath, '', allFiles);
    progress('deployStageHashingDone', undefined, 1);

    if (allFiles.length === 0) {
      throw new Error('No files found in dist directory.');
    }

    // Source maps (*.js.map, *.css.map) are development artifacts: they are not
    // needed by the deployed site, they roughly double the upload volume, and
    // their size (often tens of MB) routinely exceeds Blossom servers' upload
    // limits. Skip them rather than fail the whole deploy.
    const files = allFiles.filter(f => !f.path.toLowerCase().endsWith('.map'));
    const skippedFiles = allFiles
      .filter(f => f.path.toLowerCase().endsWith('.map'))
      .map(f => f.path);

    if (files.length === 0) {
      throw new Error('No deployable files found in dist directory (only source maps).');
    }

    // ── Snapshot-only: record this version without redeploying ────────────────
    // A snapshot describes files that are already on Blossom servers and a
    // manifest that is already published, so nothing has to be uploaded or
    // re-signed for the site itself. This is what lets a version be preserved
    // on its own, without a full deploy.
    if (this.snapshotOnly) {
      return this.publishOnlySnapshot({ projectPath, files, skippedFiles, onProgress });
    }

    // ── Step 2: Pre-sign batched BUD-02 auth tokens ───────────────────────────
    throwIfCancelled();
    // One kind-24242 event covers up to UPLOAD_AUTH_BATCH_SIZE sha256 hashes,
    // dramatically reducing signer calls when using remote signers/bunkers.
    const batchTotal = Math.ceil(files.length / UPLOAD_AUTH_BATCH_SIZE);
    const authTokenMap = new Map<string, string>();
    for (let i = 0; i < files.length; i += UPLOAD_AUTH_BATCH_SIZE) {
      throwIfCancelled();
      const batch = files.slice(i, i + UPLOAD_AUTH_BATCH_SIZE);
      const hashes = batch.map(f => f.sha256);
      // Signing with a remote signer is the slowest part after uploading, so
      // the batch counter is what tells the user it is still moving.
      progress(
        'deployStageSigning',
        `${String(i / UPLOAD_AUTH_BATCH_SIZE + 1)}/${String(batchTotal)}`,
        i / files.length,
      );
      const authHeader = await createBatchUploadAuth(this.signer, hashes);
      for (const hash of hashes) {
        authTokenMap.set(hash, authHeader);
      }
    }

    // ── Step 3: Upload files to each Blossom server ───────────────────────────
    // All servers upload concurrently; within each server, files are uploaded
    // with limited concurrency to avoid overwhelming the server.
    // Track which files land on at least one server — a file missing from every
    // server means the manifest would point to an unreachable blob.
    const serverBases = this.blossomServers.map(s => s.replace(/\/$/, ''));

    // uploadedSha256s: set of sha256 hashes confirmed present on ≥1 server
    const uploadedSha256s = new Set<string>();

    // Per-file per-server failure reasons, for actionable error messages
    const failuresByPath = new Map<string, string[]>();

    // Per-server outcome stats, surfaced in the deploy result so users can see
    // exactly which Blossom server accepted or rejected what.
    const serverStats = new Map<string, { uploaded: number; failed: { path: string; reason: string }[] }>();
    for (const serverBase of serverBases) {
      serverStats.set(serverBase, { uploaded: 0, failed: [] });
    }

    await Promise.all(
      serverBases.map(serverBase =>
        runConcurrent(files, UPLOAD_CONCURRENCY, async (file) => {
          const authHeader = authTokenMap.get(file.sha256);
          if (!authHeader) return;
          // Checked per file rather than per server, so a cancel stops the
          // upload queue quickly instead of after the current batch.
          throwIfCancelled();
          const stats = serverStats.get(serverBase);
          const attempt = await uploadToServer(serverBase, file, authHeader);
          if (attempt.ok) {
            uploadedSha256s.add(file.sha256);
            if (stats) stats.uploaded++;
          } else {
            const reason = attempt.reason ?? 'unknown error';
            if (stats) stats.failed.push({ path: file.path, reason });
            const list = failuresByPath.get(file.path) ?? [];
            list.push(`${serverBase}: ${reason}`);
            failuresByPath.set(file.path, list);
          }

          // Count against the unique blobs that landed somewhere, not against
          // per-server attempts: every server uploads the same list, so an
          // attempt counter would race past the total.
          progress(
            'deployStageUploading',
            `${String(uploadedSha256s.size)}/${String(files.length)}`,
            files.length > 0 ? uploadedSha256s.size / files.length : 1,
          );
        }),
      ),
    );

    // Fail fast: any file unreachable on all servers means the deployed site
    // would serve broken responses for those paths — abort before publishing.
    const failedFiles = files.filter(f => !uploadedSha256s.has(f.sha256));
    if (failedFiles.length > 0) {
      const details = failedFiles
        .map(f => {
          const sizeMB = (f.data.byteLength / (1024 * 1024)).toFixed(1);
          const reasons = (failuresByPath.get(f.path) ?? []).join('; ');
          return `${f.path} (${sizeMB} MB) — ${reasons}`;
        })
        .join('\n');
      throw new Error(
        `Failed to upload ${failedFiles.length} file(s) to any Blossom server:\n${details}`,
      );
    }

    // ── Step 4: Build the site manifest event ────────────────────────────────
    // kind 35128 for named sites (has siteIdentifier / d tag)
    // kind 15128 for root site (no d tag)
    throwIfCancelled();
    progress('deployStageManifest');
    const isNamedSite = Boolean(this.siteIdentifier);
    const manifestKind = isNamedSite ? NSITE_NAMED_SITE_KIND : NSITE_ROOT_SITE_KIND;

    const pathTags: string[][] = files.map(f => ['path', f.path, f.sha256]);

    // SPA fallback: map /404.html to the same blob as /index.html so that
    // React Router (and other SPAs) work correctly — the nsite host server
    // serves /404.html when a path is not found, acting as a client-side router fallback.
    const indexFile = files.find(f => f.path === '/index.html');
    if (indexFile && !files.some(f => f.path === '/404.html')) {
      pathTags.push(['path', '/404.html', indexFile.sha256]);
    }

    const serverTags: string[][] = serverBases.map(url => ['server', url]);
    const relayTags: string[][] = this.relayUrls.map(url => ['relay', url]);

    // NIP-5A aggregate hash: a deterministic digest of only the `path` tags.
    // It identifies this exact site version, so equivalent manifests published
    // by different pubkeys hash identically. Snapshots MUST carry the same
    // value, which is why it is computed once here.
    const aggregateHash = await computeAggregateHash(pathTags);

    const tags: string[][] = [];

    // d tag must come first for addressable events (kind 35128)
    if (isNamedSite && this.siteIdentifier) {
      tags.push(['d', this.siteIdentifier]);
    }

    tags.push(...pathTags, ['x', aggregateHash, 'aggregate'], ...serverTags, ...relayTags);

    if (this.siteTitle) {
      tags.push(['title', this.siteTitle]);
    }

    if (this.siteDescription) {
      tags.push(['description', this.siteDescription]);
    }

    if (this.sourceUrl) {
      tags.push(['source', this.sourceUrl]);
    }

    const manifestTemplate = {
      kind: manifestKind,
      content: '',
      created_at: Math.floor(Date.now() / 1000),
      tags,
    };

    let manifestEvent: NostrEvent;
    try {
      progress('deployStageSigningManifest');
      manifestEvent = await signEventWithRetry(this.signer, manifestTemplate);
    } catch (error) {
      throw new Error(describeSigningFailure(error, manifestTemplate, files.length));
    }

    // ── Step 5: Publish manifest ──────────────────────────────────────────────
    // Relay and server hints are embedded as tags in the manifest itself —
    // no separate kind 10002 or kind 10063 events are published.
    //
    // Relay by relay, because the site is only as findable as the relays that
    // actually took it, and publishing to the group as a whole reports success
    // the moment one of them does — throwing away what the others said.
    progress('deployStagePublishing');
    // Last chance to stop before anything becomes visible on the relays.
    throwIfCancelled();
    const publish = await publishToRelays(this.nostr, manifestEvent, this.relayUrls);
    progress('deployStagePublishing', `${String(publish.accepted.length)}/${String(this.relayUrls.length)}`, 1);

    // ── Step 5b: Publish a manifest snapshot (NIP-5A, kind 5128) ─────────────
    // A snapshot preserves this exact version addressably by event id, so a
    // later deploy doesn't overwrite the history. It is a regular event that
    // copies the manifest's `path` tags and its aggregate `x` tag verbatim,
    // and references the captured site through an `a` tag. Snapshot failures
    // never fail the deploy — the live site is already published.
    let snapshot:
      | { eventId: string; url: string; aggregateHash: string; publishedTo: string[] }
      | undefined;
    let snapshotError: string | undefined;

    if (this.publishSnapshot || this.snapshotOnly) {
      const snapshotTags: string[][] = [
        ['a', siteCoordinate({ pubkey, siteIdentifier: this.siteIdentifier })],
      ];

      // Copy lineage and hints unchanged when present.
      for (const tag of tags) {
        if (tag[0] === 'A' || tag[0] === 'app') snapshotTags.push(tag);
      }

      snapshotTags.push(...pathTags, ['x', aggregateHash, 'aggregate'], ...serverTags, ...relayTags);

      if (this.siteTitle) snapshotTags.push(['title', this.siteTitle]);
      if (this.siteDescription) snapshotTags.push(['description', this.siteDescription]);
      if (this.sourceUrl) snapshotTags.push(['source', this.sourceUrl]);

      const snapshotTemplate = {
        kind: NSITE_SNAPSHOT_KIND,
        content: '',
        created_at: Math.floor(Date.now() / 1000),
        tags: snapshotTags,
      };

      try {
        const snapshotEvent = await signEventWithRetry(this.signer, snapshotTemplate);

        const snapshotPublish = await publishToRelays(this.nostr, snapshotEvent, this.relayUrls);

        snapshot = {
          eventId: snapshotEvent.id,
          url: buildNsiteSnapshotUrl({
            snapshotEventId: snapshotEvent.id,
            gateway: this.snapshotGateway,
          }),
          aggregateHash,
          publishedTo: snapshotPublish.accepted,
        };
      } catch (error) {
        // A snapshot is best-effort, but a signer that timed out is worth
        // explaining here too rather than surfacing a bare abort.
        snapshotError = describeSigningFailure(error, snapshotTemplate, files.length);
        console.warn('Manifest snapshot could not be published:', snapshotError);
      }
    }

    // Build the canonical deployed URL (always the long-form base36 or npub URL)
    const siteUrl = buildNsiteUrl({
      pubkeyHex: pubkey,
      npub,
      gateway: this.gateway,
      siteIdentifier: this.siteIdentifier,
    });

    // For named sites, probe whether the gateway assigned a vanity subdomain.
    // This is best-effort — if the gateway doesn't support vanity, we just
    // return the canonical URL and move on.
    let vanityUrl: string | undefined;
    if (isNamedSite && this.siteIdentifier) {
      vanityUrl = await probeVanityUrl(this.gateway, this.siteIdentifier, pubkey);
    }

    return {
      // Prefer the short vanity URL when confirmed by the gateway
      url: vanityUrl ?? siteUrl,
      metadata: {
        pubkey,
        npub,
        filesPublished: files.length,
        /** Source maps intentionally not uploaded (development artifacts) */
        skippedFiles,
        /**
         * Per-Blossom-server upload outcome: how many blobs were confirmed
         * present after our attempt, and which uploads failed with reasons.
         */
        serverReports: serverBases.map(server => {
          const stats = serverStats.get(server);
          return {
            server,
            uploaded: stats?.uploaded ?? 0,
            failed: (stats?.failed ?? []).map(f => `${f.path}: ${f.reason}`),
          };
        }),
        provider: 'nsite',
        siteIdentifier: this.siteIdentifier,
        manifestKind,
        vanityUrl,
        canonicalUrl: siteUrl,
        eventId: manifestEvent.id,
        relaysAccepted: publish.accepted,
        relaysRejected: publish.rejected,
        /** NIP-5A aggregate hash of the `path` tags (indexed via the `x` tag). */
        aggregateHash,
        /** Published kind-5128 snapshot of this version, when enabled. */
        snapshot,
        snapshotError,
      },
    };
  }

  /**
   * Recursively walk a directory in the VFS, reading every file and computing its SHA-256.
   * Populates the provided `files` array with fully resolved FileEntry objects.
   */
  private async collectFiles(
    dirPath: string,
    relativePrefix: string,
    files: FileEntry[],
  ): Promise<void> {
    const entries = await this.fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = `${dirPath}/${entry.name}`;
      const relPath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await this.collectFiles(fullPath, relPath, files);
      } else if (entry.isFile()) {
        const raw = await this.fs.readFile(fullPath) as Uint8Array;
        // raw.slice() copies bytes into a new Uint8Array backed by a concrete ArrayBuffer,
        // avoiding the SharedArrayBuffer variant that Web Crypto and File refuse.
        const sliced = raw.slice();
        const data: ArrayBuffer = sliced.buffer as ArrayBuffer;
        const sha256 = await sha256Hex(sliced);
        const absolutePath = `/${relPath}`;
        const contentType = mime.getType(fullPath) || 'application/octet-stream';

        files.push({ path: absolutePath, data, sha256, contentType });
      }
    }
  }

  /**
   * Make sure every file's blob is retrievable from at least one server.
   *
   * A snapshot names blobs by hash; it does not carry them. Taking a snapshot
   * of a build whose files were never uploaded — or whose earlier upload only
   * partly succeeded — produces a manifest that reads as complete and fails on
   * first request with "Bad Gateway: Unable to retrieve the requested file from
   * storage servers". Checking here turns that into either a working snapshot or
   * a clear error before anything is signed.
   *
   * Only genuinely missing blobs are uploaded, and each one is signed in a
   * batch of {@link UPLOAD_AUTH_BATCH_SIZE}, so a snapshot of an unchanged site
   * costs no uploads and no signer calls at all.
   */
  private async ensureBlobsAvailable(
    files: FileEntry[],
    serverBases: string[],
    onProgress?: (progress: DeployProgress) => void,
  ): Promise<number> {
    if (serverBases.length === 0) {
      throw new Error('No Blossom servers are configured, so a snapshot could not be served.');
    }

    // Which of a file's candidate servers already hold it. A blob only needs to
    // exist on one server for the site to load, because every server is listed
    // as a hint in the manifest.
    const present = new Map<string, boolean>();
    let checked = 0;

    await runConcurrent(files, UPLOAD_CONCURRENCY, async (file) => {
      for (const serverBase of serverBases) {
        if (await blobExistsOnServer(serverBase, file.sha256)) {
          present.set(file.sha256, true);
          break;
        }
      }
      // Checking every blob against every server is what takes the time here,
      // so this is the progress the user actually waits on.
      checked++;
      onProgress?.({
        stage: `Checking files on storage servers`,
        stageKey: 'deployStageCheckingBlobs',
        detail: `${String(checked)}/${String(files.length)}`,
        fraction: files.length > 0 ? checked / files.length : 1,
      });
    });

    const missing = files.filter(f => !present.has(f.sha256));
    if (missing.length === 0) return 0;

    // Sign batched auth tokens for just the missing blobs.
    const authTokenMap = new Map<string, string>();
    for (let i = 0; i < missing.length; i += UPLOAD_AUTH_BATCH_SIZE) {
      const batch = missing.slice(i, i + UPLOAD_AUTH_BATCH_SIZE);
      const hashes = batch.map(f => f.sha256);
      const authHeader = await createBatchUploadAuth(this.signer, hashes);
      for (const hash of hashes) authTokenMap.set(hash, authHeader);
    }

    const uploadFailures = new Map<string, string[]>();

    await Promise.all(
      serverBases.map(serverBase =>
        runConcurrent(missing, UPLOAD_CONCURRENCY, async (file) => {
          const authHeader = authTokenMap.get(file.sha256);
          if (!authHeader) return;
          const attempt = await uploadToServer(serverBase, file, authHeader);
          if (attempt.ok) {
            present.set(file.sha256, true);
          } else {
            const list = uploadFailures.get(file.path) ?? [];
            list.push(`${serverBase}: ${attempt.reason ?? 'unknown error'}`);
            uploadFailures.set(file.path, list);
          }
        }),
      ),
    );

    const stillMissing = missing.filter(f => !present.has(f.sha256));
    if (stillMissing.length > 0) {
      const details = stillMissing
        .map(f => `${f.path} (${formatBytes(f.data.byteLength)}) — ${(uploadFailures.get(f.path) ?? []).join('; ')}`)
        .join('\n');
      throw new Error(
        `Cannot snapshot this build: ${stillMissing.length} file(s) are not on any Blossom server, ` +
        `and uploading them failed:\n${details}`,
      );
    }

    return missing.length;
  }

  /**
   * Publish a snapshot of the current dist/ without deploying the site.
   *
   * Everything a snapshot records — the `path` tags, the aggregate hash, the
   * server and relay hints — is derived from the files themselves, so this needs
   * no uploads and no manifest event. The site must already be deployed for the
   * snapshot to resolve; that is checked here rather than assumed.
   */
  private async publishOnlySnapshot(options: {
    projectPath: string;
    files: FileEntry[];
    skippedFiles: string[];
    onProgress?: (progress: DeployProgress) => void;
  }): Promise<DeployResult> {
    const { files, skippedFiles, onProgress } = options;

    const pubkey = await this.signer.getPublicKey();
    const npub = nip19.npubEncode(pubkey);

    const serverBases = this.blossomServers.map(s => s.replace(/\/$/, ''));

    // ── Make sure every blob is actually retrievable ──────────────────────────
    // A snapshot only names files; it does not carry them. If a blob is missing
    // from every server — the project was never deployed, the build changed, or
    // an earlier upload quietly failed — the gateway answers a reader with
    // "Bad Gateway: Unable to retrieve the requested file from storage servers".
    // So check first, and upload only what is genuinely absent.
    onProgress?.({ stage: 'Checking files on storage servers', stageKey: 'deployStageCheckingBlobs' });
    const uploadedCount = await this.ensureBlobsAvailable(files, serverBases, onProgress);

    const pathTags: string[][] = files.map(f => ['path', f.path, f.sha256]);

    // Same SPA fallback rule as a full deploy, so the aggregate hash of a
    // snapshot matches the manifest of the build it captures.
    const indexFile = files.find(f => f.path === '/index.html');
    if (indexFile && !files.some(f => f.path === '/404.html')) {
      pathTags.push(['path', '/404.html', indexFile.sha256]);
    }

    const serverTags: string[][] = serverBases.map(url => ['server', url]);
    const relayTags: string[][] = this.relayUrls.map(url => ['relay', url]);
    const aggregateHash = await computeAggregateHash(pathTags);

    const snapshotTags: string[][] = [
      ['a', siteCoordinate({ pubkey, siteIdentifier: this.siteIdentifier })],
      ...pathTags,
      ['x', aggregateHash, 'aggregate'],
      ...serverTags,
      ...relayTags,
    ];

    if (this.siteTitle) snapshotTags.push(['title', this.siteTitle]);
    if (this.siteDescription) snapshotTags.push(['description', this.siteDescription]);
    if (this.sourceUrl) snapshotTags.push(['source', this.sourceUrl]);

    const snapshotTemplate = {
      kind: NSITE_SNAPSHOT_KIND,
      content: '',
      created_at: Math.floor(Date.now() / 1000),
      tags: snapshotTags,
    };

    let snapshotEvent: NostrEvent;
    try {
      snapshotEvent = await signEventWithRetry(this.signer, snapshotTemplate);
    } catch (error) {
      throw new Error(describeSigningFailure(error, snapshotTemplate, files.length));
    }

    const published = await publishToRelays(this.nostr, snapshotEvent, this.relayUrls);

    const siteUrl = buildNsiteUrl({
      pubkeyHex: pubkey,
      npub,
      gateway: this.gateway,
      siteIdentifier: this.siteIdentifier,
    });

    return {
      // The site itself is unchanged, so the deploy result still points at it.
      url: siteUrl,
      metadata: {
        pubkey,
        npub,
        provider: 'nsite',
        snapshotOnly: true,
        siteIdentifier: this.siteIdentifier,
        canonicalUrl: siteUrl,
        filesPublished: files.length,
        /** Blobs that had to be uploaded because no server held them yet. */
        filesUploaded: uploadedCount,
        skippedFiles,
        snapshot: {
          eventId: snapshotEvent.id,
          url: buildNsiteSnapshotUrl({
            snapshotEventId: snapshotEvent.id,
            gateway: this.snapshotGateway,
          }),
          aggregateHash,
          publishedTo: published.accepted,
        },
      },
    };
  }
}
