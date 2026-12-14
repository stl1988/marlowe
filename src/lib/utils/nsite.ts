/**
 * Utilities for the nsite v2 spec (NIP-5A).
 */

/** Root site manifest kind — replaceable per pubkey, no `d` tag. */
export const NSITE_ROOT_SITE_KIND = 15128;

/** Named site manifest kind — addressable by pubkey + kind + `d`. */
export const NSITE_NAMED_SITE_KIND = 35128;

/** Manifest snapshot kind — a regular event capturing one site version. */
export const NSITE_SNAPSHOT_KIND = 5128;

/**
 * The gateway snapshots are linked on when nothing else is configured.
 *
 * Snapshots are ordinary nsite events (kind 5128) that any nsite gateway can
 * serve at `v{snapshotId}.{gateway}`. `nsite.lol` is the neutral public one:
 * linking a snapshot on a gateway that merely *holds a name* for you (e.g.
 * `shakespeare.wtf`) would produce a dead URL, because that host serves a
 * claimed hostname, not `v…` subdomains.
 */
export const DEFAULT_SNAPSHOT_GATEWAY = 'nsite.lol';

/** Max length of a valid nsite dTag — must fit as a DNS label component */
const DTAG_MAX_LENGTH = 13;

/**
 * Valid nsite dTag pattern:
 *  - 1–13 lowercase alphanumeric characters or hyphens
 *  - Must start and end with an alphanumeric character (valid DNS label)
 *  - No consecutive hyphens
 *
 * Examples: "myblog", "my-blog", "site-2"
 */
const DTAG_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * Convert a project name into a valid nsite dTag identifier.
 *
 * Strategy:
 *  1. Lowercase, replace spaces/underscores/dots with hyphens, strip everything else.
 *  2. Collapse consecutive hyphens, strip leading/trailing hyphens.
 *  3. If the result is 1–13 chars and valid → use it directly.
 *  4. If too long → truncate to 13, then strip any trailing hyphens.
 *  5. If the result is empty (name had no alphanumeric content) →
 *     SHA-256 hash the original name and take the first 13 hex digits.
 *     This is fully deterministic: the same project name always produces the same dTag.
 *
 * The hash fallback produces lowercase hex (`[0-9a-f]`), which satisfies the dTag rules.
 */
export async function projectNameToDTag(name: string): Promise<string> {
  const slug = name
    .toLowerCase()
    .replace(/[\s_./]+/g, '-')   // spaces, underscores, dots → hyphens
    .replace(/[^a-z0-9-]/g, '')  // strip everything else
    .replace(/-{2,}/g, '-')      // collapse consecutive hyphens
    .replace(/^-+|-+$/g, '')     // strip leading/trailing hyphens
    .slice(0, DTAG_MAX_LENGTH)
    .replace(/-+$/g, '');        // re-strip trailing hyphens after truncation

  if (slug.length >= 1) {
    return slug;
  }

  // Name had no usable alphanumeric content — hash for a short, stable identifier
  const encoded = new TextEncoder().encode(name);
  const buf = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return hex.slice(0, DTAG_MAX_LENGTH);
}

/**
 * Validate that a string is an acceptable nsite dTag.
 *  - 1–13 characters
 *  - Lowercase alphanumeric and hyphens only
 *  - Must start and end with an alphanumeric character (valid DNS label)
 */
export function isValidDTag(value: string): boolean {
  return value.length >= 1 && value.length <= DTAG_MAX_LENGTH && DTAG_REGEX.test(value);
}

/**
 * Encode a 32-byte pubkey (as hex string) into a 50-character lowercase base36 string.
 * Used to build named-site subdomain URLs: `{base36pubkey}{dTag}.{gateway}`
 *
 * Ported from nsite.run/apps/spa/src/lib/base36.js
 */
export function pubkeyToBase36(pubkeyHex: string): string {
  // hex → Uint8Array
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(pubkeyHex.slice(i * 2, i * 2 + 2), 16);
  }

  const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
  const BASE = 36n;

  let value = 0n;
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8n) | BigInt(bytes[i]);
  }

  const digits: string[] = [];
  while (value > 0n) {
    digits.push(ALPHABET[Number(value % BASE)]);
    value = value / BASE;
  }

  return digits.reverse().join('').padStart(50, '0');
}

/**
 * Build the deployed URL for an nsite.
 *
 * - Named site (kind 35128): `https://{base36pubkey}{dTag}.{gateway}`
 * - Root site  (kind 15128): `https://{npub}.{gateway}`
 */
export function buildNsiteUrl(opts: {
  pubkeyHex: string;
  npub: string;
  gateway: string;
  siteIdentifier?: string;
}): string {
  const { pubkeyHex, npub, gateway, siteIdentifier } = opts;
  if (siteIdentifier) {
    const base36 = pubkeyToBase36(pubkeyHex);
    return `https://${base36}${siteIdentifier}.${gateway}`;
  }
  return `https://${npub}.${gateway}`;
}

/** Encode raw bytes as a lowercase base36 string (no padding). */
function bytesToBase36(bytes: Uint8Array): string {
  const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
  const BASE = 36n;

  let value = 0n;
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8n) | BigInt(bytes[i]);
  }

  if (value === 0n) return '0';

  const digits: string[] = [];
  while (value > 0n) {
    digits.push(ALPHABET[Number(value % BASE)]);
    value = value / BASE;
  }

  return digits.reverse().join('');
}

/**
 * Encode a 32-byte hex identifier (pubkey or event id) as the 50-character
 * lowercase base36 form that NIP-5A canonical subdomains use.
 */
export function hexToBase36(hex: string): string {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytesToBase36(bytes).padStart(50, '0');
}

/**
 * URL for one immutable snapshot, identified by its event id.
 * NIP-5A canonical form: `https://v{snapshotIdB36}.{gateway}`
 */
export function buildNsiteSnapshotUrl(opts: {
  snapshotEventId: string;
  gateway: string;
}): string {
  return `https://v${hexToBase36(opts.snapshotEventId)}.${opts.gateway}`;
}

/**
 * Compute the NIP-5A site aggregate hash.
 *
 * The digest identifies a specific site version and is independent of tag
 * order and of every non-`path` tag, so two manifests describing the same
 * files produce the same value (and therefore the same site version).
 *
 * Algorithm (normative):
 *   1. Collect every `path` tag.
 *   2. Emit `<sha256hash> <absolute-path>\n` per tag.
 *   3. Sort the lines lexicographically.
 *   4. SHA-256 the concatenated UTF-8 bytes.
 *   5. Encode the digest as lowercase hex.
 *
 * @param pathTags `["path", "/absolute/path", "<sha256>"]` triples.
 */
export async function computeAggregateHash(
  pathTags: Array<[string, string, string]> | string[][],
): Promise<string> {
  const lines = pathTags
    .filter((tag) => tag[0] === 'path' && typeof tag[1] === 'string' && typeof tag[2] === 'string')
    .map(([, path, hash]) => `${hash} ${path}\n`)
    .sort();

  const bytes = new TextEncoder().encode(lines.join(''));
  const digest = await crypto.subtle.digest('SHA-256', bytes.buffer as ArrayBuffer);

  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Whether an addressable coordinate (`kind:pubkey:d`) refers to a named site.
 * Used when deciding what a snapshot is capturing.
 */
export function isNamedSiteCoordinate(coordinate: string): boolean {
  return coordinate.startsWith(`${NSITE_NAMED_SITE_KIND}:`);
}

/**
 * Addressable coordinate for a site manifest, as used by the `a`/`A` tags.
 * Root sites have no identifier, so their coordinate ends after the pubkey.
 */
export function siteCoordinate(opts: {
  pubkey: string;
  siteIdentifier?: string;
}): string {
  const kind = opts.siteIdentifier ? NSITE_NAMED_SITE_KIND : NSITE_ROOT_SITE_KIND;
  return `${kind}:${opts.pubkey}:${opts.siteIdentifier ?? ''}`;
}
