import type { JSRuntimeFS } from '../JSRuntime';
import type { NostrSigner, NPool } from '@nostrify/nostrify';

export interface DeployOptions {
  /** Project ID */
  projectId: string;
  /** Path to the project directory */
  projectPath: string;
  /**
   * Called as the deploy moves along, for adapters that can say how far it has
   * got. Purely informational: an adapter that reports nothing still works.
   */
  onProgress?: (progress: DeployProgress) => void;
  /** Aborts the deploy, for adapters that can stop partway. */
  signal?: AbortSignal;
}

/** Where a deploy has got to, phrased for the person waiting on it. */
export interface DeployProgress {
  /** What is happening now, e.g. "Uploading files". */
  stage: string;
  /** Translation key for {@link stage}, so the UI can localise it. */
  stageKey?: string;
  /** How much of this stage is done, 0–1, when that can be measured. */
  fraction?: number;
  /** Supporting figures, e.g. "12 of 40 files". */
  detail?: string;
}

/**
 * Throw if the deploy was cancelled.
 *
 * Adapters call this at the boundaries where stopping is harmless — between
 * uploads, before publishing — rather than mid-request, so a cancel never
 * leaves a half-written manifest behind.
 */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Deployment cancelled', 'AbortError');
}

export interface DeployResult {
  /** The deployed URL */
  url: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

export interface DeployAdapter {
  /** Deploy a project */
  deploy(options: DeployOptions): Promise<DeployResult>;
}

export interface NetlifyDeployConfig {
  fs: JSRuntimeFS;
  apiKey: string;
  baseURL?: string;
  siteName?: string;
  siteId?: string;
  corsProxy?: string;
}

export interface VercelDeployConfig {
  fs: JSRuntimeFS;
  apiKey: string;
  baseURL?: string;
  teamId?: string;
  projectName?: string;
  corsProxy?: string;
}

export interface NsiteDeployConfig {
  fs: JSRuntimeFS;
  nostr: NPool;
  /** Nostr signer for the logged-in user — used to sign auth events and the manifest */
  signer: NostrSigner;
  gateway: string;
  /**
   * The gateway whose domain a published snapshot is linked on.
   *
   * Snapshots are plain nsite events served by any nsite gateway, so the host
   * in the link is a *choice*, not a property of the snapshot. Defaults to
   * {@link gateway}, which is right for a plain nsite deploy.
   *
   * A gateway-backed deploy (npanel) must set this explicitly: its own domain
   * (e.g. `shakespeare.wtf`) serves the site under a claimed name and knows
   * nothing about `v{snapshotId}` subdomains, so linking a snapshot there would
   * produce a dead URL.
   */
  snapshotGateway?: string;
  relayUrls: string[];
  blossomServers: string[];
  /** Optional site title included as a ["title", ...] tag in the manifest */
  siteTitle?: string;
  /** Optional site description included as a ["description", ...] tag in the manifest */
  siteDescription?: string;
  /** Optional source repository location included as a ["source", ...] tag in the manifest */
  sourceUrl?: string;
  /**
   * Optional named-site identifier (the `d` tag value).
   * When set → publishes kind 35128 (named site), URL = {base36pubkey}{identifier}.{gateway}
   * When absent → publishes kind 15128 (root site), URL = {npub}.{gateway}
   */
  siteIdentifier?: string;
  /**
   * Also publish a NIP-5A manifest snapshot (kind 5128) of this deploy, which
   * keeps the version addressable by snapshot event id. Off by default because
   * it costs one extra event per deploy.
   */
  publishSnapshot?: boolean;
  /**
   * Publish *only* the snapshot, without republishing the manifest.
   *
   * A snapshot captures a site version that is already live, so this reuses the
   * current `<project>/dist` and records it as a new kind 5128 event. It exists
   * so a version can be preserved without a full deploy — no re-upload, no new
   * manifest event, and no signer round-trip for the manifest itself.
   *
   * Requires {@link publishSnapshot} to have a point; the adapter treats this
   * flag as implying one.
   */
  snapshotOnly?: boolean;
}

/**
 * A gateway that serves an nsite under a name it holds for you.
 *
 * `siteIdentifier` is not configurable: the gateway's hostname and the site's
 * `d` tag are the same label, so that a second gateway asked to serve the site
 * lands on the same name.
 */
export interface NpanelDeployConfig extends Omit<NsiteDeployConfig, 'siteIdentifier'> {
  /**
   * The gateway's dashboard hostname, which is also its API origin — the `u`
   * tag of every NIP-98 request has to name it, so it is not interchangeable
   * with the domain sites are served under.
   */
  dashboardHost: string;
  /** The domain the site is served under, e.g. `shakespeare.wtf`. */
  domain: string;
  /** The single label in front of {@link domain}, and the site's `d` tag. */
  subdomain: string;
}

export interface CloudflareDeployConfig {
  fs: JSRuntimeFS;
  apiKey: string;
  accountId: string;
  baseURL?: string;
  baseDomain?: string;
  projectName?: string;
  corsProxy?: string;
  esmUrl: string;
}

export interface DenoDeployConfig {
  fs: JSRuntimeFS;
  apiKey: string;
  organizationId: string;
  baseURL?: string;
  baseDomain?: string;
  projectName?: string;
  corsProxy?: string;
}

export interface RailwayDeployConfig {
  fs: JSRuntimeFS;
  apiKey: string;
  baseURL?: string;
  workspaceId?: string;
  projectId?: string;
  environmentId?: string;
  serviceId?: string;
  projectName?: string;
  corsProxy?: string;
}

export interface PresetDeployProvider {
  id: string;
  type: 'npanel' | 'netlify' | 'vercel' | 'nsite' | 'cloudflare' | 'deno' | 'railway';
  name: string;
  description: string;
  baseURL?: string;
  requiresNostr?: boolean;
  apiKeyLabel?: string;
  apiKeyURL?: string;
  accountIdLabel?: string;
  accountIdURL?: string;
  organizationIdLabel?: string;
  organizationIdURL?: string;
  proxy?: boolean;
}
