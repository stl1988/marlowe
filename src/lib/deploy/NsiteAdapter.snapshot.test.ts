import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateSecretKey, getPublicKey } from 'nostr-tools';
import type { NostrSigner } from '@nostrify/nostrify';
import { NsiteAdapter } from './NsiteAdapter';
import type { JSRuntimeFS } from '../JSRuntime';

const secretKey = generateSecretKey();
const pubkey = getPublicKey(secretKey);

const signer: NostrSigner = {
  getPublicKey: async () => pubkey,
  signEvent: async (template) => ({
    ...template,
    id: 'a'.repeat(64),
    pubkey,
    sig: '0'.repeat(128),
  }),
} as NostrSigner;

/** A VFS holding one deployable file. */
function createFS(): JSRuntimeFS {
  return {
    readFile: vi.fn(async (path: string) => {
      if (path.endsWith('/index.html')) return new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]);
      throw new Error('ENOENT');
    }),
    readdir: vi.fn(async (path: string) => {
      if (path.endsWith('/dist')) {
        return [{ name: 'index.html', isDirectory: () => false, isFile: () => true }];
      }
      throw new Error('ENOENT');
    }),
    stat: vi.fn(async () => ({})),
  } as unknown as JSRuntimeFS;
}

function createAdapter(blossomServers: string[]): NsiteAdapter {
  return new NsiteAdapter({
    fs: createFS(),
    nostr: { relay: vi.fn(() => ({ publish: vi.fn(async () => undefined) })) } as never,
    signer,
    gateway: 'nsite.lol',
    relayUrls: ['wss://relay.example'],
    blossomServers,
    siteIdentifier: 'mysite',
    publishSnapshot: true,
    snapshotOnly: true,
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('snapshot-only blob availability', () => {
  it('uploads a blob that no server holds yet', async () => {
    // HEAD says missing everywhere; the PUT succeeds.
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === 'PUT'
        ? new Response(null, { status: 200 })
        : new Response(null, { status: 404 }),
    );

    const result = await createAdapter(['https://blossom.example']).deploy({
      projectId: 'p',
      projectPath: '/projects/p',
    });

    const methods = fetchMock.mock.calls.map((call) => (call[1] as RequestInit | undefined)?.method);
    expect(methods).toContain('PUT');

    // The upload is reported, so "snapshot only" does not silently upload.
    expect(result.metadata?.filesUploaded).toBe(1);
  });

  it('uploads nothing when every blob is already reachable', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    const result = await createAdapter(['https://blossom.example']).deploy({
      projectId: 'p',
      projectPath: '/projects/p',
    });

    const methods = fetchMock.mock.calls.map((call) => (call[1] as RequestInit | undefined)?.method);
    expect(methods).not.toContain('PUT');
    expect(result.metadata?.filesUploaded).toBe(0);
  });

  it('refuses to publish a snapshot whose files cannot be served', async () => {
    // Missing everywhere, and the upload fails too. Publishing anyway is what
    // produced "Bad Gateway: Unable to retrieve the requested file" — a
    // manifest that reads as complete and serves nothing.
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === 'PUT'
        ? new Response('nope', { status: 500 })
        : new Response(null, { status: 404 }),
    );

    await expect(
      createAdapter(['https://blossom.example']).deploy({ projectId: 'p', projectPath: '/projects/p' }),
    ).rejects.toThrow(/Cannot snapshot this build/);
  });

  it('checks every configured server before uploading again', async () => {
    // The first server is missing it, the second has it — no upload needed.
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes('has-it')
        ? new Response(null, { status: 200 })
        : new Response(null, { status: 404 }),
    );

    const result = await createAdapter(['https://missing.example', 'https://has-it.example']).deploy({
      projectId: 'p',
      projectPath: '/projects/p',
    });

    const methods = fetchMock.mock.calls.map((call) => (call[1] as RequestInit | undefined)?.method);
    expect(methods).not.toContain('PUT');
    expect(result.metadata?.filesUploaded).toBe(0);
  });
});
