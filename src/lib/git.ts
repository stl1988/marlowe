import git, { FetchResult, GitHttpRequest, GitHttpResponse, HttpClient } from 'isomorphic-git';
import { proxyUrl } from './proxyUrl';
import { readGitSettings } from './configUtils';
import { NostrURI } from './NostrURI';
import type { NostrEvent, NostrSigner, NPool } from '@nostrify/nostrify';
import type { JSRuntimeFS } from './JSRuntime';
import type { GitCredential } from '@/contexts/GitSettingsContext';
import { findCredentialsForRepo } from './gitCredentials';
import { GitDivergedError } from './errors/GitDivergedError';

export interface GitOptions {
  fs: JSRuntimeFS;
  nostr: NPool;
  relayList?: { url: URL; read: boolean; write: boolean }[];
  graspList?: { url: URL }[];
  systemAuthor?: { name: string; email: string };
  signer?: NostrSigner;
  credentials?: GitCredential[];
  corsProxy?: string;
  gitProxyOrigins?: string[];
  fetch?: typeof globalThis.fetch;
}

/**
 * Git class that wraps isomorphic-git and provides a cleaner interface.
 * Instantiate with an fs implementation, optional corsProxy string, and optional gitProxyOrigins list.
 * All methods have the same names as isomorphic-git but don't require
 * passing fs, http, and corsProxy each time.
 */
export class Git {
  private fs: JSRuntimeFS;
  private nostr: NPool;
  private relayList?: { url: URL; read: boolean; write: boolean }[];
  private graspList?: { url: URL }[];
  private systemAuthor: { name: string; email: string };
  private signer?: NostrSigner;
  private corsProxy?: string;
  private gitProxyOrigins: string[];
  private credentials?: GitCredential[];
  private customFetch?: typeof globalThis.fetch;

  constructor(options: GitOptions) {
    this.fs = options.fs;
    this.nostr = options.nostr;
    this.corsProxy = options.corsProxy;
    this.gitProxyOrigins = options.gitProxyOrigins ?? [];
    this.relayList = options.relayList;
    this.graspList = options.graspList;
    this.systemAuthor = options.systemAuthor ?? {
      name: 'shakespeare.diy',
      email: 'assistant@shakespeare.diy',
    };
    this.credentials = options.credentials;
    this.signer = options.signer;
    this.customFetch = options.fetch;
  }

  // Shared onAuth method
  onAuth = (url: string) => {
    if (this.credentials) {
      return findCredentialsForRepo(url, this.credentials);
    }
  }

  // Get HTTP adapter for the given URL
  private httpForUrl(url: string | null | undefined): HttpClient {
    if (!url || url.startsWith('nostr://')) {
      return new GitHttp(undefined, this.customFetch);
    }

    // Check if the URL's origin is in the proxy origins list
    try {
      const urlObj = new URL(url);
      const origin = urlObj.origin;

      if (this.gitProxyOrigins.includes(origin)) {
        return new GitHttp(this.corsProxy, this.customFetch);
      }
    } catch {
      // Invalid URL, don't use proxy
    }

    return new GitHttp(undefined, this.customFetch);
  }

  // Repository initialization and configuration
  async init(options: Omit<Parameters<typeof git.init>[0], 'fs'>) {
    return git.init({
      fs: this.fs,
      ...options,
    });
  }

  async clone(options: Omit<Parameters<typeof git.clone>[0], 'fs' | 'http' | 'corsProxy'>) {
    // Check if the URL is a Nostr URI
    if (options.url.startsWith('nostr://')) {
      const nostrURI = await NostrURI.parse(options.url);
      // Try cloning from Nostr
      return this.nostrClone(nostrURI, {
        ...options,
        cache: options.cache || {},
      });
    }

    // Regular Git URL
    return git.clone({
      fs: this.fs,
      http: this.httpForUrl(options.url),
      onAuth: this.onAuth,
      ...options,
    });
  }

  // Working with files
  async add(options: Omit<Parameters<typeof git.add>[0], 'fs'>) {
    return git.add({
      fs: this.fs,
      ...options,
    });
  }

  async remove(options: Omit<Parameters<typeof git.remove>[0], 'fs'>) {
    return git.remove({
      fs: this.fs,
      ...options,
    });
  }

  async status(options: Omit<Parameters<typeof git.status>[0], 'fs'>) {
    return git.status({
      fs: this.fs,
      ...options,
    });
  }

  async statusMatrix(options: Omit<Parameters<typeof git.statusMatrix>[0], 'fs'>) {
    return git.statusMatrix({
      fs: this.fs,
      ...options,
    });
  }

  // Commits and history
  async commit(options: Omit<Parameters<typeof git.commit>[0], 'fs'>) {
    const { author, coAuthorEnabled } = await this.getGitSettings();

    // Add system co-author if enabled. Idempotent: a message that already
    // carries the trailer (an amended or re-applied commit) must not get a
    // second one, and `message` may be absent when it comes from MERGE_MSG.
    let message = options.message;
    const coAuthor = `Co-authored-by: ${this.systemAuthor.name} <${this.systemAuthor.email}>`;
    if (coAuthorEnabled && message !== undefined && !message.includes(coAuthor)) {
      message = `${message.replace(/\n+$/, '')}\n\n${coAuthor}`;
    }

    // With a detached HEAD, isomorphic-git would write the commit to a ref
    // named after HEAD's oid; point it at HEAD itself instead. This is what
    // makes committing on a detached HEAD (after checking out a commit)
    // behave the way git does.
    let ref = options.ref;
    if (!ref && !options.noUpdateBranch) {
      const branch = await git.currentBranch({ fs: this.fs, dir: options.dir, gitdir: options.gitdir });
      if (!branch) ref = 'HEAD';
    }

    return git.commit({
      fs: this.fs,
      ...options,
      ref,
      // A caller (merge, revert, cherry-pick) may supply its own author and
      // committer — replayed commits keep the original author.
      author: options.author ?? author,
      committer: options.committer ?? author,
      message,
    });
  }

  async log(options: Omit<Parameters<typeof git.log>[0], 'fs'>) {
    return git.log({
      fs: this.fs,
      ...options,
    });
  }

  async readCommit(options: Omit<Parameters<typeof git.readCommit>[0], 'fs'>) {
    return git.readCommit({
      fs: this.fs,
      ...options,
    });
  }

  // Branches
  async branch(options: Omit<Parameters<typeof git.branch>[0], 'fs'>) {
    return git.branch({
      fs: this.fs,
      ...options,
    });
  }

  async checkout(options: Omit<Parameters<typeof git.checkout>[0], 'fs'>) {
    return git.checkout({
      fs: this.fs,
      ...options,
    });
  }

  async currentBranch(options: Omit<Parameters<typeof git.currentBranch>[0], 'fs'>) {
    return git.currentBranch({
      fs: this.fs,
      ...options,
    });
  }

  async deleteBranch(options: Omit<Parameters<typeof git.deleteBranch>[0], 'fs'>) {
    return git.deleteBranch({
      fs: this.fs,
      ...options,
    });
  }

  async listBranches(options: Omit<Parameters<typeof git.listBranches>[0], 'fs'>) {
    return git.listBranches({
      fs: this.fs,
      ...options,
    });
  }

  // Remote operations
  async addRemote(options: Omit<Parameters<typeof git.addRemote>[0], 'fs'>) {
    return git.addRemote({
      fs: this.fs,
      ...options,
    });
  }

  async deleteRemote(options: Omit<Parameters<typeof git.deleteRemote>[0], 'fs'>) {
    return git.deleteRemote({
      fs: this.fs,
      ...options,
    });
  }

  async listRemotes(options: Omit<Parameters<typeof git.listRemotes>[0], 'fs'>) {
    return git.listRemotes({
      fs: this.fs,
      ...options,
    });
  }

  async getRemoteInfo(options: Omit<Parameters<typeof git.getRemoteInfo>[0], 'http' | 'corsProxy'>) {
    // Check if the URL is a Nostr URI
    if (options.url.startsWith('nostr://')) {
      const nostrURI = await NostrURI.parse(options.url);
      return this.getNostrRemoteInfo(nostrURI);
    }

    return git.getRemoteInfo({
      http: this.httpForUrl(options.url),
      onAuth: this.onAuth,
      ...options,
    });
  }

  async fetch(options: Omit<Parameters<typeof git.fetch>[0], 'fs' | 'http' | 'corsProxy'>) {
    // Check if this is a Nostr repository by looking at the remote URL
    const remote = options.remote || 'origin';
    const dir = options.dir || '.';
    const remoteUrl = options.url || await this.getRemoteURL(dir, remote);

    if (remoteUrl && remoteUrl.startsWith('nostr://')) {
      const nostrURI = await NostrURI.parse(remoteUrl);
      return this.nostrFetch(nostrURI, {
        ...options,
        cache: options.cache || {},
        remote,
        dir,
      });
    }

    // Regular Git fetch
    return git.fetch({
      fs: this.fs,
      http: this.httpForUrl(remoteUrl),
      onAuth: this.onAuth,
      ...options,
      remote,
    });
  }

  async pull(options: Omit<Parameters<typeof git.pull>[0], 'fs' | 'http' | 'author' | 'corsProxy'>) {
    // Check if this is a Nostr repository by looking at the remote URL
    const remote = options.remote || 'origin';
    const dir = options.dir || '.';
    const remoteUrl = options.url || await this.getRemoteURL(dir, remote);
    const { author } = await this.getGitSettings();

    if (remoteUrl && remoteUrl.startsWith('nostr://')) {
      const nostrURI = await NostrURI.parse(remoteUrl);
      return this.nostrPull(nostrURI, {
        ...options,
        cache: options.cache || {},
        author,
        remote,
        dir,
      });
    }

    // Regular Git pull
    return git.pull({
      fs: this.fs,
      http: this.httpForUrl(remoteUrl),
      onAuth: this.onAuth,
      ...options,
      author,
    });
  }

  async push(options: Omit<Parameters<typeof git.push>[0], 'fs' | 'http' | 'onAuth' | 'corsProxy'>) {
    // Check if this is a Nostr repository by looking at the remote URL
    const remote = options.remote || 'origin';
    const dir = options.dir || '.';
    const remoteUrl = options.url || await this.getRemoteURL(dir, remote);

    // Safety check: unless the caller explicitly requested a force push,
    // verify the remote branch (after fetching its latest state) is an
    // ancestor of what we're about to push. This prevents silently
    // clobbering newer work pushed from another device/browser. This is
    // especially important for Nostr/ngit remotes, where the underlying
    // git server(s) may not enforce fast-forward-only pushes, and for
    // regular HTTP remotes where isomorphic-git's own guard isn't always
    // reliable across all server configurations.
    if (!options.force) {
      await this.assertFastForward({
        dir,
        remote,
        ref: options.ref,
        remoteUrl,
      });
    }

    if (remoteUrl && remoteUrl.startsWith('nostr://')) {
      const nostrURI = await NostrURI.parse(remoteUrl);
      return this.nostrPush(nostrURI, {
        ...options,
        cache: options.cache || {},
        remote,
        dir,
      });
    }

    return git.push({
      fs: this.fs,
      http: this.httpForUrl(remoteUrl),
      onAuth: this.onAuth,
      ...options,
    });
  }

  /**
   * Fetches the latest remote state for `ref` and throws GitDivergedError if
   * the local branch is not a fast-forward descendant of the remote branch
   * (i.e. the remote has commits we don't have locally). This guards against
   * accidentally overwriting newer work made on another device.
   */
  private async assertFastForward(options: { dir: string; remote: string; ref?: string; remoteUrl: string | null }): Promise<void> {
    const { dir, remote, remoteUrl } = options;

    const ref = options.ref || await git.currentBranch({ fs: this.fs, dir }) || undefined;
    if (!ref) {
      // Detached HEAD or no branch info — nothing sensible to compare against
      return;
    }

    try {
      // Fetch the latest remote state (works for both regular and Nostr remotes)
      await this.fetch({ dir, remote, ref, singleBranch: true });
    } catch {
      // If we can't reach the remote to check, don't block the push here —
      // the push itself will fail with a network error if the remote is
      // truly unreachable.
      return;
    }

    const remoteRef = `refs/remotes/${remote}/${ref}`;

    let remoteOid: string;
    try {
      remoteOid = await git.resolveRef({ fs: this.fs, dir, ref: remoteRef });
    } catch {
      // No remote-tracking ref yet — remote branch doesn't exist, nothing to diverge from
      return;
    }

    let localOid: string;
    try {
      localOid = await git.resolveRef({ fs: this.fs, dir, ref });
    } catch {
      return;
    }

    if (remoteOid === localOid) {
      return; // Up to date
    }

    const localIsDescendant = await git.isDescendent({
      fs: this.fs,
      dir,
      oid: localOid,
      ancestor: remoteOid,
    }).catch(() => false);

    if (!localIsDescendant) {
      throw new GitDivergedError(
        `The remote branch '${ref}' on ${remoteUrl ?? remote} has changes that aren't in your local repository ` +
        `(likely pushed from another device). Pushing now would overwrite that work. ` +
        `Pull the latest changes first, resolve any conflicts, then push again.`
      );
    }
  }

  // Tags
  async tag(options: Omit<Parameters<typeof git.tag>[0], 'fs'>) {
    return git.tag({
      fs: this.fs,
      ...options,
    });
  }

  async deleteTag(options: Omit<Parameters<typeof git.deleteTag>[0], 'fs'>) {
    return git.deleteTag({
      fs: this.fs,
      ...options,
    });
  }

  async listTags(options: Omit<Parameters<typeof git.listTags>[0], 'fs'>) {
    return git.listTags({
      fs: this.fs,
      ...options,
    });
  }

  // Configuration
  async getConfig(options: Omit<Parameters<typeof git.getConfig>[0], 'fs'>) {
    return git.getConfig({
      fs: this.fs,
      ...options,
    });
  }

  async setConfig(options: Omit<Parameters<typeof git.setConfig>[0], 'fs'>) {
    return git.setConfig({
      fs: this.fs,
      ...options,
    });
  }

  async getConfigAll(options: Omit<Parameters<typeof git.getConfigAll>[0], 'fs'>) {
    return git.getConfigAll({
      fs: this.fs,
      ...options,
    });
  }

  // Walking and comparisons

  async walk(options: Omit<Parameters<typeof git.walk>[0], 'fs'>) {
    return git.walk({
      fs: this.fs,
      ...options,
    });
  }

  // Reset operations
  async resetIndex(options: Omit<Parameters<typeof git.resetIndex>[0], 'fs'>) {
    return git.resetIndex({
      fs: this.fs,
      ...options,
    });
  }

  // Object operations
  async readObject(options: Omit<Parameters<typeof git.readObject>[0], 'fs'>) {
    return git.readObject({
      fs: this.fs,
      ...options,
    });
  }

  async writeObject(options: Omit<Parameters<typeof git.writeObject>[0], 'fs'>) {
    return git.writeObject({
      fs: this.fs,
      ...options,
    });
  }

  async readTree(options: Omit<Parameters<typeof git.readTree>[0], 'fs'>) {
    return git.readTree({
      fs: this.fs,
      ...options,
    });
  }

  async writeTree(options: Omit<Parameters<typeof git.writeTree>[0], 'fs'>) {
    return git.writeTree({
      fs: this.fs,
      ...options,
    });
  }

  async readBlob(options: Omit<Parameters<typeof git.readBlob>[0], 'fs'>) {
    return git.readBlob({
      fs: this.fs,
      ...options,
    });
  }

  async writeBlob(options: Omit<Parameters<typeof git.writeBlob>[0], 'fs'>) {
    return git.writeBlob({
      fs: this.fs,
      ...options,
    });
  }

  // Index operations
  async updateIndex(options: Omit<Parameters<typeof git.updateIndex>[0], 'fs'>) {
    return git.updateIndex({
      fs: this.fs,
      ...options,
    });
  }

  // Merge operations
  async merge(options: Omit<Parameters<typeof git.merge>[0], 'fs' | 'author'>) {
    const { author } = await this.getGitSettings();

    return git.merge({
      fs: this.fs,
      ...options,
      author,
    });
  }

  async findMergeBase(options: Omit<Parameters<typeof git.findMergeBase>[0], 'fs'>) {
    return git.findMergeBase({
      fs: this.fs,
      ...options,
    });
  }

  // Utilities
  async isDescendent(options: Omit<Parameters<typeof git.isDescendent>[0], 'fs'>) {
    return git.isDescendent({
      fs: this.fs,
      ...options,
    });
  }

  async findRoot(options: Omit<Parameters<typeof git.findRoot>[0], 'fs'>) {
    return git.findRoot({
      fs: this.fs,
      ...options,
    });
  }

  async getRemoteInfo2(options: Omit<Parameters<typeof git.getRemoteInfo2>[0], 'http' | 'corsProxy'>) {
    return git.getRemoteInfo2({
      http: this.httpForUrl(options.url),
      onAuth: this.onAuth,
      ...options,
    });
  }

  async listFiles(options: Omit<Parameters<typeof git.listFiles>[0], 'fs'>) {
    return git.listFiles({
      fs: this.fs,
      ...options,
    });
  }

  async hashBlob(options: Parameters<typeof git.hashBlob>[0]) {
    return git.hashBlob(options);
  }

  async annotatedTag(options: Omit<Parameters<typeof git.annotatedTag>[0], 'fs'>) {
    return git.annotatedTag({
      fs: this.fs,
      ...options,
    });
  }

  async readTag(options: Omit<Parameters<typeof git.readTag>[0], 'fs'>) {
    return git.readTag({
      fs: this.fs,
      ...options,
    });
  }

  async writeTag(options: Omit<Parameters<typeof git.writeTag>[0], 'fs'>) {
    return git.writeTag({
      fs: this.fs,
      ...options,
    });
  }

  async writeRef(options: Omit<Parameters<typeof git.writeRef>[0], 'fs'>) {
    return git.writeRef({
      fs: this.fs,
      ...options,
    });
  }

  async deleteRef(options: Omit<Parameters<typeof git.deleteRef>[0], 'fs'>) {
    return git.deleteRef({
      fs: this.fs,
      ...options,
    });
  }

  async listNotes(options: Omit<Parameters<typeof git.listNotes>[0], 'fs'>) {
    return git.listNotes({
      fs: this.fs,
      ...options,
    });
  }

  async readNote(options: Omit<Parameters<typeof git.readNote>[0], 'fs'>) {
    return git.readNote({
      fs: this.fs,
      ...options,
    });
  }

  async addNote(options: Omit<Parameters<typeof git.addNote>[0], 'fs'>) {
    return git.addNote({
      fs: this.fs,
      ...options,
    });
  }

  async removeNote(options: Omit<Parameters<typeof git.removeNote>[0], 'fs'>) {
    return git.removeNote({
      fs: this.fs,
      ...options,
    });
  }

  // Packfile operations
  async packObjects(options: Omit<Parameters<typeof git.packObjects>[0], 'fs'>) {
    return git.packObjects({
      fs: this.fs,
      ...options,
    });
  }

  async indexPack(options: Omit<Parameters<typeof git.indexPack>[0], 'fs'>) {
    return git.indexPack({
      fs: this.fs,
      ...options,
    });
  }

  // Additional utility methods
  async resolveRef(options: Omit<Parameters<typeof git.resolveRef>[0], 'fs'>) {
    return git.resolveRef({
      fs: this.fs,
      ...options,
    });
  }

  async expandRef(options: Omit<Parameters<typeof git.expandRef>[0], 'fs'>) {
    return git.expandRef({
      fs: this.fs,
      ...options,
    });
  }

  async expandOid(options: Omit<Parameters<typeof git.expandOid>[0], 'fs'>) {
    return git.expandOid({
      fs: this.fs,
      ...options,
    });
  }

  async listRefs(options: Omit<Parameters<typeof git.listRefs>[0], 'fs'>) {
    return git.listRefs({
      fs: this.fs,
      ...options,
    });
  }

  async listServerRefs(options: Omit<Parameters<typeof git.listServerRefs>[0], 'http' | 'corsProxy'>) {
    return git.listServerRefs({
      http: this.httpForUrl(options.url),
      onAuth: this.onAuth,
      ...options,
    });
  }

  async renameBranch(options: Omit<Parameters<typeof git.renameBranch>[0], 'fs'>) {
    return git.renameBranch({
      fs: this.fs,
      ...options,
    });
  }

  async isIgnored(options: Omit<Parameters<typeof git.isIgnored>[0], 'fs'>) {
    return git.isIgnored({
      fs: this.fs,
      ...options,
    });
  }

  async fastForward(options: Omit<Parameters<typeof git.fastForward>[0], 'fs'>) {
    return git.fastForward({
      fs: this.fs,
      ...options,
    });
  }

  async abortMerge(options: Omit<Parameters<typeof git.abortMerge>[0], 'fs'>) {
    return git.abortMerge({
      fs: this.fs,
      ...options,
    });
  }

  async writeCommit(options: Omit<Parameters<typeof git.writeCommit>[0], 'fs'>) {
    return git.writeCommit({
      fs: this.fs,
      ...options,
    });
  }

  // Version info
  version() {
    return git.version();
  }

  private async getGitSettings(): Promise<{ author: { name: string; email: string }; coAuthorEnabled: boolean }> {
    const {
      name,
      email,
      coAuthorEnabled = true,
    } = await readGitSettings(this.fs);

    if (name && email) {
      return {
        author: { name, email },
        coAuthorEnabled,
      };
    } else {
      return {
        author: this.systemAuthor,
        coAuthorEnabled,
      }
    }
  }

  // Nostr-specific helper methods

  /**
   * Get remote info for a Nostr repository URI
   */
  private async getNostrRemoteInfo(nostrURI: NostrURI): Promise<{
    capabilities: string[];
    refs: Record<string, string>;
    HEAD?: string;
  }> {
    const capabilities = ['symrefs', 'fetch', 'push'];
    const refs: Record<string, string> = {};

    const { state } = await this.fetchRepoEvents(nostrURI);

    if (!state) {
      return { capabilities, refs };
    }

    for (const [name, value] of state.tags) {
      if (name === 'HEAD' || name.startsWith('refs/')) {
        refs[name] = value;
      }
    }

    // Extract HEAD value - if it's a symbolic ref, extract the target
    // Keep the raw value in refs['HEAD'], return extracted target in HEAD field
    let headValue = refs['HEAD'];
    if (headValue?.startsWith('ref: ')) {
      headValue = headValue.substring(5); // Remove "ref: " prefix for the HEAD field
    }

    return {
      capabilities,
      refs,
      HEAD: headValue,
    };
  }

  private async nostrClone(nostrURI: NostrURI, options: Omit<Parameters<typeof git.clone>[0], 'fs' | 'http' | 'corsProxy'>): Promise<void> {
    const { repo, state } = await this.fetchRepoEvents(nostrURI);

    if (!repo) {
      throw new Error('Repository not found on Nostr network');
    }
    if (!state) {
      throw new Error('Repository state not found on Nostr network');
    }

    const HEAD = state.tags.find(([name]) => name === 'HEAD')?.[1];
    if (!HEAD) {
      throw new Error('Repository HEAD not found in state event');
    }

    // Determine if HEAD is symbolic or direct
    const headIsSymbolic = HEAD.startsWith('ref: ');
    const headRef = headIsSymbolic ? HEAD.substring(5) : HEAD;

    // Initialize a new Git repository
    await git.init({
      fs: this.fs,
      dir: options.dir,
      defaultBranch: 'main',
    });

    // Set the remote to the Nostr URI
    const remote = options.remote || 'origin';
    await git.addRemote({
      fs: this.fs,
      dir: options.dir,
      remote,
      url: nostrURI.toString(),
    });

    // Fetch from clone URLs to get the repository objects
    // This creates remote tracking branches (refs/remotes/origin/*)
    await this.nostrFetch(nostrURI, {
      ...options,
      remote,
    });

    // Checkout working directory if requested (extracts files from objects)
    // When checking out a branch name that doesn't exist locally but exists as a remote tracking branch,
    // checkout will automatically create the local branch and set up tracking configuration
    if (!options.noCheckout) {
      // Extract the branch name from the ref (e.g., "refs/heads/main" -> "main")
      const checkoutRef = headRef.startsWith('refs/heads/') ? headRef.substring(11) : headRef;

      await git.checkout({
        fs: this.fs,
        dir: options.dir,
        ref: checkoutRef,
        remote, // This tells checkout which remote to track
        cache: options.cache,
      });
    }

    // Set HEAD after checkout (checkout modifies HEAD, setting it to a commit SHA)
    await git.writeRef({
      fs: this.fs,
      dir: options.dir,
      ref: 'HEAD',
      value: headRef,
      symbolic: headIsSymbolic,
      force: true,
    });
  }

  async setRemoteURL(options: { dir: string; remote: string; url: string }): Promise<void> {
    // Remove the existing remote
    await git.deleteRemote({
      fs: this.fs,
      dir: options.dir,
      remote: options.remote,
    });

    // Add the remote with the new URL
    await git.addRemote({
      fs: this.fs,
      dir: options.dir,
      remote: options.remote,
      url: options.url,
    });
  }

  async getRemoteURL(dir: string, remote: string): Promise<string | null> {
    try {
      const remotes = await git.listRemotes({ fs: this.fs, dir });
      const remoteInfo = remotes.find(r => r.remote === remote);
      return remoteInfo?.url || null;
    } catch {
      return null;
    }
  }

  private async nostrFetch(nostrURI: NostrURI, options: Omit<Parameters<typeof git.fetch>[0], 'fs' | 'http' | 'url' | 'corsProxy'> & { remote: string; dir: string }): Promise<FetchResult> {
    // Fetch the latest repository state from Nostr
    const { repo, state } = await this.fetchRepoEvents(nostrURI);

    if (!repo) {
      throw new Error('Repository not found on Nostr network');
    }

    const remote = options.remote || 'origin';
    const cloneUrls = repo.tags.find(([name]) => name === 'clone')?.slice(1) ?? [];

    if (cloneUrls.length === 0) {
      throw new Error('No clone URLs found in repository announcement');
    }

    // Fetch from each clone URL
    for (const url of cloneUrls) {
      try {
        await Promise.race([
          new Promise((_, reject) => setTimeout(() => reject(new Error('Fetch from Nostr clone URL timed out')), 10_000)),
          git.fetch({
            ...options,
            fs: this.fs,
            http: this.httpForUrl(url),
            url,
            remote,
          }),
        ]);
      } catch {
        // Ignore fetch errors from individual clone URLs
      }
    }

    const result: FetchResult = {
      defaultBranch: null,
      fetchHead: null,
      fetchHeadDescription: null,
    };

    // Update refs based on fetched state
    for (const [name, val] of state?.tags ?? []) {
      if (name === 'HEAD' || name.startsWith('refs/')) {
        const symbolic = val.startsWith('ref: ');
        const value = symbolic ? this.toRemoteRef(val.substring(5), remote) : val;
        const ref = this.toRemoteRef(name, remote);

        await git.writeRef({
          fs: this.fs,
          dir: options.dir,
          ref,
          value,
          symbolic,
          force: true,
        });
      }
    }

    return result;
  }

  private async nostrPull(nostrURI: NostrURI, options: Omit<Parameters<typeof git.pull>[0], 'fs' | 'http' | 'corsProxy'> & { remote: string; dir: string; author: { name: string; email: string } }): Promise<void> {
    // First, fetch the latest changes from Nostr
    await this.nostrFetch(nostrURI, options);

    // Get the current branch
    const ref = options.ref || await git.currentBranch({
      fs: this.fs,
      dir: options.dir,
    });

    if (!ref) {
      throw new Error('Not on a branch');
    }

    // Construct the remote branch ref
    const remoteRef = options.remoteRef || await git.getConfig({
      fs: this.fs,
      dir: options.dir,
      path: `branch.${ref}.merge`,
    }) || `refs/heads/${ref}`;

    // Convert the remote ref to the remote tracking branch
    // e.g., refs/heads/main -> refs/remotes/origin/main
    const remote = options.remote || 'origin';
    const remoteTrackingBranch = this.toRemoteRef(remoteRef, remote);

    // Merge the remote tracking branch into the current branch
    await git.merge({
      fs: this.fs,
      dir: options.dir,
      ours: ref,
      theirs: remoteTrackingBranch,
      author: options.author,
      cache: options.cache,
    });
  }

  private async nostrPush(nostrURI: NostrURI, options: Omit<Parameters<typeof git.push>[0], 'fs' | 'http' | 'onAuth' | 'corsProxy'>) {
    if (!this.signer) {
      throw new Error('Signer required for Nostr push');
    }

    const dir = options.dir || '.';

    // Fetch the current repo events from Nostr
    const { repo, state } = await this.fetchRepoEvents(nostrURI);

    if (!repo) {
      throw new Error('Repository not found on Nostr network');
    }

    const cloneUrls = (repo.tags.find(([name]) => name === 'clone')?.slice(1) ?? [])
      .map((url) => {
        try {
          return new URL(url);
        } catch {
          return null;
        }
      })
      .filter((url): url is URL => url !== null);

    if (cloneUrls.length === 0) {
      throw new Error('No clone URLs found in repository announcement');
    }

    const stateTags: string[][] = [
      ['d', nostrURI.identifier],
    ];

    // Add HEAD ref
    // If a HEAD is already defined in the state event, preserve it unchanged
    // Otherwise, use the local repository's HEAD
    const existingHeadTag = state?.tags.find(([name]) => name === 'HEAD');
    if (existingHeadTag) {
      // Preserve the existing HEAD from the state event
      stateTags.push(existingHeadTag);
    } else {
      // No existing HEAD, use local HEAD
      // Check if HEAD is symbolic (points to a branch) by checking currentBranch
      const currentBranch = await git.currentBranch({
        fs: this.fs,
        dir,
      });

      if (currentBranch) {
        // Symbolic ref - HEAD points to a branch
        stateTags.push(['HEAD', `ref: refs/heads/${currentBranch}`]);
      } else {
        // Detached HEAD - use the commit SHA
        const headRef = await git.resolveRef({
          fs: this.fs,
          dir,
          ref: 'HEAD',
        });
        stateTags.push(['HEAD', headRef]);
      }
    }

    // Collect all branch refs
    const branchNames = await git.listRefs({
      fs: this.fs,
      dir,
      filepath: 'refs/heads',
    });

    for (const branchName of branchNames) {
      const refName = `refs/heads/${branchName}`;
      const oid = await git.resolveRef({
        fs: this.fs,
        dir,
        ref: refName,
      });
      stateTags.push([refName, oid]);
    }

    // Collect all tag refs
    const tagNames = await git.listRefs({
      fs: this.fs,
      dir,
      filepath: 'refs/tags',
    });

    for (const tagName of tagNames) {
      const refName = `refs/tags/${tagName}`;
      const oid = await git.resolveRef({
        fs: this.fs,
        dir,
        ref: refName,
      });
      stateTags.push([refName, oid]);
    }

    // Republish repo announcement event
    await this.nostr.event(repo, { signal: AbortSignal.timeout(5000) });

    // If the new state matches the existing state, avoid an unnecessary signing operation
    let stateEvent: NostrEvent;
    if (state && this.areTagsEqual(state.tags, stateTags)) {
      // Tags are identical, republish the existing state event
      stateEvent = state;
    } else {
      // Tags have changed, sign a new state event
      stateEvent = await this.signer.signEvent({
        kind: 30618,
        content: '',
        tags: stateTags,
        created_at: Math.floor(Date.now() / 1000),
      });
    }

    // Publish the state event to Nostr
    await this.nostr.event(stateEvent, { signal: AbortSignal.timeout(5000) });

    // Push to each clone URL
    const pushResults = await Promise.allSettled(
      cloneUrls.map((url) =>
        Promise.race([
          new Promise((_, reject) => setTimeout(() => reject(new Error('Push to Nostr clone URL timed out')), 60_000)),
          git.push({
            ...options,
            fs: this.fs,
            http: this.httpForUrl(url.href),
            onAuth: this.onAuth,
            url: url.href,
            dir,
          }),
        ])
      )
    );

    // Check if at least one push succeeded
    const successfulPushes = pushResults.filter((result) => result.status === 'fulfilled');

    if (successfulPushes.length === 0) {
      // Build detailed error message with breakdown for each URL
      const errorDetails = cloneUrls.map((url, index) => {
        const result = pushResults[index];
        if (result.status === 'rejected') {
          const error = result.reason;
          const errorMessage = error instanceof Error ? error.message : String(error);
          return `  - ${url.host}: ${errorMessage}`;
        }
        return `  - ${url.host}: Unknown error`;
      }).join('\n');

      throw new Error(`Failed to push to any clone URLs:\n${errorDetails}`);
    }
  }

  /** Compare two tag arrays for equality by sorting and stringifying */
  private areTagsEqual(tags1: string[][], tags2: string[][]): boolean {
    // Sort both tag arrays for comparison
    const sorted1 = [...tags1].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const sorted2 = [...tags2].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

    // Compare stringified versions
    return JSON.stringify(sorted1) === JSON.stringify(sorted2);
  }

  /** Fetch NIP-34 repo announcement and state events from relays */
  private async fetchRepoEvents(nostrURI: NostrURI): Promise<{ repo?: NostrEvent; state?: NostrEvent }> {
    const filter = {
      kinds: [30617, 30618],
      authors: [nostrURI.pubkey],
      '#d': [nostrURI.identifier],
    };

    const relayUrls = new Set<string>();

    if (nostrURI.relay) {
      relayUrls.add(nostrURI.relay);
    }
    for (const ngitRelay of this.graspList ?? []) {
      relayUrls.add(ngitRelay.url.href);
    }
    for (const relay of this.relayList ?? []) {
      if (relay.read) {
        relayUrls.add(relay.url.href);
      }
    }

    if (!relayUrls.size) {
      throw new Error('No relays available to fetch Nostr repository events');
    }

    const events = await this.nostr
      .group([...relayUrls].slice(0, 10))
      .query([filter], { signal: AbortSignal.timeout(5000)});

    // These are addressable (replaceable) events — multiple relays or stale
    // caches may return older copies alongside the current one. Always pick
    // the event with the highest created_at per kind, otherwise we risk
    // reading a stale HEAD/state (e.g. missing commits pushed from another
    // device) and silently operating on outdated data.
    const latestByKind = (kind: number): NostrEvent | undefined =>
      events
        .filter((e) => e.kind === kind)
        .sort((a, b) => b.created_at - a.created_at)[0];

    const repo = latestByKind(30617);
    const state = latestByKind(30618);

    return { repo, state };
  }

  /** Convert NIP-34 ref tags to remote refs */
  private toRemoteRef(ref: string, remote: string): string {
    if (ref === 'HEAD') {
      return `refs/remotes/${remote}/HEAD`;
    } else if (ref.startsWith('refs/heads/')) {
      return `refs/remotes/${remote}/${ref.substring(11)}`;
    }
    return ref;
  }
}

class GitHttp implements HttpClient {
  private proxy?: string;
  private fetch: typeof globalThis.fetch;

  constructor(proxy?: string, fetch?: typeof globalThis.fetch) {
    this.proxy = proxy;
    this.fetch = fetch ?? globalThis.fetch.bind(globalThis);
  }

  async request(request: GitHttpRequest): Promise<GitHttpResponse> {
    const method = request.method ?? "GET";
    const url = new URL(request.url);

    const target = this.proxy
      ? proxyUrl({ template: this.proxy, url })
      : url.href;

    const init: RequestInit = {
      method,
      headers: request.headers,
    };

    if (request.body) {
      const buffered = await collectToUint8Array(request.body);
      init.body = new Blob([new Uint8Array(buffered)]);
    }

    const response = await this.fetch(target, init);
    const headers = Object.fromEntries(response.headers.entries());

    // Workaround for servers (e.g. ngit-grasp / git.shakespeare.diy) that do not
    // advertise or honour the `report-status` capability but return an empty body
    // on a successful git-receive-pack (push).  isomorphic-git unconditionally
    // tries to parse "unpack ok" from the receive-pack response body and throws
    //   ParseError: Expected "unpack ok" or "unpack [error message]" but received ""
    // when the body is empty.  We detect this case and synthesise a minimal
    // pkt-line success response so isomorphic-git's parser is satisfied.
    const isReceivePack = request.url.endsWith('/git-receive-pack');
    if (isReceivePack && response.status === 200 && response.body) {
      const rawBody = await collectToUint8Array(readableStreamToAsyncIterator(response.body));

      // Check if the body is empty, or consists only of a flush packet (0000),
      // or does not already start with a valid pkt-line unpack response.
      const bodyText = new TextDecoder().decode(rawBody);
      const looksLikeUnpackResponse = bodyText.includes('unpack ok') || bodyText.includes('unpack ');

      if (!looksLikeUnpackResponse && (rawBody.byteLength === 0 || rawBody.byteLength <= 4)) {
        // Inject a synthetic "unpack ok" pkt-line response:
        //   000eunpack ok\n  (4-char hex length 14 = 0x0e, payload = "unpack ok\n" = 10 bytes)
        //   0000             (flush packet)
        const synthetic = new TextEncoder().encode('000eunpack ok\n0000');
        return {
          url: response.url,
          method,
          statusCode: response.status,
          statusMessage: response.statusText,
          body: uint8ArrayToAsyncIterator(synthetic),
          headers,
        };
      }

      // Body was non-empty — convert back to async iterator for isomorphic-git
      return {
        url: response.url,
        method,
        statusCode: response.status,
        statusMessage: response.statusText,
        body: uint8ArrayToAsyncIterator(rawBody),
        headers,
      };
    }

    const body = response.body ? readableStreamToAsyncIterator(response.body) : undefined;

    return {
      url: response.url,
      method,
      statusCode: response.status,
      statusMessage: response.statusText,
      body,
      headers,
    };
  }
}

// Drain an async iterable of Uint8Array into one Uint8Array
async function collectToUint8Array(
  src: AsyncIterable<Uint8Array> | AsyncIterableIterator<Uint8Array>
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of src) {
    chunks.push(chunk);
    total += chunk.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

// Wrap a single Uint8Array as a one-shot async iterator (used to re-emit
// a buffered HTTP response body back to isomorphic-git)
function uint8ArrayToAsyncIterator(data: Uint8Array): AsyncIterableIterator<Uint8Array> {
  let done = false;
  return {
    async next() {
      if (done) return { value: undefined, done: true };
      done = true;
      return { value: data, done: false };
    },
    async return() {
      done = true;
      return { value: undefined, done: true };
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

// Portable async iterator over a ReadableStream (works even if
// ReadableStream doesn't implement [Symbol.asyncIterator])
function readableStreamToAsyncIterator(
  stream: ReadableStream<Uint8Array>
): AsyncIterableIterator<Uint8Array> {
  const reader = stream.getReader();
  return {
    async next() {
      const { value, done } = await reader.read();
      return done ? { value: undefined, done: true } : { value, done: false };
    },
    async return() {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors
      }
      return { value: undefined, done: true };
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}