# Changelog

## [10.37.0] - 2026-12-19

### Added
- **Previewed apps can use your Nostr account** (from Shakespeare 9.18.0/9.18.1): when you are logged in, a NIP-07 `window.nostr` provider is injected into the preview iframe. `getPublicKey()` answers instantly; `signEvent`, `nip04.*` and `nip44.*` are relayed to the parent over JSON-RPC and run against your signer — behind a permission prompt that says exactly what is being asked for.
- **Permissions are scoped and remembered per project and account.** Signing is remembered per event kind, and per `d` tag for kind 30078 app data, so a grant to write one app's record cannot be used to overwrite another's. Encryption and decryption are remembered per operation. **Decrypting data encrypted to your own key is kept separate** from decrypting messages with others — a project that reads its own settings never gets to read your DMs on that grant.
- **The prompt shows the content and the full event JSON** (collapsible), so "sign a kind 1 event" is never a blank cheque.
- **New**: `src/lib/previewPermissions.ts` (scoped decisions in `marlowe:preview-permissions`), `src/lib/previewNostrProvider.ts` (the injected NIP-07 script with a serial queue, so only one prompt is ever open), `src/hooks/usePreviewSignerRpc.ts` (the RPC handler) and `PreviewPermissionPrompt.tsx`.

### Changed
- **`PreviewPane` injects a set of scripts rather than one hardcoded path**, so the signer provider joins the existing preview script without either one owning the mechanism. The iframe is keyed by pubkey too, so logging in or switching accounts reloads it with the right provider.
- **The npanel deploy form is translated** in all twelve languages: the address field and all four availability states (checking, available, updating, held for you), the held-name explanation with its take-back button, and the title and description fields. That is the second of the seven remaining provider forms.

### Notes
- **The storage key is `marlowe:preview-permissions`**, not upstream's `shakespeare:` one, so the two never collide.
- **An open prompt is rejected when the project or account changes**, so a decision can never be answered on behalf of another project or account. A second request arriving while a prompt is open is rejected rather than replacing the prompt — otherwise the page could swap in a different request just before the click.

## [10.36.0] - 2026-12-19

### Added
- **Deploys can be cancelled** (from Shakespeare 9.18.0): the progress row now has a "Cancel" link. `cancelDeployJob()` aborts the signal, and every adapter checks it at boundaries where stopping is harmless — between upload batches, before building or signing the manifest, and immediately before publishing. A blob already uploaded stays uploaded; this stops the work, it does not roll anything back.

### Fixed
- **Background deploys were built in 10.34.0 but never wired up.** `deployJobs.ts` and `useDeployJob` existed and were exported, but nothing called them: `DeploySteps` kept running the deploy inside its own `try` block, so closing the popover still killed it. The changelog for 10.34.0 claimed deploys survived the popover; that was wrong. The dialog now runs through `runDeployJob()`, reads progress back from the store, and the deploy genuinely outlives the component.
- **`DeployOptions.signal` was declared but never read.** `NsiteAdapter` already used `AbortController` for upload timeouts, but not for the caller's signal, and none of the HTTP adapters looked at it at all. All six adapters now honour it via a shared `throwIfAborted()` helper.

### Changed
- **The nsite deploy form is translated**, in all twelve languages: the migration notice, site type toggle with both hints, title and description fields with their hints and placeholders, and the "(optional)" marker. That is one of the seven remaining provider forms; the other six follow in later releases.

### Notes
- **A snapshot is deliberately not cancellable.** By the time the snapshot is published the live site is already out, so a cancelled snapshot would leave the version history half-written — worse than finishing it.
- **`isDeploying` is now derived from the job store's status** rather than a local flag, so a deploy started in an earlier session of the dialog still shows its progress when reopened.

## [10.35.0] - 2026-12-19

### Fixed
- **The git-sync dialog (cloud button) was entirely hardcoded English.** Every step, button and error message was a plain string, so not one of them changed with the UI language. Now translated in all twelve languages:
  - **Provider selection**: the heading, the description, the "Select Provider" label, and the "Other" option.
  - **Success screen**: the confirmation and its explanation.
  - **Force Pull dialog**: the title, the warning paragraph (with `completely reset your local repository` kept bold), the three "what will be deleted" bullets, and both buttons.
  - **Force Push dialog**: same, including the "the entire commit history will be replaced" line that was previously only in English.
  - **Every error path**: the `GitDivergedError` message about changes from another device, merge-not-supported, fast-forward failure, push rejected (with its different wording for first-time setup versus a normal sync), and the HTTP errors — 401 (expired credentials or API token, with an inline link to Git settings), 403 (missing push or access permission), and 404 (repository not found).
- **The deploy dialog (rocket button) was mostly hardcoded English**: its heading, description, the Deploy button and the "Deploying…" state. They now use `deployDialogTitle`, `deployDialogDescription`, `deploy` and `deploying`, in all twelve languages.

### Notes
- **Two dialogs remain partly untranslated** and are the next step: the individual provider forms (Netlify, Vercel, Cloudflare, Deno, Railway, npanel, nsite) and the remaining steps of the git-sync flow (`ConfigureRepoStep`, `SyncStep`). Those are ~4000 lines across eleven files and are being done separately rather than in one risky change.
- **`Trans` is used where a translation contains markup**, so the emphasis and the inline "Git Settings" link survive translation instead of being concatenated in code.

## [10.34.2] - 2026-12-19

### Fixed
- **The "names waiting for you" card in Deploy settings was never translated at all.** `HeldSites` built its heading, sentence and button label with a template literal and hand-rolled `count === 1 ? … : …` branches, so every language showed English and no plural rule was ever applied. It now uses three keys (`heldSitesTitle`, `heldSitesDescription`, `heldSitesAction`) with i18next plural forms, in all twelve languages — including Polish's `_few`/`_many` and Chinese's `_other`-only form.

### Notes
- **On the question of missing plural keys in Chinese**: there are none that matter. Chinese has no plural distinction, so a single `_other` form is exactly right and is what every count key in `zh.json` has. The eight count-driven strings (`queuedAttachments`, `snapshotsCount`, `snapshotsFileCount`, `skippedSourceMaps`, `createGiftCards`, `downloadedGiftCards`, `successfullyCreatedGiftCards`, `toolsDiscovered`) are all covered.
- **The place worth checking by hand was not a plural gap but a missing translation**, described above — Deploy settings, with a `*.shakespeare.wtf` name waiting to be taken back. That card only appears when the gateway reports a held name, which is why it went unnoticed.

## [10.34.1] - 2026-12-19

### Fixed
- **Filled the missing translations** reported in 10.34.0. Key coverage against English is now complete for all twelve languages apart from plural forms a language does not use:

  | Language | Missing before | Missing now |
  |---|---|---|
  | Portuguese | 92 | 0 |
  | Chinese | 99 | 0 (no `_one` forms — Chinese has none) |
  | Hausa | 101 | 0 |
  | Yoruba | 104 | 0 |
  | Igbo | 104 | 0 |

- **What was missing**, all of it from the plugin, MCP, project-template, relay-sync, Sentry/Plausible and offline-cache settings screens: `plugins`/`pluginAdded`/`pluginSynced`/`pluginDeleted` and their failure messages, the whole `mcpServer*` group, the whole `projectTemplate*` group, `relayUrl`/`relayList*`/`relaysSynced`/`syncingRelays`, `additionalInstructions`, `corsProxyOrigins`, `sentryDsn`/`shareErrorReports`, the Plausible fields, `imageModel`/`falai*`, `offlineCache`/`clearCache`/`cacheSize`, `apiAuthenticationFailed`/`invalidApiKey`/`checkApiKeySettings`, and the `read`/`write`/`sync`/`syncing`/`deleting`/`cloning` action labels.

### Notes
- **The `toolsDiscovered` gap is not a gap**: English has a single string, while Chinese, Hausa, Yoruba and Igbo have `_one`/`_other` (or only `_other`). i18next resolves the plural form directly, so the base key is not needed. The remaining "missing" entries in the comparison are exactly these, plus the `_one` forms Chinese does not use.
- **Translations were written for these screens specifically** rather than machine-translated word for word, so the vocabulary matches what the rest of each locale already uses (e.g. Hausa `aiki` for project, `uwar garke` for server).

## [10.34.0] - 2026-12-19

### Added
- **Live progress for deploys and snapshots** (from Shakespeare 9.18.0): both now report where they have got to, with a stage label and a progress bar where a fraction is measurable. The stages are the real ones — hashing files, signing upload tokens (with a batch counter, which is the slow part with a remote signer), uploading files (with a file counter), building the manifest, signing it, and publishing to relays (with a per-relay counter). Snapshot creation reports the blob check, which is what takes the time there. `DeployOptions.onProgress` carries it; adapters that report nothing still work.
- **`src/lib/deploy/deployJobs.ts` + `useDeployJob`**: a module-level store so a deploy outlives the component that started it. A late progress event from an abandoned deploy cannot overwrite a finished one.
- **`public/llms-full.txt`**: the complete documentation in one file, alongside [`llms.txt`](https://llmstxt.org/llms.txt). Where `llms.txt` is a curated index, this holds everything — architecture, the virtual filesystem, the shell's real command set, deploy targets, source layout and conventions.

### Changed
- **The system prompt now requires `llms.txt` for every web project**, following the specification: a Markdown file at the site root with an H1 name, a blockquote summary, and H2 sections listing links. H1 and H2 are reserved by the format, so detail sections use H3 or deeper. An optional `llms-full.txt` holds the full documentation and has no format requirement.
- **Markdown documents are English** — the system prompt now states this explicitly for `README.md`, `CHANGELOG.md`, `AGENTS.md`, `NIP.md` and everything under `docs/`. The UI stays multilingual; the documentation does not.
- **English is stated as the fallback language** for every i18n setup, and as the one locale that must always contain every key.
- **`docs/UPSTREAM-SYNC.md` is now in English**, like every other Markdown document in the repository.
- **`public/llms.txt` gained a `Base URL` line, a pointer to `llms-full.txt`, and a short explanation of what the file is for** — the three things the specification asks for at the top of the file.

### Notes
- **i18n check result**: `fallbackLng: 'en'` is correctly set in `src/lib/i18n.ts`, so the fallback was never the problem. The gap is elsewhere: `pt`, `zh`, `ha`, `yo` and `ig` are missing 85–101 keys compared with English (for example `addRelay`, `imageModel`, `projectTemplatesDescription`, `skills`, `write`). They fall back to English at runtime, so nothing is broken — but those users see English in those places. Filling them is its own task; this release only reports it.

## [10.33.0] - 2026-12-19

### Added
- **Messages can be queued while the AI is working** (ported from Shakespeare 9.19.0): type while a turn is running and the message waits instead of being dropped, then goes out as soon as the turn ends. Queued messages appear above the composer with their text, an attachment count, a copy button and a remove button, so nothing is sent by accident.
- **The queue survives a reload**: it is written to `.git/ai/QUEUE.json` on every change and read back with the session. A message written mid-task is not lost to an accidental refresh or a crash.
- **New**: `QueuedMessages` component, `useQueuedMessages` hook, `QueuedMessage` type, `queueChanged` session event, and `DotAI.readQueue()` / `writeQueue()`.

### Changed
- **`sendMessage` queues instead of returning early**: when a session is already generating, the message is queued rather than silently ignored. A message left over from a stopped turn is flushed before the new one, preserving the order it was written in.
- **Queue writes are chained per project** so they land in order — typing quickly can otherwise leave an older queue on disk than the one in memory. The queue file is deleted when the queue empties, so a finished project carries no leftover state.
- **A flushed message clears the queue only after it is in the history**, so a reload in the middle of a flush cannot duplicate or lose it.

### Fixed
- **The self-test loop guard no longer leaks across turns**: a queued message starts a new turn with a fresh step budget, and the guard counters (`buildsSinceChange`, `consoleReadsSinceChange`) are reset with it. Without that, a user who typed during a build/verify cycle would inherit the previous turn's counts and have their new turn force-stopped for "consecutive builds without a change" that happened in the *last* turn. The economy-mode step cap restarts with the new turn for the same reason.

### Notes
- **This is the one port that touches the generation loop**, so it is worth exercising by hand: send a message while the AI is mid-task, check that it appears queued, then confirm it is sent when the turn ends. Also try removing one before it is sent, and reloading with something queued.

## [10.32.1] - 2026-12-19

### Fixed
- **The prompt-caching switch was only in Project Details**: the economy-mode and reasoning toggles live in the chat composer, so that is where anyone would look for the new one. It was reachable only through the project menu, which is the wrong place for a per-turn setting. A "Cache" toggle now sits beside them in the composer (amber `Database` icon, next to the leaf), following the same pattern — icon-only when off, labelled when on, with a tooltip explaining both states.
- **Both places stay in sync**: the composer and Project Details read and write the same `promptCaching` key in `.git/shakespeare/settings.json`, so flipping either updates the other.

## [10.32.0] - 2026-12-18

### Added
- **Prompt caching as an opt-in** (ported from Shakespeare 9.22.0): a new "Prompt caching" switch in Project Details keeps the system prompt byte-identical for a whole session, so the provider's prompt cache keeps matching instead of being invalidated on every step. The prompt is rendered once per session and stored next to the session history (`.git/ai/history/<session>.system.json`); it is only re-rendered when the model or the custom template changes — both of which miss the cache anyway. Anything that *did* change about the environment (date, deploy URL, repository URL) is reported as a `<system-reminder>` message at the end of the history instead.
- **New modules**: `src/lib/systemReminder.ts` (`makeSystemReminder`, `isSystemReminder`, `describeEnvironmentChanges`), `formatPromptDate()` / `readDeployedUrl()` / `PromptEnvironment` in `system.ts`, `SystemPromptSnapshot` + `readSystemPrompt()` / `writeSystemPrompt()` in `DotAI`, and `usePromptCaching()` for the setting.

### Changed
- **The previous behaviour is still available and is the default**: with caching off, the prompt is rebuilt on every step exactly as before. This is deliberate — the caching behaviour has never been exercised in Marlowe, so the user opts in rather than inheriting it. `readPromptCaching()` returns `false` when the setting is absent, so every existing project keeps working unchanged.
- **`SessionManager` grew a `resolveSystemPrompt()` helper** that both paths go through, so the caching decision lives in one place rather than being spread across the generation loop.

### Fixed
- **System reminders no longer appear as user messages in the chat**: `AIMessageItem` skips messages that are entirely a `<system-reminder>` envelope. They are written for the model, not by the user.

### Notes
- **Marlowe-only context is preserved on both paths**: viewport/preview state, the 3-per-prompt preview reminder budget, economy mode rules and the image model are all still passed to `makeSystemPrompt`. Only *when* the prompt is rendered changed, not what it contains.

## [10.31.5] - 2026-12-19

### Changed
- **The npm diagnostic now reads the top of the error, not the bottom**: the annotation from 10.31.4 arrived intact but contained only npm's usage block, because npm prints the cause first and `Usage:` last — and the step was taking the tail. It now emits the first 1800 characters and puts the npm/Node versions in the annotation title, which is what identifies the failure.

### Notes
- **Confirmed from the 10.31.4 run** (`e7d047b`): `npm ci` fails while *parsing its own arguments* — the captured text is `npm error Usage: npm error npm ci …`, i.e. npm rejected the command line itself rather than finding a problem with the lockfile or the registry. That is consistent with the one-second failure and with every later step being skipped.
- **Next run identifies the exact cause**: the head of npm's message names the offending argument.

## [10.31.4] - 2026-12-18

### Changed
- **All three workflows now print npm's own error message as an annotation**: `npm ci` fails within about a second in `Test`, `Pages` and `Android APK`, and every later step is skipped, but the job log needs admin rights to read. Each install step now captures stderr and re-emits the last part as `::error title=npm ci failed::…`, which is readable through the Actions check-run API.

### Notes
- **10.31.3's `--no-audit --no-fund` did not fix it.** The run for that commit still failed at `npm ci` in one second, so the audit round-trip was not the cause. That change is kept (it removes work with no observable result) but is not the fix.
- **The lockfile was checked exhaustively and is not the cause**: dependency names *and* version ranges match `package.json` exactly (95/95 production, 33/33 dev), all 1239 entries carry `resolved` + `integrity`, all 61 platform-specific entries are `optional`, there are no duplicate `node_modules` keys, and no `file:`/`link:`/`overrides` anywhere. The `@jsr` tarball also resolves fine.
- **Next step needs one CI run**: the annotation from this version carries npm's actual message, which is the only remaining way to identify the cause from outside the runner.

## [10.31.3] - 2026-12-18

### Fixed
- **The Android APK workflow could not be parsed**: the "Read package version" step used a plain `run:` scalar containing a sed expression with `: ` in it (`"version": "…"`), which is a YAML mapping indicator and broke the document before any step ran. It is now a `run: |` block that reads the version with `node -p "require('./package.json').version"` — no quoting games, and no second YAML-sensitive syntax in the same line.
- **`package-lock.json` carried a stale version**: it still said `10.20.1` while `package.json` had moved on many releases. `npm ci` does not check this, but every `npm install` rewrote the lock because of it. Both entries now match `package.json`.

### Changed
- **`npm ci` quietened in all three workflows** (`--no-audit --no-fund`): the audit pass runs an extra registry round-trip whose result nobody reads in CI, and it is the most likely place for a transient registry failure to turn into a red build.

### Notes
- **Triggers and release settings were left untouched**: no `on:` blocks, no permissions, no release steps changed. Nothing was pushed, tagged or published.
- **`Test` and `Pages` fail at the same place** — their first failing step is `npm ci` (confirmed from the Actions job API: `Clean install dependencies` / `Install dependencies` exit 1 within about a second, and every later step is skipped). The lockfile was checked exhaustively and is consistent: 95/95 `dependencies` and 33/33 `devDependencies` match `package.json` exactly, all 1239 package entries carry `resolved` and `integrity`, and all 61 platform-specific entries are correctly marked `optional`. The remaining plausible cause is the `@jsr:` alias (`@std/encoding` → `npm:@jsr/std__encoding`) being fetched from `npm.jsr.io`, which is exactly the kind of extra registry round-trip the `--no-audit --no-fund` change above reduces exposure to. **This one is a mitigation, not a confirmed fix** — it needs a CI run to verify.
- **The local build is unaffected**: `npm run build` starts with `npm i --silent`, which is why the in-browser build works even when `npm ci` does not.

## [10.31.2] - 2026-12-14

### Fixed
- **Taking a snapshot failed with `git.getRemoteURL is not a function`**: `useGit()` returns `{ git }`, not a `Git` instance, and the new snapshot panel destructured it wrongly. Every other hook in the panel (`useFS`, `useNostr`, `useCurrentUser`, `useToast`) returns its value directly, so the one wrapper hook was the odd one out — and the mistake only surfaced when the button was actually pressed, because the wrong value was never *used* until then.

## [10.31.1] - 2026-12-14

### Changed
- **Taking a snapshot moved into the snapshot button**: the deploy dialog no longer has a "Snapshot only" switch. Both halves of snapshots — saving the current build as a version, and reading back the versions already saved — now live together behind the camera button next to Deploy, where they belong. The new "Take snapshot" control says "Save version", shows the actual error if one occurs, and refreshes the history on success.
- **The snapshot is recorded by the same adapter a deploy uses**, with `snapshotOnly`. That keeps the recorded version byte-identical to what a deploy would publish — including `ensureBlobsAvailable`, which is what stops a snapshot whose files are not actually on any Blossom server.
- **"Keep a version snapshot" stays in the deploy dialog**: that switch is about a deploy *also* recording a version, which is a different choice from taking one on its own.

### Fixed
- **The switch no longer has a nested second switch** inside it, so the deploy form's snapshot control is back to a single, unambiguous toggle.

## [10.31.0] - 2026-12-14

### Added
- **A snapshot area of its own, next to Deploy**: a third toolbar button (camera icon, beside sync and deploy) opens the project's version history instead of burying snapshots inside the deploy dialog. Snapshots answer a different question from deploying — "what did this look like before?" rather than "put it live" — so they no longer share a control.
- **Snapshot history**: every snapshot ever published for the site, newest first, with when it was taken, how many files it captured, its site version hash, and a one-click link to open that exact version. `useSnapshots` reads them back from the relays as NIP-5A kind 5128 events filtered by the site's `a` tag — nothing extra is stored, because every snapshot already is a public event.
- **The history finds the right site**: it resolves the site the same way a deploy would, preferring the subdomain a gateway claimed (from the project's deploy record) and falling back to the `.nsite` d-tag, and it points links at the same gateway the deploy path uses.

### Changed
- **The snapshot list is honest about relay storage**: an empty result says "no snapshots yet" and a note explains that snapshots are read back from relays, so a very old one may no longer be stored anywhere. A relay failure is reported as a failed load with a refresh, never as "no snapshots".

All new strings are translated in the 12 UI languages, including Polish's `_few`/`_many` plural forms.

## [10.30.0] - 2026-12-14

### Added
- **Restore, undo and conflict recovery work like real git** (second half of Shakespeare 9.22.0's history overhaul): `git restore`, `git checkout <commit> -- <file>`, `git reset --soft/--mixed/--hard/--merge/--keep`, `git switch`, `git merge`, `git stash`, `git revert` and `git cherry-pick` were rebuilt on a shared worktree layer, so the agent can now actually put a file back the way it was, undo a change, and get out of a conflicted state instead of getting stuck.
- **`worktree.ts`**: one implementation of repository paths and pathspecs, `git status`'s staged/unstaged/untracked matrix, tree switching, index syncing and HEAD reflog entries. It also re-hashes files whose mtime says they could be "racily clean", which is why a same-second edit no longer looks unchanged.
- **`threeWay.ts`**: a real line-based three-way merge (`node-diff3`) with git's conflict markers, modify/delete and add/add conflicts, binary-file detection, and the "your local changes would be overwritten" pre-flight check.
- **`pick.ts` / `cherry-pick.ts` / `sequencer.ts`**: cherry-pick and revert with the `.git` state files (`MERGE_MSG`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `MERGE_HEAD`) that make `--continue` and `--abort` work across separate commands.
- **`git clean`**: removing untracked files, with the dry-run and ignored-file options.

### Changed
- **`Git.commit` behaves like git**: the co-author trailer is no longer added twice (amended and replayed commits), a caller may supply its own author and committer so replayed commits keep their original author, and a commit on a detached HEAD is written to `HEAD` rather than to a ref named after its object id.
- **The rebuilt commands share one code path for status, pathspecs and index writes**, so `git status`, `git checkout`, `git restore` and `git reset` can no longer disagree about what has changed.

### Notes
- **Marlowe's divergence protection is intact**: `Git.push` still fetches and refuses to overwrite unseen commits via `assertFastForward` / `GitDivergedError`. Upstream has no such check — it was deliberately kept.
- **`node-diff3` needed a subpath import** (`node-diff3/src/diff3.mjs`): its package `exports` map points at an IIFE bundle that only puts its functions on `globalThis`, so `import { diff3Merge }` from the bare specifier fails under esm.sh. Recorded in `docs/UPSTREAM-SYNC.md` so it is not rediscovered.
- **This is the half that touches existing commands**, so it is the one worth testing by hand: `git status`, `commit`, `checkout`, `branch` and the agent's normal build/deploy flow all run through rebuilt code now.

## [10.29.0] - 2026-12-14

### Added
- **Eight new read-only git commands** (ported from Shakespeare 9.22.0, first half of the history overhaul): `git rev-list`, `git ls-tree`, `git merge-base`, `git cat-file`, `git shortlog`, `git grep`, `git blame` and `git describe`. They share one revision parser, so `HEAD~2`, `main@{u}`, `abc123:src/app.tsx`, `:0:path` and `^{tree}` all resolve the way real git resolves them — which is what makes the existing commands' output trustworthy too.
- **The foundation the rest of the history work builds on**: `commands/git/revisions.ts` (revision/tree/index resolution, pathspec and glob matching), `history.ts` (range parsing, commit walking in git's date order, `--first-parent`, path filtering), `pretty.ts` (all pretty formats plus `%` placeholder expansion, git's date styles and ref decorations), `diffing.ts` (tree/index/worktree snapshots, patches, `--stat`/`--numstat` rendering, binary detection) and `refUtils.ts` (ancestry, ahead/behind, identity, ref-name validation, `%(atom)` formats).
- **`args.ts`**: a getopt-style parser shared by the git commands — bundled short options (`-qam msg`), attached values (`-mmsg`, `--message=msg`), `--no-<flag>` negation, `--` paths, and `-<number>` for `git log -3`.

### Changed
- **`ShellCommandResult` accepts binary stdout**: a new optional `stdoutKind: 'text' | 'bytes'` with a `toLatin1()` helper, so `git cat-file` can return a blob's exact bytes. Both fields are optional, so no existing command changed; Marlowe's own shell executor ignores `stdoutKind` and prints the packed text.
- **The git help text lists the new commands**, and `git cat-file`/`ls-tree`/`blame`/`describe`/`grep`/`shortlog`/`rev-list`/`merge-base` are wired into the `git` subcommand registry.

### Notes
- **This half is purely additive**: no existing git command was modified, so clone/push/commit behave exactly as before and Marlowe stays deployable. What is still missing is the second half — `restore`, `checkout <commit> -- <file>`, `reset --hard`, rebase/cherry-pick plumbing and merge-conflict recovery. Those touch existing commands and land separately.
- Four new test suites (`grep`, `blame`, `describe`, `shortlog`) run against a real temporary directory via a new `src/test/HostFS.ts` and `src/test/gitShell.ts`, both ported to Marlowe (the Upstream tests lean on `printf`, which Marlowe's shell does not have, so they use `echo -e`).

## [10.28.1] - 2026-12-14

### Fixed
- **Snapshot-only deploys produced snapshots that served nothing**: a snapshot names files by hash but does not carry them, and `publishOnlySnapshot()` published it without checking that the blobs were actually uploaded. For a build that had never been deployed — or one whose earlier upload only partly succeeded — the manifest read as complete while the gateway answered every request with "Bad Gateway: Unable to retrieve the requested file from storage servers". The adapter now checks all configured Blossom servers first and uploads only the blobs that are genuinely absent (batched auth tokens, no signer calls at all when everything is already there). If a blob still cannot be uploaded, the snapshot is refused with a per-file, per-server reason instead of publishing something broken.
- **Reported uploads in the snapshot-only result**: `metadata.filesUploaded` says how many blobs had to be uploaded, so "Snapshot only" no longer uploads silently behind the user's back.

A regression suite (`NsiteAdapter.snapshot.test.ts`) covers the four cases: uploads a missing blob, uploads nothing when all blobs are reachable, refuses to publish when a blob cannot be served, and checks every configured server before uploading again.

## [10.28.0] - 2026-12-14

### Added
- **Edit existing images** (ported from Shakespeare 9.22.0): a new `edit_image` tool redraws an image the project already has — recolouring a logo, adding or removing something, restyling an illustration — with the change built in and the original's style, line work and perspective preserved. It takes the image to edit first, then any number of references (up to 16), and an optional PNG mask whose transparent pixels mark the only region that may change. The result is saved to `tmp/edited-<timestamp>.<ext>` and shown to the model, so it can compare versions while iterating. This replaces the "draw on top of it with code" approach, which looks pasted on.

### Changed
- **`GenerateImageTool` grew a public `render(args, prefix, source?)`**: editing is generating from a source image, so it shares the provider dispatch, the fallback chain and the output rules instead of duplicating them. `execute()` is now a thin wrapper that names its result "Generated image", while an edit says "Edited image". The fallback note moved onto the render result, so an edit that needed the fallback says so too.
- **fal.ai gained source-image support**: editing models receive the image(s) as `image_url` / `image_urls` data-URI fields, with `mask_url` when a mask is given. The HTTP 400/422 retry now strips only the *optional* parameters and keeps the source images — dropping them would have silently turned an edit into a fresh generation from the prompt.
- **`edit_image` is wired exactly when `generate_image` is**, using the same configured model and fallback pair, and the system prompt now explains when to reach for it instead of drawing with code.

## [10.27.0] - 2026-12-14

### Added
- **Snapshot-only deploys**: a new "Snapshot only" switch (shown once "Keep a version snapshot" is on) records the current build as a NIP-5A kind 5128 snapshot **without** redeploying the site — no file uploads, no new manifest event, one signer round-trip. `NsiteAdapter.publishOnlySnapshot()` derives everything a snapshot needs (path tags, aggregate hash, server and relay hints, SPA fallback) from `dist/`, so the recorded version matches the manifest of the build it captures. The deploy result says "Version snapshot saved. The site itself was not redeployed." and still points at the live site.
- **`snapshotGateway`**: snapshots are now linked on a gateway chosen independently of the domain the site is served under. `NsiteDeployConfig.snapshotGateway` defaults to `gateway` (right for a plain nsite), while `NpanelDeployConfig` sets it explicitly.

### Changed
- **The default nsite gateway is now `nsite.lol`** instead of `shakespeare.to`, in the provider preset and in both provider dialogs. A new `DEFAULT_SNAPSHOT_GATEWAY` constant in `src/lib/utils/nsite.ts` is the single source of truth, and `migrateDeployProvider()` moves an *untouched* `shakespeare.to` default over to it while leaving a gateway the user chose alone.
- **`SnapshotToggle` grew a nested snapshot-only switch**, shared by the nsite and npanel deploy forms (with distinct element ids so both can be mounted without collision). Turning the snapshot off also clears snapshot-only, since it has no meaning on its own.

### Fixed
- **Snapshot URLs pointed at a dead host on gateway deploys**: a snapshot was linked on `v{snapshotId}.{gateway}`, and for npanel deploys `gateway` was the gateway's own domain (e.g. `shakespeare.wtf`). That host serves claimed hostnames and knows nothing about `v…` subdomains, so every snapshot link from a shakespeare.wtf deploy was broken. Snapshots are ordinary nsite events, so they are now linked on the configured nsite gateway (falling back to `nsite.lol`). A regression test asserts the snapshot gateway is never the npanel domain.
- **`deployResult` was typed too narrowly** in `DeploySteps` (`{ url: string }`) while the render code read `metadata`, so the snapshot, skipped-file, server-report and snapshot-error panels were reached through an unsound type. It is now a real `DeployResult`.

## [10.26.0] - 2026-12-14

### Added
- **Copy buttons in chat messages** (ported from Shakespeare 9.19.0): assistant replies and your own messages now have a small copy button, revealed on hover on desktop and on tap on touch screens (tapping reveals the row without stealing text selection). New `src/components/CopyButton.tsx` and `src/lib/messageText.ts` — the latter strips image parts and the `Added file: <path>` attachment notes, so copying a message copies what you actually wrote. Labels come from new `copy` / `copied` keys in all 12 UI languages.
- **Zap amounts are verified before payment** (ported from Shakespeare 9.15.0): new `src/lib/bolt11.ts` (a real BOLT11 decoder — bech32 checksum, amount from the HRP, tagged fields) and `src/lib/lnurlPay.ts` (LUD-06 resolution pinned to HTTPS). `useZaps` now asserts that the invoice the endpoint returns commits to exactly the amount you approved, **before** any wallet is asked to pay, and the success toast reports the amount actually paid. An amountless invoice is rejected outright, since it would let the recipient charge any sum.
- **`docs/UPSTREAM-SYNC.md`**: a living tracker for the Shakespeare 9.22.0 port — rules, Marlowe-only features that must be preserved, per-feature status, and corrections to earlier assumptions. This replaces chat history as the source of truth for the sync.

### Fixed
- **Explained why a site manifest couldn't be signed** (ported from Shakespeare 9.20.2): a remote signer that never answers used to surface as Nostrify's bare "The signal has been aborted". `NsiteAdapter` now distinguishes a timeout from a real error and, for large sites, says that remote signers still on the original NIP-44 cannot read requests over 64 KB and silently drop them — with what to do about it. Snapshot failures get the same explanation instead of a raw abort message.

### Changed
- **Upstream sync continues with the low-risk fixes first**: this release deliberately ports only self-contained features and touches **no** part of the build pipeline, per the rule added after 10.24.0's heartbeat regression.
- Two items previously slated for this release were deferred after checking the upstream Git history: the "open redirect" fix from 9.20.1 is really the React Router v7 upgrade (51 files, and `nostr-tools` 2.25 forces `@noble/hashes` v2), and the binary-safe `curl` needs `stdoutKind: 'bytes'` support in Marlowe's own shell executor, which only pays off together with the `just-bash` port. Both are recorded in `docs/UPSTREAM-SYNC.md`.

## [10.25.0] - 2026-12-01

### Added
- **Version snapshots on every Nostr deploy path**: the "Keep a version snapshot" switch (NIP-5A kind 5128) is now available in the **npanel** deploy form as well as the plain nsite form, via a shared `SnapshotToggle` component. Snapshots only exist where a site manifest is published, so providers without one (Netlify, Vercel, Cloudflare, Deno, Railway) correctly do not show the control.
- **Snapshot URLs in the deploy result**: the success panel shows the snapshot address (`https://v{snapshotIdB36}.{gateway}`) plus the aggregate site version, for any provider whose adapter returned one. A failed snapshot is reported there without marking the deploy itself as failed.
- **Snapshot preference is remembered**: the choice is stored in the project's deploy record and restored on the next deploy, so it does not have to be re-enabled every time.

### Fixed
- **Build appeared to hang on large projects** (regression introduced while adding build-progress heartbeats): a `setInterval` in the build pipeline dispatched a `buildProgress` window event every second. Every subscriber re-rendered — including `PreviewPane` — and that ticking competed with a large esbuild-wasm run, starving the main thread so a 9 MB bundle looked stuck. The global heartbeat is removed; progress is reported at real phase boundaries only, and the elapsed-time counter is now a local interval inside `BuildProgressIndicator` that re-renders just that row.
- **First build phase was invisible**: the `init` event is now emitted synchronously before the first `await`, so the chat shows "Preparing build…" during the slowest part (loading the esbuild-wasm binary) instead of showing nothing at all.

## [10.24.0] - 2026-11-29

### Added
- **Structured reasoning blocks survive tool calls** (ported from Shakespeare 9.22.0): new `src/lib/reasoningDetails.ts` (`ReasoningDetail`, `mergeReasoningDetails`). Providers such as OpenRouter return Anthropic thinking as signed blocks (`reasoning.text` with a signature, or `reasoning.encrypted`) instead of the plain-text `reasoning_content` alias. `SessionManager` now accumulates streamed `delta.reasoning_details` chunks, merging pieces that share an index, and stores them on the assistant message. They are echoed back on the next request — which is what lets a model continue its reasoning after a tool call — while the plain-text alias is still stripped to avoid re-billing the whole trace.

### Fixed
- **`isEmptyMessage` and reasoning-only responses**: a message carrying only `reasoning_details` (no text, no `reasoning_content`, no tool calls) was treated as empty and raised a spurious `EmptyMessageError`. Signed reasoning blocks now count as content.
- **Reasoning-strip is detail-aware**: `stripReasoningContent()` removes only the plain-text `reasoning_content` alias and deliberately keeps `reasoning_details`, so Marlowe's token-saving behaviour and Anthropic's signed-thinking requirement no longer conflict.

### Changed
- **Upstream sync progress**: second feature ported from Shakespeare 9.22.0, with Marlowe's Reasoning History toggle, Economy Mode and token-saving behaviour preserved.

## [10.23.1] - 2026-11-29

### Fixed
- **Console noise from the credit-balance poller**: when the balance endpoint is unreachable (offline, CORS, endpoint moved), `useAICredits` no longer writes an error on every 2-second tick. Each distinct failure is reported once as a warning, and `ChatPane` now stops polling after 3 consecutive failures instead of firing a doomed request for the whole generation. The failure streak resets on a successful read and at the start of each run, so a transient outage recovers automatically.
- **Stopping a generation is no longer logged as an error**: `SessionManager` inspected `console.error` before checking for user cancellation, so a normal stop produced an "AI generation error" entry. Aborts are now detected first — including the OpenAI client's plain `Error: Request was aborted.` form, not only `APIUserAbortError`/`AbortError` — and return silently.

## [10.23.0] - 2026-11-29

### Added
- **nsite manifest snapshots (NIP-5A kind 5128)**: nsite deploys can now optionally publish a manifest snapshot alongside the site manifest, so each version stays addressable by its own event id even after the next deploy overwrites the manifest. The snapshot copies the manifest's `path` tags and its aggregate `x` tag verbatim, references the captured site with an `a` tag, and copies `A`/`app` lineage tags unchanged. It is served at the canonical `https://v{snapshotIdB36}.{gateway}` address. Enable it with the new "Keep a version snapshot" switch in the nsite deploy form. Snapshot failures never fail a deploy — the live site is already published, and the error is shown next to the result.
- **NIP-5A aggregate site hash**: every nsite manifest now carries an `["x", "<sha256>", "aggregate"]` tag computed per the spec (collect `path` tags, emit `<hash> <path>\n` lines, sort lexicographically, SHA-256 the UTF-8 bytes, lowercase hex). It is order-independent and ignores non-`path` tags, so equivalent manifests hash identically — and it is computed after the SPA `/404.html` fallback is added, so the manifest and its snapshot always agree.
- **`src/lib/utils/nsite.ts` grows the spec primitives**: exported kind constants (`NSITE_ROOT_SITE_KIND`, `NSITE_NAMED_SITE_KIND`, `NSITE_SNAPSHOT_KIND`), `computeAggregateHash()`, `hexToBase36()`, `buildNsiteSnapshotUrl()` and `siteCoordinate()`, plus a test suite covering the documented aggregate-hash algorithm, tag-order independence and the 50-character base36 snapshot label.

### Fixed
- **Keep-alive console noise**: the silent-audio retry loop no longer logs an error on every click. A rejected `play()` during retry is expected (the gesture isn't necessarily a valid autoplay activation), so it now stays silent and waits for the next interaction. A `NotSupportedError` — the audio element has no usable source any more — stops the retry loop entirely and logs a single warning instead of repeating forever. This was the source of the repeated "Keep-alive retry failed" console errors.

## [10.22.0] - 2026-11-29

### Added
- **Chat drafts survive reloads** (ported from Shakespeare 9.22.0): unsent text in the chat composer is saved per project in localStorage (`src/lib/chatDrafts.ts`, keys under `marlowe:chat-draft:<projectId>`), so an accidental reload, a crash or switching to another project no longer loses what you were typing. Attachments are intentionally not persisted. The composer remounts per project (`key={projectId}`) and re-sizes itself to a restored draft, so switching projects loads that project's own draft instead of leaking text across projects.

### Changed
- **Upstream sync with Shakespeare 9.22.0 started**: this release begins an incremental port of upstream features. Each step is ported in isolation and verified with a build, and Marlowe-only functionality (PayPerQ credits, Economy Mode, Reasoning History, build progress in the chat, preview reminders, viewport awareness, nsite/npanel deploys, BUD-10 handling, the 12-language UI) is never replaced by upstream code.

## [10.21.1] - 2026-11-29

### Fixed
- **Changelog page is usable on phones again**: entries are no longer squeezed by long unbroken file paths, the version/date headers wrap instead of overflowing, and every category now shows its label permanently (the old icon-only bullets were explained by hover tooltips, which don't exist on touch screens). A shared `CollapsibleEntryBody` handles the "Read more" toggle for both the hero release and past release cards.
- **Changelog items render as real Markdown**: `**bold**` summaries, `` `code` `` and links were previously displayed as raw source text. Items now go through `react-markdown` (+ `remark-gfm`) with `break-all` inline code and horizontally scrollable code blocks, so paths stay readable without widening the page. Category labels, "Read more"/"Show less", empty states, load errors and the pre-release banner text come from new `changelog*` translation keys in all 12 UI languages (which also fixed leftover "Shakespeare" mentions in the pt/ha/ig/yo/zh changelog strings).
- **`parseChangelog` keeps structure and Markdown**: nested bullets (`  - …`) and indented continuation paragraphs are folded into their parent item as a proper sub-list instead of becoming separate entries with a literal leading "- ", version headings tolerate a `v` prefix, and the `prettify` pass no longer injects a non-breaking space that leaked into inline code. A new `changelogItemToPlainText()` strips the Markdown before the "What's new" toast shows an excerpt.
- **Build visibility note matches the real prompt budget**: after a successful build with no mounted preview, `build_project` now says the Preview tab may be mentioned at most `PREVIEW_REMINDER_BUDGET` (3) times per prompt instead of "at most once".
- **Changelog release links point at this repository**: version links use the project's own GitHub releases/commits instead of the upstream GitLab project.

### Changed
- **Changelog page layout**: narrower, better-scaled typography on small screens (`text-[15px]` → `text-base` on the hero entry), spacing that collapses gracefully, and `min-w-0` guards so nothing can force horizontal scrolling.

## [10.21.0] - 2026-11-29

### Added
- **Live build progress in the chat**: the current build phase (init → bundle → workers/assets → write → public) is now visible directly in the chat, not only in the preview toolbar. `buildProject()` already dispatches `buildProgress` window events for every build trigger, so a new `useBuildProgress(projectId)` hook (`src/hooks/useBuildProgress.ts`) and the `BuildProgressIndicator` component (`src/components/Shakespeare/BuildProgressIndicator.tsx`) surface it in two places: inline in the `build_project` tool call while the AI builds, and as a thin status row above the chat input. A short "Build complete" confirmation is shown for ~2.5 s and disappears on the next build-complete event. Phase labels reuse the existing `buildPhase*` translation keys, so the chat and the preview always show identical wording.
- **Per-prompt preview reminder budget (3 per prompt)**: on small screens the AI may now ask the user to switch to the Preview tab up to **3 times per user prompt** instead of once. `PREVIEW_REMINDER_BUDGET`, `resetPreviewReminderBudget()`, `getPreviewRemindersLeft()` and `consumePreviewReminder()` live in `src/lib/viewport.ts`; the budget is reset at the start of every generation run in `SessionManager.startGeneration()`. Each `read_console_messages` call without a mounted preview consumes one reminder and reports how many remain, and the final one explicitly tells the AI not to ask again.

### Changed
- **Small-screen wording**: the system prompt's preview guidance now states the 3-per-prompt allowance in both the "Small Screens and the Preview" section, the Environment Awareness appendix and the Economy Mode rules, so the limit is unambiguous even in credit-saving mode.

## [10.20.2] - 2026-11-19

### Added
- **Self-test loop guard in the system prompt**: a new "Do Not Get Stuck in Self-Testing Loops" section tells the AI to build once per change set instead of after every edit, never repeat the same verification, stop after two failed fix attempts and report instead of guessing further, read console output sparingly, and never invent test suites. The rules apply in every mode; Economy Mode additionally repeats them in short form.
- **Technical loop enforcement**: prompt rules alone don't stop every model, so `SessionManager` now also counts verification steps that happen without any file change in between. After two consecutive `build_project` calls a warning is appended to the tool result, after three consecutive `read_console_messages` calls a "nothing new can appear" warning is appended, and at four consecutive builds with no code change the generation is force-stopped with a short explanation. Any file-changing tool (`write`, `edit`, `shell`, `npm_add_package`, `npm_remove_package`) resets the counters.
- **Small-screen / preview awareness**: the system prompt now reports the live **Viewport** size and **Live Preview** state, plus a "Small Screens and the Preview" section. On phones and narrow windows the preview pane is a separate tab and is unmounted during chat, so the AI is told not to debug the console there, to rely on `build_project` output, to keep changes batched, and to ask the user at most once per turn to switch to the Preview tab.
- **`src/lib/viewport.ts`**: shared helpers for viewport detection (`SMALL_SCREEN_BREAKPOINT` = 1080 px, `getViewportInfo()`), preview-frame tracking (`registerPreviewFrame` / `unregisterPreviewFrame` / `isPreviewFrameMounted`) and `projectIdFromPath()`.

### Changed
- **`read_console_messages` is preview-aware**: `ReadConsoleMessagesTool` accepts `{ cwd }`, derives the project id and checks whether that project's preview iframe is actually mounted. When it isn't — the normal case on small screens while chatting — the tool result carries an explicit warning that the messages may be stale, including a one-time instruction to ask the user to open the Preview tab. `PreviewPane` registers/unregisters its frame whenever the preview tab is active and a build exists.
- **`build_project` reports preview visibility**: a successful build now appends a short note when no preview frame is mounted, telling the AI that the build output is the authoritative result and that the console should not be read until the user opens the Preview tab.
- **Single source of truth for the breakpoint**: `useIsMobile` now imports `SMALL_SCREEN_BREAKPOINT` from `src/lib/viewport.ts`, so the UI, the system prompt and the tools can never disagree about what counts as a small screen.
- **Documentation**: `AGENTS.md` documents the loop guard and the small-screen/preview rules; `public/llms.txt` describes both behaviours.

## [10.20.1] - 2026-11-03

### Fixed
- **Live PayPerQ balance and actual session costs**: the remaining balance now refreshes immediately and every 2 seconds during generation, then continues for a 15-second post-hoc settling window without stacking overlapping balance requests. Session and project costs are accumulated from actual positive balance deltas on every refresh instead of adding PayPerQ token/provider estimates a second time. Balance increases are treated as top-ups rather than negative costs, and provider, project and new-chat transitions reset the comparison baseline.

## [10.20.0] - 2026-11-03

### Added
- **BUD-10 required for every Blossom-using project**: the default system prompt and `AGENTS.md` now mandate the Blossom URI Schema for uploads, media/blob storage, NIP-94/`imeta`, server lists and Blossom URL handling. Generated projects must create and preserve content-addressed `blossom:` URIs with `sz`, `xs` and `as` discovery hints, resolve server hints and BUD-03 kind 10063 author server lists, use fallback locations, and verify blob hashes and sizes. HTTPS URLs and NIP-94 tags remain supported for compatibility, but a single server URL must no longer be the only durable blob reference.

## [10.19.1] - 2026-10-28

### Fixed
- **Self-build versions and fresh release notes**: browser builds of Marlowe now use the project's `package.json` version for both `import.meta.env.VERSION` and `version.json` instead of inheriting the running host's older version. Update checks can therefore discover self-built releases correctly. Changelog requests now revalidate, and the service worker serves `CHANGELOG.md` network-first with an offline cache fallback, so a previous release no longer remains displayed after a deployment.

## [10.19.0] - 2026-10-27

### Added
- **Persistent image reading and visual history** (selectively ported from Shakespeare 9.21.0/9.22.0): `read` now returns compact image metadata and a real image attachment instead of a giant Base64 string in tool text. Images therefore no longer turn into a truncated text output when the AI opens them again later. PNG/JPEG are resized as needed; WebP, GIF and other supported image formats are converted to PNG for vision APIs without modifying the original VFS file. The optional `region` parameter crops and enlarges image details for closer inspection, and image-bearing tool results are displayed in the chat.
- **Economy-aware image retention**: normal mode keeps all user-attached images in context, while Economy Mode retains the most recent user image message and replaces older images with a short re-read hint. In both modes the three most recent tool-result images are retained; older tool images become text reminders rather than unusable truncated Base64. Images are moved into API-valid user messages only at send time; the persisted chat history retains the structured attachments.

### Fixed
- **Browser build version metadata scope**: `buildProject()` now computes `version.json` in its own scope from the build context and supplied version options, fixing the `ReferenceError: versionInfo is not defined` failure without changing the stable `bundle()` return type.
- **Protected features preserved**: root nsite deployment (kind 15128), PayPerQ credits and session costs, Economy Mode, Reasoning History, offline PWA behavior and all other Marlowe-exclusive features remain intact. This change does not port Shakespeare's named-site-only simplification.

## [10.18.0] - 2026-10-27

### Added
- **Restored all v10.16.0–v10.17.4 features after repository loss**: reconstructed the production implementation and recovered the exact historical changelog entries from the still-deployed v10.17.4 app. Marlowe is again an installable offline-first PWA with a static service worker, fail-safe confirmed updates, detailed live build phases, stable background keep-alive with a visible active indicator, and the Android APK GitHub Actions workflow.
- **Offline PWA required for every new web project**: the default system prompt and `AGENTS.md` now explicitly require a web manifest, hand-written static `public/sw.js`, manual registration, manifest link, resilient runtime caching, safe updates and offline awareness — independent of Vite plugins.

### Changed
- **Build/update robustness**: build progress is emitted by the build pipeline itself and displayed for toolbar, file-save and AI-triggered builds. Browser builds bake real version metadata, emit matching `version.json`, and avoid unknown-version update loops. The update prompt activates a waiting worker or reloads through the network-first/cache fallback path.
- **Reproducible CI and documentation**: GitHub workflows use `npm ci`; the PWA no longer depends on `vite-plugin-pwa`/`workbox-window`; PayPerQ live balance/session costs, streamed write/edit previews and mobile-friendly input controls remain integrated. Updated `public/llms.txt` and both identical changelog copies for v10.18.0.

### Fixed
- **Restored keep-alive reliability**: stable callbacks survive per-token re-renders, autoplay rejection retries on the next gesture, explicit media pauses are respected, foregrounding resumes playback, and late `play()` resolutions cannot revive a stopped audio element.
- **Restored deterministic version metadata in browser builds**: the main bundle, web workers and Cloudflare worker bundling receive actual `VERSION`/`BUILD_DATE` values; stale `0.0.0` fallbacks no longer cause an endless update prompt.

## [10.17.4] - 2026-10-14

### Added
- **Visible keep-alive indicator**: while the background keep-alive audio is actually playing (AI streaming or build running), a small teal `AudioLines` indicator appears in the chat input toolbar with an explanatory tooltip — so you can tell at a glance that the tab is protected before backgrounding it, instead of hunting for the OS media notification. Translated into all 12 UI languages.

### Changed
- **Keep-alive hardening** (`useKeepAlive`): `isActive` is now reactive React state that is only true while audio is *actually playing* (previously a stale ref snapshot). When the page returns to the foreground (`visibilitychange`/`pageshow`), playback is resumed or restarted if the OS suspended it while backgrounded — unless the user explicitly paused via the media notification, which is respected until the next run starts.

## [10.17.3] - 2026-10-13

### Fixed
- **Keep-alive (silent `sine.mp3` loop) actually starts again during AI work**: the `useKeepAlive` effect depended on `startKeepAlive`, which callers invalidated on every render via a fresh `artwork` array literal. During AI streaming (a re-render per token) the effect's 100 ms start timer was cleared and re-set on every render, so it could starve indefinitely — the tab stayed unprotected and backgrounding it (especially on mobile) froze the tab and dropped the AI connection mid-run. The hook's callbacks are now referentially stable and read the latest options from a ref, so the timer fires reliably. Additionally: if `audio.play()` is rejected by an autoplay policy (no recent user gesture), playback now retries automatically on the next pointer/key interaction instead of giving up silently; media-session `pause`/`stop` handlers share the single teardown path; and a torn-down audio element can no longer be "revived" by a late `play()` resolution.

## [10.17.2] - 2026-10-13

### Fixed
- **Clicking the update prompt now actually updates**: when the prompt was triggered by the `version.json` check (the common case), `handleUpdate` only called `registration.update()` and then silently closed the prompt without reloading. But `registration.update()` byte-compares the service worker *script* — and the hand-written `sw.js` has no embedded precache manifest, so its bytes are identical across app versions and no new worker ever appears for normal updates. The prompt now falls back to `window.location.reload()`: navigations are network-first, so the fresh `index.html` and new content-hashed bundles are picked up (offline, the SW cache fallback keeps the old version running — fail-safe). Also fixes a race where `applySWUpdate()` could no-op when called with a worker that the `updatefound` listener hadn't stored yet; `applySWUpdate` now accepts an optional explicit `ServiceWorker`.

## [10.17.1] - 2026-10-12

### Fixed
- **Endless "update available" prompt on in-browser-built deployments**: since v10.16.1, `buildProject` emits a `version.json` with the real package version, but Marlowe's in-browser esbuild build defined `import.meta.env` as `{}` — so the running bundle reported its version as the `0.0.0` fallback and the periodic update check (every 10 min) concluded the server is always newer. The prompt could never be resolved: updating just loaded another version-less bundle. Two fixes: (1) the in-browser build now bakes the project's real `VERSION` and `BUILD_DATE` into `import.meta.env` (main bundle, web-worker sub-bundles, and Cloudflare worker bundling), mirroring the Vite CI build; (2) `checkForNewerVersion` never reports an update when the current version is the unknown `0.0.0` fallback (`UNKNOWN_VERSION`) — fail-safe for all already-deployed version-less builds, which keep detecting real updates via the service worker's byte-comparison path.

## [10.17.0] - 2026-10-12

### Added
- **Live build progress indicator**: the in-browser build pipeline (`src/lib/build/index.ts`) now reports its current phase via a new optional `onProgress` callback on `BuildProjectOptions` and a `buildProgress` window event — `init` (reading package.json/lockfile/tsconfig), `bundle` (main esbuild pass), `workers` and `assets` (with current/total counters), `write` (per-file counters), `public`, and `done` (fired from a `finally` block, so the indicator resets even when a build fails). The Build button in the preview toolbar and the empty-preview state now show a spinner plus the current phase label (e.g. "Writing files (12/45)…") instead of a bare spinner — for builds triggered from the toolbar, file saves, *and* AI `build_project` tool calls alike. A running build from any source also disables the button, preventing accidental concurrent builds. `useBuildProject` exposes the phase as reactive state (`progress`). All labels translated into the 12 UI languages; the previously hardcoded English "Build"/"Retry" button labels are now proper i18n keys (`build`, `retry`).

## [10.16.1] - 2026-10-07

### Fixed
- **PWA actually works in every deployment now**: v10.16.0 relied on `vite-plugin-pwa`, which only runs in the real Vite CI build. Marlowe's own in-browser esbuild build (used for nsite deploys) never runs Vite plugins and even stubbed `virtual:pwa-register/react` with a no-op — so the nsite deployment shipped **no service worker at all** ("no service worker active" in Settings, browser error page in airplane mode). PWA support is now pipeline-independent: a hand-written static `public/sw.js` (copied verbatim by both builds) registered from `src/main.tsx` via the new `src/lib/registerSW.ts`. `vite-plugin-pwa` and `workbox-window` were removed.
- **`version.json` now exists in browser-built deployments too**: `buildProject` always writes a fresh `version.json` (version from the project's `package.json` + current build date) into the output after copying `public/`. Previously the file only existed in CI builds, so the update check had nothing to compare against on nsite deploys.

### Changed
- **Service worker strategy (hand-written, `public/sw.js`)**: since the browser build emits content-hashed filenames unknown at authoring time, precaching happens at runtime — install caches the scope root, navigations are network-first with cached app-shell fallback (survives HTTP 502), hashed assets cache-first, other same-origin GETs stale-while-revalidate, and only `response.ok` responses are cached. After the first visit the client posts its already-loaded resources (`CACHE_RESOURCES` message) so the worker backfills its cache. Updates still activate only on user confirmation (`SKIP_WAITING` → `controllerchange` → reload); old caches (including legacy Workbox caches) are cleaned up on activate.
- **System prompt / AGENTS.md**: the PWA guidance now correctly recommends a hand-written static `public/sw.js` + manual registration for new projects (instead of `vite-plugin-pwa`), because Marlowe's build pipeline does not execute Vite plugins.
- `useOffline().clearCache()` now also removes `marlowe-*` cache names (the new runtime cache).

## [10.16.0] - 2026-10-07

### Added
- **Offline-first PWA, hardening against hoster outages**: the service worker now serves the precached `index.html` as navigation fallback, so Marlowe stays fully usable when the origin is unreachable (e.g. HTTP 502 from shakespeare.wtf) instead of being replaced by an error page. Registration switched to `registerType: 'prompt'` — a downloaded update is only activated after explicit user confirmation, never silently mid-session.
- **Fail-safe version check**: `scripts/generate-version.mjs` writes a build-time `public/version.json` (version, commit SHA/tag, build date; excluded from the precache). `src/lib/versionCheck.ts` compares the running bundle against the server's `version.json` (fetched with `cache: 'no-store'`); any failure — offline, 5xx, malformed payload — resolves to "stay on the installed version", so the installed app is never broken by a failed update check. `PWAUpdatePrompt` combines the version check with the SW `needRefresh` signal and shows the available version number.
- **Offline indicator with install hint**: the offline banner (now i18n'd in all 12 languages) explains that Marlowe keeps working offline and which features pause, and offers a one-tap PWA install button when the browser fires `beforeinstallprompt`. A short "back online" toast confirms reconnection.
- **System-prompt guidance for resilient apps**: the default system prompt (`src/lib/system.ts`) and `AGENTS.md` now contain an "Offline Resilience & PWA" section — new projects should ship as installable PWAs (manifest + precaching service worker + navigation fallback), existing projects should be offered the upgrade, and update checks must always fail safe.
- **Android APK via GitHub Actions**: new workflow `.github/workflows/android-apk.yml` (manual trigger + version tags) builds the web bundle, syncs Capacitor, and compiles a debug APK with Gradle (Temurin 21, Android SDK). The APK is uploaded as a workflow artifact and, on `v*` tags, attached to a GitHub Release. `android/app/build.gradle` now takes `versionCode`/`versionName` from CI env vars; the manifest deep-links `marlowe.shakespeare.wtf` and `capacitor.config.ts` uses Marlowe branding (`wtf.shakespeare.marlowe`, `#0a1a1a`).

### Fixed
- **GitHub Actions test workflow was broken**: it deleted `package-lock.json` and ran a floating `npm install`, making CI non-deterministic and frequently failing. Both `test.yml` and `deploy.yml` now use `npm ci` with the committed lockfile (plus npm caching), and the deploy workflow relies on the `build` script for `version.json`/`404.html` generation.

## [10.15.0] - 2026-09-30

### Added
- **Per-project "Reasoning history" toggle** (BrainCircuit icon in the chat input, next to Eco): controls whether assistant `reasoning_content` (thinking traces) is sent back to the provider with each request. Default is OFF — traces stay visible in the UI but are stripped at send time to save input tokens. Turning it ON can help provider/model combinations that keep better context or cache coherence when the reasoning is included (observed with Kimi K3 via PayPerQ). Persisted per project in `.git/shakespeare/settings.json`, applied on the very next generation step, translated into all 12 UI languages.

## [10.14.3] - 2026-09-30

### Fixed
- **Crash when opening a PayPerQ provider's settings** ("useNWC must be used within a NWCProvider"): `PPQCreditsContent` uses `useWallet`/`useNWC` for in-app Lightning payments, but the `NWCProvider` was never mounted anywhere in the app tree. It is now mounted globally in `App.tsx` (inside `SessionManagerProvider`), which also makes NWC wallet payments available app-wide instead of only working in project templates that mount the provider themselves.

## [10.14.2] - 2026-09-30

### Added
- **Cost reconciliation debug logs**: every AI request now logs its token usage to the console — prompt/completion tokens, cache-hit/miss and reasoning token counts when the provider reports them, provider-reported cost when present — plus the client-side cost estimate with the exact per-token prices used. This makes it possible to reconcile Marlowe's session cost display with the actual balance deduction at credit-billing providers (e.g. PayPerQ) and identify pricing gaps (cache discounts, reasoning surcharges, routing price differences).

## [10.14.1] - 2026-09-30

### Fixed
- **README.md was still the unmodified Shakespeare file**: rewritten for Marlowe — Marlowe title, both "Edit with" badges (Shakespeare + Marlowe clone links for this repo), Marlowe URLs and mirrors (marlowe.shakespeare.wtf and the nsite), and the current feature list (PayPerQ credits management, Economy Mode enforcement, live file-writing preview, syntax highlighting, 12 UI languages, Nostr Settings Sync, npanel/nsite deployment).

## [10.14.0] - 2026-09-30

### Added
- **PayPerQ credits management**: using PayPerQ as the AI provider now shows the remaining credit balance everywhere Shakespeare AI credits appear — a wallet badge next to the session cost in the chat input, refreshed automatically after every AI request (instantly and once more after 5 s, because PPQ bills post-hoc), plus the existing badges in Settings → AI and onboarding. The provider config dialog gains a PayPerQ top-up tab (`PPQCreditsContent`, `src/lib/ppq.ts`): create Lightning (5 % bonus), on-chain BTC, Litecoin, Liquid or Monero invoices via `POST /topup/create/{method}`, pay in-app with NWC/WebLN or QR/copy/checkout link, with live status polling (`/topup/status/{id}`, balance-watch fallback when no invoice id is returned) until the credit lands. `useProviderModels` now parses PPQ's `input_per_1M_tokens`/`output_per_1M_tokens` pricing so per-request costs are computed even when the stream carries no `usage.cost`, and Quilly treats HTTP 402 like "insufficient quota" with an Add-credits shortcut for PPQ.
- **Syntax highlighting in the code view** (and in chat code blocks): Prism-based highlighting for ~20 web languages (JS/TS/JSX/TSX, HTML/XML/SVG, CSS, JSON/JSON5, Markdown, YAML, TOML, Bash, Python, C/C++, Java, SQL, regex) via the new `src/lib/syntaxHighlight.ts`. The file editor renders a highlighted layer behind a transparent textarea with synced scrolling (disabled over 200 KB to keep typing snappy), and Tab now inserts two spaces instead of moving focus. Custom light/dark token palettes (`.code-highlight` / `.code-highlight-dark` in `index.css`) replace the stock prism theme import.
- **Economy Mode is now enforced technically, not just by prompt**: in economy mode, tool outputs older than the last 24 messages are elided to a short head plus placeholder (file contents are the biggest re-sent token hog in agent sessions), and the step budget per task is capped at 25 instead of 50. The system prompt tells the AI that elision happens so it re-reads files on demand instead of complaining about missing context.

### Fixed
- **Reasoning content was re-sent to providers on every turn**: `reasoning_content` (thinking traces) stayed in the outgoing message history and was re-billed as input tokens on every request — a major hidden cost driver on thinking models. It is now stripped at send time while remaining in the UI and session history for display.
- **"Start fresh" chat was resurrected on reload**: `startNewSession` without a carry-over note never persisted the cleared session, so `readLastSessionHistory` loaded the old history file again on reload until the first message of the new chat was sent. The empty new session is now written immediately.
- **Chat input bar overflowed on mobile**: the bottom control row (attach, context wheel, cost, credit balance, Eco, thinking, model selector, send) now wraps; the model selector gets its own full-width row on small screens, attachment chips wrap as direct flex items, and the thinking-level label hides below `sm`.

## [10.13.0] - 2026-09-20

### Added
- **Watch files being written live**: while the AI streams a `write`/`edit` tool call, its chat entry now shows the file's content growing in real time — an auto-scrolling, terminal-style code block with a blinking cursor and a live line counter (edits render as a red/green diff). Previously the raw JSON arguments only parsed once fully received, so a large write sat on a motionless "Writing file" spinner for seconds and looked frozen. A new lenient partial-JSON parser (`src/lib/partialJson.ts`) extracts fields from the still-incomplete argument stream, so the file path and content appear as early as they arrive.
- **Code view follows AI changes**: the file tree refreshes automatically (debounced, preserving open folders) when the AI writes or edits files, and a file open in the editor reloads from disk after an AI write — unless it has unsaved edits, which always win.

## [10.12.1] - 2026-09-14

### Fixed
- **NIP-34 repository lists on the import page came back empty** (own repos and follows): `useUserRepositories`/`useFollowedRepositories` used `pool.query()`, which cancels every relay one second after the *fastest* one answers (Nostrify's default `eoseTimeout`). A repo query is routed to the general read relays plus the git relays — the fast general relays answer first (usually with nothing), and the git relays that actually hold the kind 30617 announcements were cut off before they could reply, so the list silently rendered as "No repositories found". Both hooks now stream through `nostr.req()` via a new `src/lib/streamEvents.ts` helper that waits for all routed relays (8s cap, partial results on timeout), and the own-repos query additionally covers the user's NIP-65 write relays, where announcements live that never touched the default or git relays.

## [10.12.0] - 2026-09-14

### Changed
- **shakespeare.wtf deployment ported to the npanel gateway** (upstream Shakespeare commits `fc26a8b2`, `cb5561ba`, `d06b9235`, `dbb90df2`, `344a73c6`): the old Shakespeare Deploy host was replaced upstream — it now serves those domains out of nsite manifests, so deploys through the old zip-upload API were succeeding while changing nothing anyone could see. The `shakespeare` provider type is gone; `ShakespeareAdapter`/`ShakespeareDeployForm` are replaced by:
  - **`NpanelAdapter`** (`src/lib/deploy/NpanelAdapter.ts`): deploys the site as an ordinary nsite (kind 35128, via `NsiteAdapter`, under the user's own key — readable by any nsite client), then asks the gateway (NIP-98, `src/lib/deploy/npanelApi.ts`) to point the chosen `*.shakespeare.wtf` hostname at it, with check-before-claim semantics (free vs. mine vs. somebody else's).
  - **Live name availability** in the deploy form (`NpanelDeployForm`): checked as you type, anonymously first; a taken name is re-asked with a signature so your *own* names don't read as "taken", and a name held for you offers the take-back flow instead of a dead end.
  - **Site take-back flow** (`NpanelMigrationDialog`, `useNpanelClaims`, `npanelMigration.ts`): names published under the pre-gateway host are listed with a per-name plan (repoint only / republish archive / blocked), migrated in one pass; already-claimed names get title fixes from the site's own webmanifest metadata and relay-coverage repair (re-sending the exact signed events to the relays missing them, no re-signing). Settings → Deploy shows a count card when names are waiting; the deploy error for a held name carries the same offer.
  - **Settings migration, not loss**: `shakespeare`-type providers and per-project deploy records are migrated to `npanel` on load (`migrateDeployProvider`); `readDeploySettings` now distinguishes a missing file (new users get the Shakespeare gateway preconfigured — the default previously never reached anybody) from an unreadable one (returns nothing rather than silently replacing the user's config).
  - **Per-relay publish reporting** (`publishToRelays.ts`): nsite manifests are published relay-by-relay instead of "first acceptance wins", and the deploy result reports which relays accepted/rejected. Marlowe's NsiteAdapter enhancements (source-map skipping, size-scaled upload timeouts, per-Blossom-server upload report, signer retry) are preserved.
  - Also from upstream: ProviderConfigDialog's fields now scroll so the Save button stays reachable, and custom "nsite gateway" providers can be added with domain + gateway API + relay/Blossom lists.

## [10.11.0] - 2026-09-13

### Added
- **Download built site (dist) as ZIP**: a project's build output lands in its `dist/` folder — it can now be downloaded on its own without exporting the whole project, from two places:
  - a Download button next to the Build button in the preview toolbar (enabled once the project has been built), and
  - a "Download Build (dist)" button in the Project Details dialog (disabled until a build exists).

  The ZIP contains the *contents* of `dist/` at its root, ready to upload to any static host. New shared helper `src/lib/zipExport.ts` (`downloadFolderAsZip`) which the existing "Export Project" button now uses as well. Fully translated into all 12 UI languages.

## [10.10.2] - 2026-09-10

### Fixed
- **System prompt out of sync with actual image generation**: the system prompt received the raw `imageModel` setting while the chat tools resolved the fal.ai preset separately — so when only fal.ai was configured (and `imageModel` unset), new chats were told "Image Model Status: Not configured" even though the `generate_image` tool was available, and the AI never knew it was using fal.ai. Both now share a single resolver (`resolveImageModel()` in `src/lib/falai.ts`): the prompt shows the effective model — "Configured Image Model: fal/openai/gpt-image-2.5/flare/text-to-image (fallback: fal/fal-ai/bytedance/seedream/v4/text-to-image — used automatically if the main model fails)" — matching what the tools actually use. The prompt is re-rendered every turn, so existing chats pick up the correction on the next message.
- **Stale image model settings are self-healing**: `readAISettings` now drops `imageModel`/`imageModelFallback` values that point at a provider which is no longer configured (they could never work); clearing them lets the fal.ai preset or the configuration tools take over.

## [10.10.1] - 2026-09-10

### Fixed
- **fal.ai not recognized for image generation when it is the only configured provider**: if a fal.ai provider was configured but `imageModel` was never persisted (e.g. the provider was added via settings sync or before the preset logic existed), the `generate_image` tool was not offered and the AI fell back to `configure_image_generation` — whose model list contains no fal.ai models (fal.ai has no OpenAI-compatible `/models` endpoint) and whose description steered it to `gpt-image-1` over Shakespeare AI. Now: (1) the fal.ai preset main model is used as the effective image model whenever a fal.ai provider is configured and no image model is set, so `generate_image` is available immediately; (2) fal.ai model paths (presets + any custom paths from settings) are surfaced as synthetic entries in `view_available_models`, marked as image models; (3) `configure_image_generation`'s guidance mentions fal.ai paths and prefers them when a fal.ai provider is configured, and configuring a fal.ai model also presets the fallback path; (4) an unparseable/stale `imageModel` (e.g. pointing at a removed provider) now falls through to the configuration tools instead of leaving neither tool available.

### Changed
- **System prompt**: the Image Generation section now notes that fal.ai is supported (non-OpenAI-compatible), that its main/fallback model paths are used automatically when configured, and that multi-slash fal.ai model paths are valid image model IDs.

## [10.10.0] - 2026-09-10

### Added
- **fal.ai image generation support**: fal.ai is now available as an image generation provider preset (Settings → AI). Since fal.ai is not an OpenAI-compatible API, it is called through its own queue protocol — requests are submitted to `queue.fal.run`, polled until completion, and the result image is downloaded (with CORS-proxy support), using fal's `Authorization: Key <apiKey>` authentication.
- **Configurable main + fallback image model paths for fal.ai**: when a fal.ai provider is configured, the Image Generation section shows two editable model path inputs — a main model (preset: `openai/gpt-image-2.5/flare/text-to-image`) and a fallback model (preset: `fal-ai/bytedance/seedream/v4/text-to-image`). The paths are preset automatically when a fal.ai provider is added and can be changed to any fal.ai model path. If the main model fails, `generate_image` automatically retries with the fallback model and notes the switch in the tool result.
- **Fallback model for OpenAI-compatible image providers**: the new `imageModelFallback` AI setting works for any provider, not just fal.ai — image generation falls back to the configured fallback model on failure.

### Changed
- **`useProviderModels` skips fal.ai providers**: fal.ai has no OpenAI-compatible `/models` endpoint, so model discovery no longer attempts (and logs) a failing request for fal.ai providers.

## [10.9.0] - 2026-09-08

### Added
- **Default i18n rule for new projects**: the default system prompt now instructs the AI to always build multi-language support into new apps/websites from the start — English (default), German, French, Spanish, Italian, and Dutch — with complete native-quality translations, i18next-native pluralization, and a language picker, unless the user explicitly asks for a different language set or a single-language app.
- **Nostr data-fetching guardrails in the system prompt**: when an app uses Nostr, the AI is instructed to never use very short relay query timeouts (200 ms is far too short — use at least ~1.5 s, and 3–5 s for large queries) and to prefer a streaming approach for fetching events (render events incrementally as they arrive, e.g. via Nostrify's `nostr.req()`) instead of waiting for full batches.
- **Definitive shell command list in the system prompt**: the default system prompt now embeds the exact set of commands available in the virtual shell — sourced from the new single source of truth `AVAILABLE_SHELL_COMMAND_NAMES` (`src/lib/commands/names.ts`) — plus the shell built-ins, and explicitly forbids non-existent commands such as `npm`, `node` or `python` (package management and builds must go through the `npm_add_package` / `npm_remove_package` / `build_project` tools). Unknown commands already failed with exit code 127 and an "Available commands" message; now the AI knows the list before ever trying.
- **`ShellTool.getCommandNames()`**: new public method returning all registered shell command names, sorted alphabetically.

### Fixed
- **Stale system-prompt tests**: `src/lib/system.test.ts` still asserted Shakespeare-era template wording ("You are Shakespeare…", "## What Shakespeare Is", "## Edit with Shakespeare", "No Central Shakespeare Server"); updated to match the current Marlowe template.
- **AGENTS.md inaccuracies**: the Shell Commands section listed `tree` (which does not exist in the virtual shell) and omitted most real commands and all built-ins; the Translations section described editing translation resources inside `src/lib/i18n.ts` even though translations now live in per-language JSON files under `src/locales/` (imported via import attributes). Both sections rewritten to match reality, including the i18next-native pluralization rule.

## [10.8.0] - 2026-09-04

### Added
- **Per-server Blossom upload report on nsite deploys**: the deploy success panel now lists every configured Blossom server with a per-server outcome — confirmed blob count, and a warning icon with hover details for any rejected/failed uploads (path + reason). This makes it possible to see exactly which server gave an error, instead of relying solely on the thrown error message when a deploy fails.

### Fixed
- **Pipe characters visible in pluralized UI strings**: several translation strings used the `"singular | plural"` pipe format, which i18next does not parse — it rendered verbatim (e.g. the deploy dialog's source-map note showed both forms joined by "|"). Affected keys (`skippedSourceMaps`, `createGiftCards`, `successfullyCreatedGiftCards`, `downloadedGiftCards`) now use proper i18next plural suffixes (`_one`/`_other`, plus `_few`/`_many` for Polish and `_other` only for Chinese), in all 12 locales.
- **Source-map skip note wording**: the note no longer claims source maps are "too large for Blossom servers" (some servers, e.g. blossom.ditto.pub, accept up to 2 GB) — they're skipped because they're debug artifacts not needed on the deployed site. The original upload failure was most likely caused by the fixed 15 s upload timeout (fixed in 10.7.2 by size-scaled timeouts), not by server size limits.

## [10.7.2] - 2026-09-04

### Fixed
- **nsite deploys failing on large source maps**: Marlowe's build emits `*.js.map` / `*.css.map` files (the main bundle's map alone is ~15 MB), which exceed the upload limits of public Blossom servers and the adapter's fixed 15-second upload timeout, aborting the whole deploy with "Failed to upload file(s) to any Blossom server". nsite deploys now skip source maps (development artifacts that production sites don't need), and the deploy success panel notes how many were skipped.

### Changed
- **nsite upload timeout scales with file size**: PUT uploads to Blossom servers now get a size-proportional timeout (floor of ~100 KB/s, minimum 15 s) instead of a flat 15 s, so large legitimate assets (images, audio, video) aren't aborted mid-upload on slower connections. HEAD existence checks keep the short 15 s timeout.
- **Actionable nsite upload errors**: when a file still can't be uploaded to any Blossom server, the error now lists each file with its size and the per-server failure reason (HTTP status, timeout, network error) instead of just the file paths.

## [10.7.1] - 2026-09-04

### Changed
- **`read_cyberspace` tool description**: clarified that the known-documents list is non-exhaustive — any file in the Cyberspace spec repository can be fetched by path, including future DECKs (e.g. `decks/DECK-0003-*.md`), with `decks/README.md` as the live registry for discovering new filenames. (This was always how the tool behaved; the description now says so explicitly.)

## [10.7.0] - 2026-09-04

### Added
- **Cyberspace protocol spec tool**: a new `read_cyberspace` AI tool reads documents from the [Cyberspace protocol](https://github.com/arkin0x/cyberspace) repository — a 256-bit proof-of-work coordinate space over Nostr (kind 3333 spawn/hop/sidestep movement chains, kind 33330 location-encrypted "bags", deterministic GPS→dataspace mapping). The mandatory base spec is `CYBERSPACE_V2.md`; optional extensions (DECKs) live under `decks/`, including `DECK-0001-hyperspace.md` (Bitcoin block transit) and `DECK-0002-virtual-spawn.md`. Reference scripts (`sidestep-reference.py`, `hint-reference.py`, `decks/landfall-reference.py`), design records (`docs/`), and visualization test vectors are also readable, so the AI assistant can build Cyberspace clients, verifiers, and location-based apps.

## [10.6.0] - 2026-09-04

### Added
- **Six new European languages**: the interface is now fully translated into German 🇩🇪, Spanish 🇪🇸, French 🇫🇷, Italian 🇮🇹, Dutch 🇳🇱, and Polish 🇵🇱 — in addition to the existing English, Portuguese, Chinese, Hausa, Yoruba, and Igbo. Selectable in Settings → Preferences → Language.

### Changed
- **Improved language autodetection**: when the language preference is set to "System", Marlowe now evaluates the browser's full `navigator.languages` preference list and resolves regional variants (e.g. `de-AT` → German, `pt-BR` → Portuguese) against the supported languages, instead of only using `navigator.language`.

## [10.5.6] - 2026-08-24

### Fixed
- **PWA install banner/icon on Android still showed the Shakespeare logo** (follow-up to 10.5.5): Chrome's install-banner and WebAPK icon extractor cannot decode WebP, and both the `apple-touch-icon` and the first manifest icon were `.webp`, so Android fell back to a stale cached icon. The app now ships real PNG icons — `icon-1024.png` (purpose "any") and `icon-maskable-1024.png` (dark full-bleed background with the quill inside the safe zone) — listed first in the manifest, and `apple-touch-icon` now points to a PNG. WebP/SVG icons remain as modern fallbacks.
- **Capacitor Android app still had Shakespeare launcher assets**: app name is now "Marlowe" (`strings.xml`), the launcher background color changed from Shakespeare purple (`#2b0037`) to Marlowe dark (`#0a1a1a`), the adaptive-icon foreground vector now draws the Marlowe quill instead of the Shakespeare theater masks, and all mipmap launcher PNGs were replaced with the Marlowe icon (kept only in `xxxhdpi`; Android scales down automatically).

## [10.5.5] - 2026-08-24

### Fixed
- **PWA install icon on Android still showed the Shakespeare logo**: the web app manifest still referenced the old `shakespeare-*.png` icons (192/512 "any" + maskable variants), which are exactly the icons Android uses for the home-screen install. All manifest icons now point to Marlowe assets, and a new `marlowe-maskable.svg` (full-bleed dark background with the quill kept inside the maskable safe zone) serves as the adaptive/maskable icon. The unused Shakespeare icon PNGs were removed, the service worker precache now includes webp assets and the new maskable icon, and the dynamic favicon fallback was updated to the Marlowe icon.

## [10.5.4] - 2026-07-25

### Fixed
- **Screenshots silently dropped for certain models**: the image retry logic assumed any 400/404/500 error was caused by images, retried without them, and if that succeeded (for any reason), permanently marked the session as "images not supported" — stripping all images for the rest of the conversation. This was especially common when `reasoning_effort` was set, since some models reject that parameter with a 400. Now when the no-images retry also fails, the code additionally retries without `reasoning_effort` (with images restored) before concluding that images are truly unsupported.

## [10.5.3] - 2026-07-25

### Changed
- **Thinking level options changed to Auto / Low / Medium / High**: since `reasoning_effort` can't actually be turned off (the API only accepts low/medium/high), the "Off" option was replaced with proper API-valid levels. Auto = model default, Low = minimal thinking, Medium = balanced, High = maximum.

## [10.5.2] - 2026-07-25

### Fixed
- **400 error when setting thinking to "Off"**: the `reasoning_effort` API parameter only accepts `"low"`, `"medium"`, or `"high"` — `"off"` was being sent verbatim and rejected by the API. Now "Off" maps to `reasoning_effort: "low"` (minimum available) for standard providers, and `reasoning: { enabled: false }` for OpenRouter (which fully disables extended thinking on Anthropic models).

## [10.5.1] - 2026-07-25

### Fixed
- **Thinking level toggle missing on homepage**: the Brain 🧠 toggle was only added to the project chat input, not the homepage's main prompt field. Now visible on both the homepage and the project view.

## [10.5.0] - 2026-07-25

### Added
- **Per-model thinking level control**: a new Brain 🧠 toggle in the chat input bar (next to the Economy Mode leaf) lets you reduce or disable reasoning/thinking on models that support it (OpenAI o-series, Anthropic extended thinking via OpenRouter, DeepSeek R1, etc.). Options are **Auto** (default, model decides), **Low** (reduced reasoning — faster/cheaper), and **Off** (no reasoning — fastest/cheapest). The setting is stored per-model (`modelThinkingLevels` in AI settings) and applied to API calls via the `reasoning_effort` parameter.

## [10.4.1] - 2026-07-24

### Fixed
- **Critical: cloning/fetching from a Nostr/ngit repo could return stale state**. `Git.fetchRepoEvents()` picked the *first* matching kind 30617/30618 event returned by the relay pool via `.find()`, instead of the most recent one. Since these are addressable (replaceable) events, relays or cached copies can return multiple versions in arbitrary order — this meant cloning a project right after pushing newer commits from another device could silently pick up an old HEAD/state event and check out outdated (or "broken") code. Now both the repo announcement and state event are selected by highest `created_at` before use.

## [10.4.0] - 2026-07-24

### Fixed
- **Critical: git/ngit sync could silently overwrite newer work from another device**. Pushing (including Nostr/ngit pushes) never verified the remote hadn't moved ahead — a stale browser could clobber commits pushed from another device. `Git.push()` now fetches the latest remote ref first and refuses to push (throwing `GitDivergedError`) unless the local branch is a fast-forward descendant of the remote, unless `force` is explicitly requested. The sync UI surfaces this as a clear "changes from another device detected" alert with Pull / Force Push choices. Auto-sync also no longer pushes after a failed/conflicting pull.

## [10.3.0] - 2026-07-24

### Added
- **New Chat context carry-over prompt**: starting a new chat (via the project title menu "New Chat" item, the `/new` slash command, or the context-window warning banner's "New chat" button) now shows a confirmation dialog asking whether to carry over a condensed summary of the current conversation into the new session, or start completely fresh. Carrying over context injects a recap of the most recent user/assistant exchanges as the first message of the new chat.

### Fixed
- **Context usage bar not updating for known context windows**: when an AI provider returned a direct `cost` value in its usage response, `SessionManager.updateSessionCost` returned early without updating `lastInputTokens` or emitting `contextUsageUpdated`. This meant the context window progress bar (in `StatusBars` and the chat input) never updated for those providers/models even though the model's context window size was known. Input token tracking now always happens regardless of how cost is calculated.
- **Logo showing a black square background**: `public/marlowe.svg` (the app's quill logo, used for the homepage hero, chat empty state, onboarding dialog, and sidebar) had an opaque `#0a1a1a` background rectangle baked into the SVG. Removed the background rect so the logo now renders with a transparent background everywhere it's used.

## [10.2.0] - 2026-07-10

### Added
- **Nostr Settings Sync (NIP-78)**: Back up and restore all settings across devices via Nostr. Available in Settings → Storage under "Nostr Settings Sync".
  - Syncs AI providers & API keys, Git credentials, deploy provider configurations, and app settings (theme, relays, language, system prompt, etc.)
  - All data is **NIP-44 encrypted to your own Nostr key** before being published — relay operators and network observers cannot read your API keys or passwords
  - Upload pushes four NIP-78 kind 30078 addressable events (one per settings group, each identified by a `d` tag: `marlowe/settings/ai`, `marlowe/settings/git`, `marlowe/settings/deploy`, `marlowe/settings/app`)
  - Download fetches and decrypts those events and applies the settings locally
  - Requires a logged-in Nostr account with a NIP-44-capable signer

### Fixed
- **Changelog dates**: all `2026-06-30` entries corrected to `2026-07-10`

## [10.1.3] - 2026-07-10

### Added
- **ReadCordTool**: AI agents can now read Concord Protocol CORD specifications from GitHub (`concord-protocol/concord`). Concord is a protocol for E2E encrypted Discord-style communities and channels on Nostr. Supports CORDs 1–7: Private Streams, Communities, Channels, Roles, Invites, Rekeys & Refoundings, Audio/Video.

## [10.1.2] - 2026-07-10

### Changed
- **ReadMipTool**: completely rewritten to match the new Marmot repo structure. The numbered MIP files (`01.md`, `02.md`, …) no longer exist — the repo was reorganised into directory sections (`foundation/`, `protocol-core/`, `app-components/`, `transports/`, `features/`). The tool now accepts a relative path argument (e.g. `"foundation/identity.md"`, `"protocol-core/group-setup.md"`, `"layout.md"`) instead of a MIP number. Updated AGENTS.md documentation accordingly.

## [10.1.1] - 2026-07-10

### Fixed
- **ngit push broken**: `git push` to ngit-grasp servers (`git.shakespeare.diy`, `relay.ngit.dev`) now works again. These servers don't advertise the `report-status` git capability and return an empty body on a successful push. isomorphic-git unconditionally parses `"unpack ok"` from the response and threw `ParseError: Expected "unpack ok" or "unpack [error message]" but received ""`. The `GitHttp` client now detects an empty receive-pack response on a 200 and injects a synthetic `000eunpack ok\n0000` pkt-line reply, satisfying the parser while preserving real error responses unchanged.

## [10.1.0] - 2026-07-10

### Added
- **Economy Mode**: per-project credit-saving toggle that injects strict token-reduction instructions into the AI system prompt
  - 🌿 Leaf icon toggle in the chat input bar — one click to enable/disable for the current project
  - Toggle in Project Details dialog (via the project title menu) with a descriptive label
  - Default economy mode toggle on the homepage "create project" form — saved to localStorage so new projects inherit your preference
  - When enabled, the AI is instructed to: plan before acting, read only needed file sections, avoid speculative reads, batch all edits in one turn, skip unnecessary builds, commit once at the end, and keep replies concise
  - Setting is persisted per-project in `.git/shakespeare/settings.json`
  - Economy mode can be toggled at any time without starting a new session — takes effect on the next message

## [10.0.2] - 2026-07-10

### Changed
- AGENTS.md: replaced all remaining "Shakespeare" references with "Marlowe" — headings, tool descriptions, VFS/Git/i18n/gift-card sections, and component path descriptions

## [10.0.1] - 2026-07-10

### Changed
- AGENTS.md: added rule to bump `package.json` version after every code change (patch for fixes, minor for features, major only on explicit request)

## [10.0.0] - 2026-07-10

### Changed
- Bumped version to 10.0.0 — marks Marlowe's first major independent release as a Nostr-native fork of Shakespeare

## [9.14.0] - 2026-07-10

### Added
- **NostrReadCustomNipTool**: AI agents can now read kind 30817 custom NIPs published on Nostr by passing an `naddr1` bech32 or a `pubkey:d-tag` pair
- **ReadBipTool**: AI agents can read Bitcoin BIP (Bitcoin Improvement Proposal) specifications from GitHub (`bitcoin/bips`)
- **ReadBoltTool**: AI agents can read Lightning Network BOLT (Basis of Lightning Technology) specifications from GitHub (`lightning/bolts`)
- **ReadBudTool**: AI agents can read Blossom BUD (Blossom Upgrade Document) specifications from GitHub (`hzrd149/blossom/buds`)
- **ReadMipTool**: AI agents can read Marmot MIP (Marmot Implementation Proposal) specifications from GitHub (`marmot-protocol/marmot`)
- **ReadNutTool**: AI agents can read Cashu NUT (Notation, Usage, and Terminology) specifications from GitHub (`cashubtc/nuts`)
- **Marlowe fork**: Full rebrand from Shakespeare — teal/amber color scheme, Marlowe logo (teal quill), updated system prompt, new `marlowe-badge.svg` for "Edit with Marlowe" buttons
- `public/llms.txt` — LLM-friendly project documentation following the llms.txt spec
- Version number displayed in the homepage header, auto-updating from `package.json`
- Status bars in project view showing storage usage and AI context window fill
- Root site support for nsite deployment (NIP-5A kind 15128) alongside named sites (kind 35128)
- Additional Instructions field in AI Settings — user-controlled instructions appended to every system prompt, never overwritten by updates
- `wss://purplepag.es` added as default read relay for reliable Nostr profile resolution
- Persistent storage request on Android to reduce risk of IndexedDB eviction

### Changed
- System prompt rebranded: AI introduces itself as Marlowe, describes the platform as a Shakespeare fork, removed "best coding platform" claim, softened the "NEVER suggest other tools" directive
- Deploy popover and provider config dialogs now cap height with scroll so buttons are always visible on small screens
- Showcase author profiles now use `useAuthor` per card with `retry: 3` (matching Shakespeare) and `JSON.parse` instead of `NSchema.metadata()` for Zod v3 compatibility

### Fixed
- `updateField` TDZ crash in AppDialog when opening projects
- `toJSONSchema()` TypeError — replaced with `zod-to-json-schema` for Zod v3 compatibility
- NIP-07 signer extension "Receiving end does not exist" error on first deploy — now retries automatically
- Static OG meta tags added to `index.html` so social media scrapers see correct og:image
- VFS image display in code view (ENOENT) — now constructs absolute path correctly
- Browser tab title no longer flickers back to "Shakespeare" — removed per-page `useSeoMeta` overrides
- Showcase "Anonymous" author — fixed relay query and Zod parsing

## [9.14.0] - 2026-06-05

### Added
- Log in with a remote signer by scanning a QR code — connect your NIP-46 mobile signer to Shakespeare without copying and pasting bunker strings

### Changed
- Unified the login dialog into a single, streamlined experience across sign-in methods

### Fixed
- Custom fonts now load correctly in previews instead of triggering a runtime error
- Builds no longer fail when a project depends on types-only packages
- Resolved all known security vulnerabilities in dependencies

## [9.13.2] - 2026-04-29

### Changed
- Preview pane now uses the new iframe.diy sandboxing service for a faster, more reliable preview experience

## [9.13.1] - 2026-04-27

### Changed
- AI agents now run commands through a real POSIX-style shell with proper quoting, pipes, redirects, and glob expansion, making multi-step project edits more reliable
- Overhauled the built-in `git` commands used by AI agents, adding `ls-files`, `merge`, `mv`, `restore`, `rev-parse`, `revert`, `rm`, and `switch` alongside improvements across existing git operations
- Overhauled core shell commands (`cat`, `cp`, `find`, `grep`, `ls`, `sed`, `sort`, and more) for closer POSIX behavior and better ergonomics when AI agents work on your project

## [9.13.0] - 2026-04-26

### Added
- Build projects with Tailwind CSS v4, including `@import "tailwindcss"` entry files and third-party v4 plugins like `tw-animate-css`

## [9.12.0] - 2026-04-25

### Added
- Build support for module workers and static asset URLs — projects using `new Worker(new URL('./w.ts', import.meta.url), { type: 'module' })`, `SharedWorker`, and `new URL('./logo.svg', import.meta.url)` now build and run correctly in the preview
- Preview pane grants microphone, ambient-light-sensor, and other device permissions so richer apps can run inside the preview

## [9.11.4] - 2026-04-17

### Fixed
- Preview pane no longer gets stuck on stale builds during rapid edits

### Changed
- Reduce AI costs for Anthropic models via OpenRouter by caching tool definitions across turns

## [9.11.3] - 2026-04-12

### Fixed
- App publish dialog now appears on mobile devices
- Changelog available offline via ServiceWorker precache

## [9.11.2] - 2026-04-06

### Fixed
- Derive private preview subdomains with HMAC to prevent cross-project origin collisions on iframe.diy

## [9.11.1] - 2026-04-05

### Changed
- Switch preview pane to iframe.diy for improved reliability and compatibility
- New users start with OpenCode Zen pre-configured for a zero-setup first experience
- Default nsite gateway changed to shakespeare.to with vanity subdomain support
- Update default Blossom servers and relay lists across deployments and uploads

### Fixed
- Default settings no longer override existing users' recently used models
- Showcase card clone URLs now use proper Nostr URI encoding
- Service worker no longer blocks SvelteKit nsite routes

## [9.11.0] - 2026-04-03

### Added
- Upload a banner image for your app directly from the App dialog
- T-tag editor in the App dialog Advanced section for tagging your app by category
- Delete App button in the App dialog Advanced section when editing an existing app
- Ngit repo and nsite deployment address fields in the App dialog Advanced section
- Auto-fill app name, description, and images from your project's OG tags and web manifest on first publish

### Changed
- Redesigned App dialog with an overlapping banner and avatar card layout
- Reorganized App dialog Advanced section into General, Handlers, and Tags tabs
- Showcase cards now show banner and icon images, and require both to appear in the showcase
- Validation summary above the Save button replaces per-field "Required" labels
- Updated showcase curator to the Shakespeare Builders community list

### Fixed
- Upgrade Nostrify to fix bunker connection issues

## [9.10.4] - 2026-04-02

### Fixed
- Fix Android splash screen showing logo masked to white silhouette instead of full color

## [9.10.3] - 2026-04-02

### Fixed
- Fix Android app showing default Capacitor splash screen and icon colors

## [9.10.2] - 2026-04-02

### Fixed
- Fix Android app showing default Capacitor icon instead of Shakespeare logo in app drawer

## [9.10.1] - 2026-04-02

### Fixed
- Replace default Capacitor vector drawable icons with Shakespeare logo

## [9.10.0] - 2026-04-02

### Added
- Android app powered by Capacitor with deep links, splash screen, and signed release builds
- CI pipeline for building APKs, publishing to GitLab releases, and distributing via Zapstore
- Nsite deployment for decentralized hosting via Nostr

### Changed
- Make version number on mobile settings a clickable link to the changelog with build date

## [9.9.2] - 2026-04-02

### Changed
- Simplify nsite deployment to always use named sites, removing the root site option

### Fixed
- Fix crash in "What's new" toast when used outside the router context
- Truncate long changelog excerpts in update notifications so they fit neatly in the toast
- Left-align changelog page content for better readability

## [9.9.1] - 2026-04-02

### Added
- Changelog page and versioning system with "What's new" toast notifications on updates
- Release skill for managing versioned releases with changelog generation and git tagging
