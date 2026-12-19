# Upstream-Sync: Shakespeare 9.22.0

Marlowe ist ein Fork von [Shakespeare](https://shakespeare.diy). Dieses Dokument
ist der **lebende Status** des schrittweisen Ports auf den Stand von
Shakespeare 9.22.0. Es ersetzt Chat-Historie: Wer hier nachliest, weiß, was
schon da ist, was fehlt und was bewusst nicht übernommen wird.

- **Referenz-Checkout**: `/projects/shakespeare-9-22-0` (Version 9.22.0, mit Git-Historie)
- **Marlowe-Zielversion**: siehe `package.json`
- **Letzte Aktualisierung**: 2026-12-19 (Marlowe 10.33.0)

## Die Regeln

1. **Ein Feature pro Release.** Eigener Versions-Bump, eigener Commit.
2. **Die Build-Pipeline ist tabu.** Kein `setInterval`, kein Heartbeat, keine
   Progress-Events außerhalb echter Phasengrenzen. Fortschritt wird lokal in
   `BuildProgressIndicator` gezählt. (Der Heartbeat in 10.24.0 hat große Builds
   zum Stillstand gebracht — nie wieder.)
3. **Upstream-Dateien nie 1:1 kopieren.** Erst lesen, dann in Marlowe-Fassung
   einbauen. Marlowe weicht an vielen Stellen ab.
4. **Marlowe-Eigenheiten bleiben erhalten** (siehe unten).
5. **Jede neue UI-Zeichenkette** muss in alle 12 Locales.
6. **Nach zwei erfolglosen Reparaturversuchen** stoppen und berichten, nicht raten.
7. Nach jedem Schritt: `CHANGELOG.md`, `public/CHANGELOG.md`, `public/llms.txt`
   und diese Datei aktualisieren.

## Marlowe-only — niemals durch Upstream ersetzen

- PayPerQ-Credits, Live-Balance und Session-Kosten (`useAICredits`, `ChatPane`)
- Economy Mode (Prompt **und** technische Durchsetzung in `SessionManager`)
- Reasoning History (`useSendReasoning`, `DotAI.readSendReasoning`)
- Build-Progress im Chat (`useBuildProgress`, `BuildProgressIndicator`)
- Preview-Reminder-Budget (`src/lib/viewport.ts`: 3 pro Prompt)
- Viewport-/Preview-Wahrnehmung im Systemprompt
- Selbsttest-Loop-Guard in `SessionManager.startGeneration()`
- nsite **und** npanel Deploy inkl. Manifests-Snapshots (NIP-5A kind 5128),
  Aggregat-Hash, `SnapshotToggle`
- BUD-10 Blossom-URI-Schema
- Changelog-Seite (`/changelog`)
- 12 UI-Sprachen (Upstream hat 6)
- fal.ai-Bildgenerierung mit `resolveImageModel()` als Single Source of Truth

## Status-Übersicht

Legende: ✅ portiert · 🔜 geplant · ⏸️ zurückgestellt · ❌ bewusst nicht

| Upstream | Feature | Status | Marlowe-Release |
|---|---|---|---|
| 9.19.0 | Chat-Drafts pro Projekt | ✅ | 10.22.0 |
| 9.22.0 | Strukturierte Reasoning-Blöcke (`reasoning_details`) | ✅ | 10.24.0 |
| 9.19/9.21 | Persistente Bild-Lektüre + Region-Crop | ✅ | 10.19.0 |
| 9.20.2 | Signer-Fehlermeldung (Manifest nicht signierbar) | ✅ | 10.26.0 |
| 9.19.0 | Copy-Button in Chat-Nachrichten | ✅ | 10.26.0 |
| 9.15.0 | Zap-Betrag vor Zahlung prüfen (`bolt11.ts`, `lnurlPay.ts`) | ✅ | 10.26.0 |
| 9.22.0 | Bilder redigieren (`edit_image`) | ✅ | 10.28.0 |
| 9.22.0 | Robuste Git-Historie (Restore/Undo/Merge) | ✅ | 10.29.0 / 10.30.0 |
| 9.21.2 | Prompt-Caching (statischer Systemprompt + Reminder) | ✅ (Opt-in) | 10.32.0 |
| 9.19.0 | Nachrichten-Queue | ✅ | 10.33.0 |
| 9.18.0 | Deploys im Hintergrund + Fortschritt + Abbrechen | 🔜 | |
| 9.18.0 | Preview-Signer (NIP-07 im iframe) | 🔜 | |
| 9.21.2 | Lockfile-Support (npm/pnpm/yarn/bun) | 🔜 | |
| 9.17.0 | Python (Pyodide) | 🔜 | |
| 9.17.0 | Typecheck (echter tsc im Worker) | 🔜 | |
| 9.17.0 | `reasoning effort`-Einstellung | 🔜 | |
| 9.21.0 | Diktat (lokale Spracherkennung) | ⏸️ | |
| 9.20/9.22 | Agent-Browser (Screenshots, App bedienen) | 🔜 | |
| 9.17.0 | echte Bash (`just-bash`) | 🔜 | |
| 9.20.1 | React Router v7 + Dependency-Hebung | ⏸️ | |
| 9.20.1 | curl: Binärdateien unversehrt | ⏸️ | |
| 9.9.2 | Named-site-only-Vereinfachung | ❌ | |
| — | `vite-plugin-pwa` | ❌ | |

## Korrekturen an früheren Annahmen

Zwei Punkte wurden zunächst als „triviale Fixes" eingeschätzt und bei der
Prüfung gegen die Upstream-Historie als deutlich größer erkannt:

- **9.20.1 „Open Redirect"** ist in Wahrheit der **React-Router-v7-Upgrade**
  (51 Dateien) plus `npm audit fix`, `@getalby/sdk` v8 und `nostr-tools` 2.25.
  Letzteres erzwingt `@noble/hashes` v2 mit anderen Importpfaden (Marlowe ist
  auf 1.3.1). → eigener Dependency-Schritt, nicht „mal eben".
- **9.20.1 „curl binär"** braucht `stdoutKind: 'bytes'` im
  `ShellCommandResult` **und** Unterstützung in Marlowe's eigenem
  Shell-Executor (Upstream nutzt dafür `just-bash`). → erst sinnvoll zusammen
  mit dem `just-bash`-Port.

## Hinweise für den nächsten Schritt

- `@scure/base` und `@noble/hashes` werden bei Marlowe **transitiv** über das
  Lockfile aufgelöst (der esm-Plugin löst transitive Pakete korrekt auf).
  Marlowe nutzt `@noble/hashes` **v1**-Pfade (`sha256`, `hmac`, `utils`);
  Upstream nutzt v2 (`sha2.js`, `hmac.js`, `utils.js`). Beim Portieren immer
  die Marlowe-Pfade verwenden.
- Vor jedem Port: `cd /projects/shakespeare-9-22-0 && git log --oneline` — der
  Checkout hat Historie, also lässt sich der exakte Commit finden statt zu raten.
- **Build-Fehler zuerst als Typfehler lesen.** In 10.26.0 sah ein fehlender
  React-Import (`React.PointerEvent` ohne React-Import) wie ein „Build hängt"
  aus, obwohl die Pipeline unberührt war. Erste Frage bei einem stummen oder
  fehlschlagenden Build: welche Datei wurde gerade angefasst? Nicht: hängt es?
  Neue Typreferenzen deshalb per `grep` prüfen, bevor gebaut wird.
- **Hook-Rückgabeformen prüfen, nicht annehmen.** `useGit()` liefert
  `{ git }`, die meisten anderen Hooks (`useFS`, `useNostr`, `useCurrentUser`,
  `useToast`) liefern ihren Wert direkt. In 10.31.2 wurde `const git =
  useGit()` geschrieben, was erst beim Klick als
  „git.getRemoteURL is not a function" auffiel — der Build sah nichts davon,
  weil der falsche Wert bis dahin nur weitergereicht wurde. Beim Schreiben
  eines neuen Hooks die Signatur nachsehen.

## Nicht-Upstream-Arbeit (Marlowe-eigen)

Änderungen, die nichts mit dem 9.22.0-Port zu tun haben, aber die
Deploy-Architektur betreffen und beim Portieren nicht verloren gehen dürfen:

- **`snapshotGateway` ≠ `gateway`** (10.27.0): Snapshots werden auf einem
  echten nsite-Gateway verlinkt, nie auf der Domain eines Name-Gateways.
  Bei npanel-Deploys ist `gateway` die Gateway-Domain (`shakespeare.wtf`), die
  keine `v{snapshotId}`-Subdomains beantwortet. `NpanelAdapter` setzt deshalb
  explizit `DEFAULT_SNAPSHOT_GATEWAY` (`nsite.lol`), sofern nichts anderes
  konfiguriert ist. Ein Test hält das fest.
- **`snapshotOnly`** (10.27.0): Snapshot ohne Redeploy über
  `NsiteAdapter.publishOnlySnapshot()` — kein neues Manifest.
  **Ein Snapshot benennt Blobs, er enthält sie nicht** (10.28.1): deshalb
  prüft `ensureBlobsAvailable()` zuerst alle konfigurierten Blossom-Server und
  lädt nur wirklich fehlende Blobs nach. Ohne diese Prüfung entstand ein
  Snapshot, der vollständig aussah und beim Aufruf „Bad Gateway: Unable to
  retrieve the requested file from storage servers" lieferte. Wer die
  Snapshot-Logik anfasst, muss diese Prüfung erhalten.
- **Snapshot-Historie** (10.31.0): eigener Toolbar-Button
  (`src/components/deploy/SnapshotButton.tsx`) neben Sync und Deploy.
  `useSnapshots` liest kind-5128-Events per `#a`-Tag von den Relays — es gibt
  keinen lokalen Speicher, weil jeder Snapshot bereits ein öffentliches Event
  ist. Die Site-Kennung wird **wie beim Deploy** ermittelt: zuerst die
  geclaimte Subdomain aus dem Projekt-Deploy-Record, dann das `.nsite`-d-Tag.
  Wer hier etwas ändert, muss beide Quellen erhalten, sonst findet die Historie
  bei npanel-Deploys nichts.
- **Snapshot-Erstellung liegt seit 10.31.1 ebenfalls dort** („Take snapshot"),
  nicht mehr im Deploy-Dialog. Der Aufruf nutzt denselben `NsiteAdapter` mit
  `snapshotOnly: true`, damit der erfasste Build bit-identisch zu einem Deploy
  ist — inklusive `ensureBlobsAvailable()`. Im Deploy-Dialog bleibt nur
  „Keep a version snapshot" (Deploy **plus** Snapshot), das ist eine andere
  Entscheidung als ein Snapshot allein.
- **Prompt-Caching ist Opt-in und standardmäßig AUS** (10.32.0): Upstream
  rendert den Systemprompt einmal pro Session, Marlowe tat das nie. Weil das
  Caching-Verhalten in Marlowe ungetestet ist, bleibt das alte Verhalten
  (Neu-Rendern bei jedem Schritt) der Standard; der Schalter in den
  Projektdetails aktiviert das Caching. `DotAI.readPromptCaching()` liefert
  `false`, wenn der Schlüssel fehlt — bestehende Projekte bleiben unverändert.
  **Beide Wege laufen durch `SessionManager.resolveSystemPrompt()`**; wer dort
  etwas ändert, ändert es für beide. Marlowe-Kontext (Viewport, Preview-Budget,
  Economy Mode, Bildmodell) muss auf **beiden** Wegen an `makeSystemPrompt`
  gehen.
  **Der Schalter steht seit 10.32.1 im Composer** (neben Economy und Reasoning)
  und zusätzlich in den Projektdetails — beide schreiben denselben Schlüssel
  `promptCaching` in `.git/shakespeare/settings.json`. Ein pro-Zug-Schalter
  gehört zum Promptfeld, nicht ins Projektmenü; wer ihn verschiebt, sollte
  beide Orte synchron halten.

## Fallstricke der Queue (10.33.0)

Der Queue-Port ist der einzige, der den **Generierungs-Loop** berührt. Drei
Dinge, die zusammengehören und leicht übersehen werden:

1. **`stepCount = 0` beim Flush setzt auch die Loop-Guard-Zähler zurück.**
   `buildsSinceChange` und `consoleReadsSinceChange` zählen über den ganzen
   Lauf. Wer während einer Build-Schleife eine Nachricht tippt, bekommt sonst
   den neuen Zug mit den alten Zählern und wird wegen „consecutive builds
   without a change" abgeschossen, die im *letzten* Zug passiert sind.
2. **Queue-Writes werden pro Projekt verkettet** (`queueWrites`-Map). Ein
   einfaches `writeQueue()` bei jeder Änderung kann bei schnellem Tippen eine
   ältere Queue nach einer neueren auf die Platte schreiben.
3. **Beim Flush erst in die History, dann aus der Queue entfernen.** Andersherum
   geht eine Nachricht bei einem Reload mitten im Flush verloren (oder wird
   doppelt gesendet).

Der Economy-Step-Cap (`ECONOMY_MAX_STEPS`) startet mit dem neuen Zug ebenfalls
neu — das ist beabsichtigt, ein Nutzerzug verdient ein neues Budget.

- **`DEFAULT_SNAPSHOT_GATEWAY = 'nsite.lol'`** und
  `DEFAULT_NSITE_PROVIDER.gateway = 'nsite.lol'`; `migrateDeployProvider()`
  zieht einen unveränderten `shakespeare.to`-Default mit und lässt eine
  bewusst gewählte Gateway-Adresse in Ruhe.
- **`edit_image` teilt sich die Render-Pipeline mit `generate_image`**
  (10.28.0): `GenerateImageTool.render(args, prefix, source?)` ist öffentlich;
  `execute()` und `EditImageTool` rufen beide dieselbe Methode auf. Wer hier
  später etwas ändert, ändert es für Generieren **und** Redigieren. Der
  fal.ai-Retry bei HTTP 400/422 darf die Quellbilder niemals verwerfen, sonst
  wird aus einem Edit klammheimlich eine Neugenerierung.

## Git-Historie: Stand und Fortsetzung

Upstream-Commit: `74c0b3f` („Make the virtual git behave like real git"),
65 Dateien, ~4300 Zeilen. Bewusst in zwei Hälften geteilt.

**Fertig (10.29.0, rein additiv):**

- Fundament: `args.ts`, `revisions.ts`, `history.ts`, `pretty.ts`,
  `diffing.ts`, `refUtils.ts`
- Lesebefehle: `rev-list`, `ls-tree`, `merge-base`, `cat-file`, `shortlog`,
  `grep`, `blame`, `describe`
- `ShellCommandResult.stdoutKind` + `toLatin1()` (optional, additiv)
- Testumgebung: `src/test/HostFS.ts`, `src/test/gitShell.ts`

**Fertig (10.30.0, die riskante Hälfte):**

- Neue Blattdateien: `worktree.ts` (Status-Matrix, Pathspecs, Tree-Switch,
  Index-Sync, Reflog, Racily-Clean-Rehash), `threeWay.ts` (3-Wege-Merge mit
  Konfliktmarkern), `sequencer.ts` (MERGE_MSG/CHERRY_PICK_HEAD/…),
  `pick.ts`, `cherry-pick.ts`, `clean.ts`
- Umgebaute Befehle: `checkout`, `restore`, `switch`, `reset`, `merge`,
  `stash`, `revert`, `status`, `commit`, `add`, `rm`, `mv`, `branch`, `tag`,
  `log`, `diff`, `show`, `remote`, `init`, `config`, `fetch`, `pull`, `push`,
  `clone`, `ls-files`, `rev-parse`
- `Git.commit`: Co-Author idempotent, `author`/`committer` durchreichbar,
  detached HEAD schreibt auf `HEAD`

**Fallstricke, die beim nächsten Mal Zeit sparen:**

- **`node-diff3` braucht den Subpfad-Import** `node-diff3/src/diff3.mjs`.
  Der `exports`-Map-Eintrag zeigt auf ein IIFE-Bundle, das seine Funktionen
  nur auf `globalThis` ablegt — `import { diff3Merge } from 'node-diff3'`
  scheitert unter esm.sh mit „No matching export".
- Marlowe's Shell kennt **kein `printf`** (Upstream-Tests nutzen es). Tests
  mit `echo -e` schreiben; Heredocs und Redirections funktionieren.
- `diff` ist auf `^8.0.4` festgelegt (Upstream-Version). `diff@9` hat eine
  andere `structuredPatch`-Signatur.
- **Marlowe-Eigenheit bewahren:** `Git.push` prüft per `assertFastForward`
  und wirft `GitDivergedError`, wenn der Remote neuere Commits hat. Upstream
  hat das nicht. Beim Portieren von `git.ts` nicht verlieren.
- `git clean` und `git cherry-pick` mussten von Hand in die Registry
  (`commands/git.ts`); Upstream registriert 37 Subcommands, wir auch.
- `GitCommitTool` nutzt `git.statusMatrix` direkt am Shell-Befehl vorbei —
  der Umbau von `status.ts` betrifft es nicht.


