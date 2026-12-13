import { describe, it, expect } from 'vitest';
import {
  buildNsiteSnapshotUrl,
  computeAggregateHash,
  hexToBase36,
  isValidDTag,
  NSITE_SNAPSHOT_KIND,
  projectNameToDTag,
  siteCoordinate,
  NSITE_NAMED_SITE_KIND,
  NSITE_ROOT_SITE_KIND,
} from './nsite';

describe('computeAggregateHash', () => {
  // Vectors from NIP-5A's "Aggregate Hash" section.
  const indexPath = '/index.html';
  const indexHash = '186ea5fd14e88fd1ac49351759e7ab906fa94892002b60bf7f5a428f28ca1c99';
  const faviconPath = '/favicon.ico';
  const faviconHash = 'fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321';

  it('matches the documented algorithm for the example inputs', async () => {
    const expectedLines = [
      `${indexHash} ${indexPath}\n`,
      `${faviconHash} ${faviconPath}\n`,
    ].sort();

    const bytes = new TextEncoder().encode(expectedLines.join(''));
    const digest = await crypto.subtle.digest('SHA-256', bytes.buffer as ArrayBuffer);
    const expected = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const actual = await computeAggregateHash([
      ['path', indexPath, indexHash],
      ['path', faviconPath, faviconHash],
    ]);

    expect(actual).toBe(expected);
  });

  it('is independent of tag order', async () => {
    const a = await computeAggregateHash([
      ['path', '/index.html', indexHash],
      ['path', '/favicon.ico', faviconHash],
    ]);
    const b = await computeAggregateHash([
      ['path', '/favicon.ico', faviconHash],
      ['path', '/index.html', indexHash],
    ]);

    expect(a).toBe(b);
  });

  it('ignores non-path tags', async () => {
    const withExtras = await computeAggregateHash([
      ['d', 'blog'],
      ['path', '/index.html', indexHash],
      ['x', 'deadbeef', 'aggregate'],
      ['server', 'https://blossom.example.com'],
      ['app', '31990:abc:my-app', 'wss://relay.example.com'],
    ]);
    const pathsOnly = await computeAggregateHash([
      ['path', '/index.html', indexHash],
    ]);

    expect(withExtras).toBe(pathsOnly);
  });

  it('changes when a file hash changes', async () => {
    const before = await computeAggregateHash([['path', '/index.html', indexHash]]);
    const after = await computeAggregateHash([['path', '/index.html', faviconHash]]);

    expect(before).not.toBe(after);
  });

  it('returns a lowercase 64-character hex digest', async () => {
    const hash = await computeAggregateHash([['path', '/index.html', indexHash]]);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('hexToBase36', () => {
  it('always produces a 50-character lowercase label', () => {
    const label = hexToBase36('0'.repeat(64));

    expect(label).toHaveLength(50);
    expect(label).toMatch(/^[0-9a-z]{50}$/);
  });

  it('encodes distinct inputs distinctly', () => {
    const a = hexToBase36('a'.repeat(64));
    const b = hexToBase36('b'.repeat(64));

    expect(a).not.toBe(b);
  });
});

describe('buildNsiteSnapshotUrl', () => {
  it('builds the canonical v<snapshotId> host form', () => {
    const eventId = '9f8e7d6c5b4a39281716151413121110ffeeddccbbaa99887766554433221100';
    const url = buildNsiteSnapshotUrl({ snapshotEventId: eventId, gateway: 'nsite.lol' });

    const label = url.replace('https://v', '').replace('.nsite.lol', '');
    expect(label).toHaveLength(50);
    expect(url.startsWith('https://v')).toBe(true);
    expect(url.endsWith('.nsite.lol')).toBe(true);
  });
});

describe('siteCoordinate', () => {
  const pubkey = '0'.repeat(64);

  it('uses the named-site kind when an identifier is present', () => {
    expect(siteCoordinate({ pubkey, siteIdentifier: 'blog' }))
      .toBe(`${NSITE_NAMED_SITE_KIND}:${pubkey}:blog`);
  });

  it('uses the root-site kind without an identifier', () => {
    expect(siteCoordinate({ pubkey }))
      .toBe(`${NSITE_ROOT_SITE_KIND}:${pubkey}:`);
  });
});

describe('nsite constants', () => {
  it('uses the NIP-5A kind numbers', () => {
    expect(NSITE_ROOT_SITE_KIND).toBe(15128);
    expect(NSITE_NAMED_SITE_KIND).toBe(35128);
    expect(NSITE_SNAPSHOT_KIND).toBe(5128);
  });
});

describe('projectNameToDTag', () => {
  it('produces a valid dTag for ordinary names', async () => {
    const dTag = await projectNameToDTag('My Great Site');

    expect(isValidDTag(dTag)).toBe(true);
    expect(dTag).toBe('my-great-site');
  });

  it('is deterministic for names without alphanumeric content', async () => {
    const a = await projectNameToDTag('!!!');
    const b = await projectNameToDTag('!!!');

    expect(a).toBe(b);
    expect(isValidDTag(a)).toBe(true);
  });
});
