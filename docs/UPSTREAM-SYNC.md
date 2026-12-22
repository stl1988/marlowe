# Upstream Sync: Shakespeare 9.22.0

Marlowe is a fork of [Shakespeare](https://shakespeare.diy). This document is
the **living status** of the incremental port to Shakespeare 9.22.0. It replaces
chat history: whoever reads this knows what is already here, what is missing, and
what is deliberately not being adopted.

- **Reference checkout**: `/projects/shakespeare-9-22-0` (version 9.22.0, with git history)
- **Marlowe target version**: see `package.json`
- **Last updated**: 2026-12-19 (Marlowe 10.37.0)

## The Rules

1. **One feature per release.** Its own version bump, its own commit.
2. **The build pipeline is off limits.** No `setInterval`, no heartbeat, no
   progress events outside real phase boundaries. (The heartbeat in 10.24.0
   brought large builds to a standstill — never again.)
3. **Never copy an upstream file wholesale.** Read it first, then build it into
   the Marlowe version. Marlowe diverges in many places.
4. **Marlowe-only features must survive** (see below).
5. **Every new UI string** must go into all 12 locales.
6. **After two failed repair attempts**, stop and report instead of guessing.
7. After each step: update `CHANGELOG.md`, `public/CHANGELOG.md`,
   `public/llms.txt` and this file.

## Marlowe-only — never replace with upstream

- PayPerQ credits, live balance and session costs (`useAICredits`, `ChatPane`)
- Economy Mode (prompt **and** technical enforcement in `SessionManager`)
- Reasoning History (`useSendReasoning`, `DotAI.readSendReasoning`)
- Build progress in the chat (`useBuildProgress`, `BuildProgressIndicator`)
- Preview reminder budget (`src/lib/viewport.ts`: 3 per prompt)
- Viewport / preview awareness in the system prompt
- Self-test loop guard in `SessionManager.startGeneration()`
- nsite **and** npanel deploys including manifest snapshots (NIP-5A kind 5128),
  aggregate hash, `SnapshotToggle`, snapshot history
- BUD-10 Blossom URI schema
- The changelog page (`/changelog`)
- 12 UI languages (upstream has 6)
- fal.ai image generation with `resolveImageModel()` as the single source of truth

## Status Overview

Legend: ✅ ported · 🔜 planned · ⏸️ deferred · ❌ deliberately not

| Upstream | Feature | Status | Marlowe release |
|---|---|---|---|
| 9.19.0 | Chat drafts per project | ✅ | 10.22.0 |
| 9.22.0 | Structured reasoning blocks (`reasoning_details`) | ✅ | 10.24.0 |
| 9.19/9.21 | Persistent image reading + region crop | ✅ | 10.19.0 |
| 9.20.2 | Signer failure explanation (manifest not signable) | ✅ | 10.26.0 |
| 9.19.0 | Copy button in chat messages | ✅ | 10.26.0 |
| 9.15.0 | Verify zap amount before payment (`bolt11.ts`, `lnurlPay.ts`) | ✅ | 10.26.0 |
| 9.22.0 | Edit images (`edit_image`) | ✅ | 10.28.0 |
| 9.22.0 | Robust git history (restore/undo/merge) | ✅ | 10.29.0 / 10.30.0 |
| 9.21.2 | Prompt caching (static system prompt + reminder) | ✅ (opt-in) | 10.32.0 |
| 9.19.0 | Message queue | ✅ | 10.33.0 |
| 9.18.0 | Deploy progress | ✅ | 10.34.0 |
| 9.18.0 | Background deploys + cancel | ✅ | 10.36.0 |
| 9.18.0 | Preview signer (NIP-07 in the iframe) | ✅ | 10.37.0 |
| 9.21.2 | Lockfile support (npm/pnpm/yarn/bun) | 🔜 | |
| 9.17.0 | Python (Pyodide) | 🔜 | |
| 9.17.0 | Typecheck (real tsc in a worker) | 🔜 | |
| 9.17.0 | `reasoning effort` setting | 🔜 | |
| 9.21.0 | Dictation (on-device speech recognition) | ⏸️ | |
| 9.20/9.22 | Agent browser (screenshots, drive the app) | 🔜 | |
| 9.17.0 | Real bash (`just-bash`) | 🔜 | |
| 9.20.1 | React Router v7 + dependency lift | ⏸️ | |
| 9.20.1 | curl: binary files intact | ⏸️ | |
| 9.9.2 | Named-site-only simplification | ❌ | |
| — | `vite-plugin-pwa` | ❌ | |

## Corrections to Earlier Assumptions

Two items were first judged "trivial fixes" and turned out much larger when
checked against the upstream history:

- **9.20.1 "open redirect"** is really the **React Router v7 upgrade**
  (51 files) plus `npm audit fix`, `@getalby/sdk` v8 and `nostr-tools` 2.25.
  The latter forces `@noble/hashes` v2 with different import paths (Marlowe is
  on 1.3.1). → its own dependency step, not "quick".
- **9.20.1 "binary curl"** needs `stdoutKind: 'bytes'` on
  `ShellCommandResult` **and** support in Marlowe's own shell executor
  (upstream uses `just-bash`). → only worthwhile together with the
  `just-bash` port.

## Notes for the Next Step

- `@scure/base` and `@noble/hashes` are resolved **transitively** through the
  lockfile in Marlowe (the esm plugin resolves transitive packages correctly).
  Marlowe uses `@noble/hashes` **v1** paths (`sha256`, `hmac`, `utils`);
  upstream uses v2 (`sha2.js`, `hmac.js`, `utils.js`). Always use the Marlowe
  paths when porting.
- Before any port: `cd /projects/shakespeare-9-22-0 && git log --oneline` — the
  checkout has history, so the exact commit can be found instead of guessing.
- **Read a build failure as a type error first.** In 10.26.0 a missing React
  import (`React.PointerEvent` without importing React) looked like "the build
  hangs", although the pipeline was untouched. First question on a silent or
  failing build: which file did I just touch? Not: is it hanging? Check new type
  references with `grep` before building.
- **Check hook return shapes, don't assume them.** `useGit()` returns
  `{ git }`, while most other hooks (`useFS`, `useNostr`, `useCurrentUser`,
  `useToast`) return their value directly. In 10.31.2 `const git = useGit()`
  was written, which only surfaced on click as
  "git.getRemoteURL is not a function" — the build saw nothing, because the
  wrong value was only passed along. Read a new hook's signature before using it.

## Non-upstream work (Marlowe-specific)

Changes unrelated to the 9.22.0 port that touch the deploy architecture and
must not be lost when porting:

- **`snapshotGateway` ≠ `gateway`** (10.27.0): snapshots are linked on a real
  nsite gateway, never on a name gateway's domain. For npanel deploys `gateway`
  is the gateway domain (`shakespeare.wtf`), which answers no
  `v{snapshotId}` subdomains. `NpanelAdapter` therefore sets
  `DEFAULT_SNAPSHOT_GATEWAY` (`nsite.lol`) explicitly unless configured
  otherwise. A test pins this.
- **`snapshotOnly`** (10.27.0): snapshot without redeploy through
  `NsiteAdapter.publishOnlySnapshot()` — no new manifest.
  **A snapshot names blobs, it does not contain them** (10.28.1): that is why
  `ensureBlobsAvailable()` checks every configured Blossom server first and
  uploads only genuinely missing blobs. Without that check a snapshot looked
  complete and answered "Bad Gateway: Unable to retrieve the requested file from
  storage servers". Keep that check when touching snapshot code.
- **Snapshot history** (10.31.0): its own toolbar button
  (`src/components/deploy/SnapshotButton.tsx`) next to sync and deploy.
  `useSnapshots` reads kind-5128 events by `#a` tag from the relays — there is
  no local storage, because every snapshot already is a public event. The site
  identifier is resolved **the same way a deploy does**: first the claimed
  subdomain from the project deploy record, then the `.nsite` d-tag. Both
  sources must survive, or the history finds nothing for npanel deploys.
- **Snapshot creation has lived there since 10.31.1** ("Take snapshot"), not in
  the deploy dialog. It calls the same `NsiteAdapter` with
  `snapshotOnly: true` so the recorded build is bit-identical to a deploy —
  including `ensureBlobsAvailable()`. The deploy dialog keeps only
  "Keep a version snapshot" (deploy **plus** snapshot), which is a different
  decision.
- **Prompt caching is opt-in and off by default** (10.32.0): upstream renders
  the system prompt once per session, Marlowe never did. Because the caching
  behaviour is untested in Marlowe, the old behaviour (re-render every step)
  stays the default; the switch in Project Details enables caching.
  `DotAI.readPromptCaching()` returns `false` when the key is absent, so
  existing projects are unchanged. **Both paths run through
  `SessionManager.resolveSystemPrompt()`**; whoever changes it changes both.
  Marlowe context (viewport, preview budget, economy mode, image model) must
  reach `makeSystemPrompt` on **both** paths.
  **The switch has been in the composer since 10.32.1** (next to economy and
  reasoning) and additionally in Project Details — both write the same
  `promptCaching` key in `.git/shakespeare/settings.json`. A per-turn switch
  belongs with the prompt field, not in the project menu; whoever moves it
  should keep both places in sync.
- **`DEFAULT_SNAPSHOT_GATEWAY = 'nsite.lol'`** and
  `DEFAULT_NSITE_PROVIDER.gateway = 'nsite.lol'`; `migrateDeployProvider()`
  carries an untouched `shakespeare.to` default over and leaves a deliberately
  chosen gateway address alone.
- **`edit_image` shares the render pipeline with `generate_image`**
  (10.28.0): `GenerateImageTool.render(args, prefix, source?)` is public;
  `execute()` and `EditImageTool` both call the same method. Whoever changes it
  changes it for generating **and** editing. The fal.ai retry on HTTP 400/422
  must never drop the source images, or an edit silently becomes a fresh
  generation.

## Deploy Job Pitfalls (10.36.0)

A fault worth remembering, because it survived a green build: **`deployJobs.ts`
existed for two releases without a single caller.** Exported code is not dead
code as far as TypeScript is concerned, so nothing complained — and the
changelog claimed a behaviour that did not exist.

Rules that follow from it:

- **Wire a store in the same change that adds it**, or do not add it. An unused
  export is invisible in review and in the build.
- **`DeployOptions.signal` must be read by every adapter.** It was declared
  early and ignored everywhere; only `NsiteAdapter` had an `AbortController`,
  and that was for upload timeouts, not cancellation. Use the shared
  `throwIfAborted()` and check it at *boundaries* — between batches, before
  publishing — never mid-request.
- **A snapshot is not cancellable on purpose.** The live site is already out by
  then; half a snapshot is worse than a complete one.
- **`isDeploying` must be derived from the job store**, not a local flag,
  otherwise a deploy started before the popover closed shows nothing when it is
  reopened.

## Queue Pitfalls (10.33.0)

The queue port is the only one that touches the **generation loop**. Three
things belong together and are easy to miss:

1. **`stepCount = 0` on flush also resets the loop-guard counters.**
   `buildsSinceChange` and `consoleReadsSinceChange` count across the whole run.
   Someone who types during a build cycle would otherwise get the new turn with
   the old counters and be force-stopped for "consecutive builds without a
   change" that happened in the *last* turn.
2. **Queue writes are chained per project** (`queueWrites` map). A plain
   `writeQueue()` on every change can, when typing quickly, write an older
   queue to disk after a newer one.
3. **On flush, write to the history first, then remove from the queue.**
   The other way round loses a message on a reload mid-flush (or sends it
   twice).

The economy step cap (`ECONOMY_MAX_STEPS`) also restarts with the new turn —
intended, a user turn earns a fresh budget.

## Git History: Status and Continuation

Upstream commit: `74c0b3f` ("Make the virtual git behave like real git"),
65 files, ~4300 lines. Deliberately split in two halves.

**Done (10.29.0, purely additive):**

- Foundation: `args.ts`, `revisions.ts`, `history.ts`, `pretty.ts`,
  `diffing.ts`, `refUtils.ts`
- Read commands: `rev-list`, `ls-tree`, `merge-base`, `cat-file`, `shortlog`,
  `grep`, `blame`, `describe`
- `ShellCommandResult.stdoutKind` + `toLatin1()` (optional, additive)
- Test harness: `src/test/HostFS.ts`, `src/test/gitShell.ts`

**Done (10.30.0, the risky half):**

- New leaf files: `worktree.ts` (status matrix, pathspecs, tree switch, index
  sync, reflog, racily-clean rehash), `threeWay.ts` (3-way merge with conflict
  markers), `sequencer.ts` (MERGE_MSG/CHERRY_PICK_HEAD/…), `pick.ts`,
  `cherry-pick.ts`, `clean.ts`
- Rebuilt commands: `checkout`, `restore`, `switch`, `reset`, `merge`, `stash`,
  `revert`, `status`, `commit`, `add`, `rm`, `mv`, `branch`, `tag`, `log`,
  `diff`, `show`, `remote`, `init`, `config`, `fetch`, `pull`, `push`, `clone`,
  `ls-files`, `rev-parse`
- `Git.commit`: co-author idempotent, `author`/`committer` pass-through,
  detached HEAD writes to `HEAD`

**Pitfalls that save time next time:**

- **`node-diff3` needs the subpath import** `node-diff3/src/diff3.mjs`. The
  package `exports` map points at an IIFE bundle that only puts its functions on
  `globalThis` — `import { diff3Merge } from 'node-diff3'` fails under esm.sh
  with "No matching export".
- Marlowe's shell has **no `printf`** (upstream tests use it). Write tests with
  `echo -e`; heredocs and redirections work.
- `diff` is pinned to `^8.0.4` (upstream's version). `diff@9` has a different
  `structuredPatch` signature.
- **Preserve the Marlowe-specific behaviour:** `Git.push` checks via
  `assertFastForward` and throws `GitDivergedError` when the remote has newer
  commits. Upstream does not. Do not lose it when porting `git.ts`.
- `git clean` and `git cherry-pick` had to be added to the registry
  (`commands/git.ts`) by hand; upstream registers 37 subcommands, and so do we.
- `GitCommitTool` uses `git.statusMatrix` directly, bypassing the shell
  command — rebuilding `status.ts` does not affect it.
