# Agent Rules

- ALWAYS commit after you finish your turn. No exceptions. Don't ask for permission, just do it.
- After EVERY code change, you MUST bump the **patch** version in `package.json` (e.g. `10.0.0` → `10.0.1`). Use a **minor** bump (e.g. `10.0.0` → `10.1.0`) for new features, and a **major** bump (e.g. `10.0.0` → `11.0.0`) only when explicitly instructed by the user. The version number shown in the app header updates automatically from `package.json` — no manual UI changes needed.
- After EVERY code change, you MUST update `public/llms.txt` to reflect any new features, bug fixes, architectural changes, or updated links. Keep it accurate and current.
- After EVERY code change, you MUST update **both** `CHANGELOG.md` (root, for git/humans) and `public/CHANGELOG.md` (served at `/CHANGELOG.md` by the app — this is what the changelog page displays). Always keep them identical. Add an entry under the current version (found in `package.json`) describing what changed. Use the keep-a-changelog format: `### Added`, `### Changed`, `### Fixed`. If the version already has an entry, append to it. If not, create a new `## [x.y.z] - YYYY-MM-DD` section at the top.

# Marlowe - AI-Powered App Builder

Marlowe is a browser-based AI chat application that allows users to build custom web applications through natural language conversation. All operations including AI chat and Git operations are executed in client-side JavaScript, with API keys stored in browser storage. Simply describe what you want to build, and AI will help you create it.

### Virtual Filesystem Layout

Marlowe uses LightningFS to provide a browser-based virtual filesystem (VFS) that persists project files in IndexedDB. This is the VFS within the browser that Marlowe agents act upon. Each project is stored in its own isolated directory structure within the virtual filesystem.

#### Virtual Filesystem Architecture

```
/
├── projects/
│   └── {projectId}/               # Individual project directory
│       └── ...                    # Project files (package.json, src/, public/, etc.)
├── config/                        # Configuration files
│   ├── ai.json                    # AI provider settings and API keys
│   └── git.json                   # Git credentials and repository settings
└── tmp/                           # Temporary files and scratch space
    └── ...                        # Various temporary files and directories
```

#### Key Features

- **IndexedDB Backend**: All project files are stored in the browser's IndexedDB for persistence across sessions
- **Project Isolation**: Each project has its own directory namespace to prevent conflicts
- **File Operations**: Full POSIX-like filesystem operations (read, write, mkdir, rm, etc.)
- **Git Integration**: Projects can be initialized as Git repositories for template cloning

This architecture allows Marlowe to provide a full development environment entirely within the browser, with no server-side storage requirements.

#### AI Tools Available in Marlowe

Marlowe provides AI agents with specialized tools for project development (note: these are different from the tools available during Marlowe's own development). These tools are defined in `src/lib/tools/`:

- **ShellTool**: Execute shell commands in the virtual browser environment
- **TextEditorViewTool**: Read file contents and view directory structures
- **TextEditorWriteTool**: Create or overwrite files with new content
- **TextEditorStrReplaceTool**: Replace strings in files
- **BuildProjectTool**: Build and compile projects
- **NpmAddPackageTool**: Add npm packages to projects
- **NpmRemovePackageTool**: Remove npm packages from projects
- **GitCommitTool**: Commit changes to Git repositories
- **WebFetchTool**: Fetch and read web pages with support for markdown, text, and HTML formats
- **WebSearchTool**: Search the web using Exa AI for real-time web searches
- **NostrReadNipTool**: Read Nostr protocol NIP documents
- **NostrReadKindTool**: Read Nostr event kind documentation
- **NostrReadTagTool**: Read Nostr tag documentation
- **NostrReadProtocolTool**: Read Nostr protocol basics
- **NostrReadNipsIndexTool**: Read the full list of NIPs, kinds, and tags
- **NostrFetchEventTool**: Fetch Nostr events using NIP-19 identifiers
- **NostrGenerateKindTool**: Generate unused Nostr event kind numbers
- **NostrEncodeTool**: Encode hex values into NIP-19 bech32 entities (npub, note, nprofile, nevent, naddr)
- **NostrDecodeTool**: Decode NIP-19 bech32 entities into hex and structured data
- **NostrReadCustomNipTool**: Read a custom Nostr NIP published as a kind 30817 addressable event on Nostr relays (pass an naddr1 or pubkey:d-tag)
- **ReadBipTool**: Read a Bitcoin BIP (Bitcoin Improvement Proposal) specification from GitHub
- **ReadBoltTool**: Read a Lightning Network BOLT (Basis of Lightning Technology) specification from GitHub
- **ReadBudTool**: Read a Blossom BUD (Blossom Upgrade Document) specification from GitHub
- **ReadCordTool**: Read a Concord Protocol CORD (Concord Protocol Document) specification from GitHub (`concord-protocol/concord`). Concord is a protocol for E2E encrypted Discord-style communities and channels on Nostr. CORDs: 1 (Private Streams), 2 (Communities), 3 (Channels), 4 (Roles), 5 (Invites), 6 (Rekeys & Refoundings), 7 (Audio/Video)
- **ReadMipTool**: Read a Marmot protocol specification document from GitHub (`marmot-protocol/marmot`). The repo no longer uses numbered MIP files — pass a relative path such as `"foundation/identity.md"`, `"protocol-core/group-setup.md"`, or `"layout.md"`. Read `layout.md` first for the full document list.
- **ReadNutTool**: Read a Cashu NUT (Notation, Usage, and Terminology) specification from GitHub
- **BlossomUploadTool**: Upload files from the project to Blossom media hosting, returns a public URL
- **ReadConsoleMessagesTool**: Read console messages from project preview with filtering capabilities (preview-aware: warns when no preview iframe is mounted, e.g. on small screens)

#### Shell Commands

Marlowe provides a set of shell commands that are JavaScript reimplementations of common Unix commands. These commands operate on the virtual filesystem (VFS) and are accessible through the ShellTool. The shell commands are implemented in `src/lib/commands/` and provide familiar Unix-like functionality for file and directory operations.

**The virtual shell is not a real system shell.** Only the commands listed below exist — anything else (e.g. `npm`, `node`, `npx`, `python`, `pip`, `apt`, `awk`) fails immediately with exit code 127 and an error message that lists the available commands. AI agents must never attempt non-existent commands: package management goes through the `npm_add_package` / `npm_remove_package` tools, and building/type-checking through the `build_project` tool. The canonical command list lives in `src/lib/commands/names.ts` (`AVAILABLE_SHELL_COMMAND_NAMES`) and is injected into the default system prompt (`src/lib/system.ts`), so agents know the available commands up front. `ShellTool.getCommandNames()` returns the live registry names; keep `names.ts` in sync when adding or removing commands.

**Available Commands:**
- **File Operations**: `cat`, `cp`, `mv`, `rm`, `touch`, `find`, `grep`, `head`, `tail`, `wc`, `diff`, `sed`, `cut`, `tr`, `sort`, `uniq`, `hexdump`
- **Directory Operations**: `cd`, `ls`, `mkdir`, `pwd`
- **System Commands**: `echo`, `which`, `whoami`, `date`, `env`, `clear`, `curl`, `unzip`
- **Git Commands**: `git add`, `git commit`, `git push`, `git pull`, `git status`, `git log`, `git diff`, `git branch`, `git checkout`, `git switch`, `git merge`, `git revert`, `git rm`, `git mv`, `git restore`, `git rev-parse`, `git ls-files`, `git tag`, `git stash`, `git fetch`, `git clone`, `git init`, `git reset`, `git show`, `git remote`, `git config`
- **Shell built-ins** (handled by the executor, not in the registry): `true`, `false`, `:`, `export`, `unset`, `exit`, `test` / `[`

#### Security

AI filesystem access through tools (including shell commands via ShellTool) has path restrictions to ensure safe operation:

- **Read operations**: Can access any file in the VFS, including absolute paths
- **Write operations**: Restricted to current project directory and `/tmp/` directory (including subdirectories)
- **Copy operations**: Can copy from any absolute path to relative paths or `/tmp/`, but cannot copy from relative to absolute paths outside allowed areas

#### Web Workers and Asset URLs

Marlowe's esbuild-wasm build pipeline supports the Vite/webpack-compatible patterns for loading Web Workers and static assets:

```ts
// Module Worker (required: { type: 'module' })
const worker = new Worker(
  new URL('./worker.ts', import.meta.url),
  { type: 'module' },
);

// SharedWorker, same pattern
const shared = new SharedWorker(
  new URL('./shared.ts', import.meta.url),
  { type: 'module' },
);

// Static asset URL (images, wasm, fonts, audio, etc.)
const logoUrl = new URL('./logo.svg', import.meta.url);
```

**Supported:**
- `new Worker(new URL('<spec>', import.meta.url), { type: 'module' })`
- `new SharedWorker(new URL('<spec>', import.meta.url), { type: 'module' })`
- `new URL('<spec>', import.meta.url)` where `<spec>` resolves to a non-source file (images, wasm, audio, fonts, etc.)
- Relative (`./`, `../`), absolute (`/`), and alias (`@/`) specifiers
- String literals with any quote style, including backticks without interpolation

**Not supported (will emit a build error):**
- Classic (non-module) workers — `{ type: 'module' }` is required
- Dynamic specifiers — the first argument to `new URL()` must be a string literal
- `new URL(..., import.meta.url)` pointing at source files (`.ts/.tsx/.js/.jsx/.mjs/.cjs/.css`); use a regular import or the Worker pattern instead (emits a console warning, then leaves the expression untouched)

Workers are bundled as separate ESM chunks and can import from npm packages normally — the same ESM-CDN rewrites applied to the main bundle apply to workers. When any workers are emitted, the build also extends the output CSP's `worker-src` and `child-src` directives to permit loading the ESM CDN from within workers.

### Git Integration with isomorphic-git

Marlowe provides full Git functionality in the browser using `isomorphic-git` and `@isomorphic-git/lightning-fs`, with all data persisted in IndexedDB.

#### Key Components

- **LightningFSAdapter**: Adapts LightningFS to the unified JSRuntimeFS interface
- **GitCommitTool**: AI tool for automated commits with staging and validation
- **useGitStatus Hook**: Real-time Git status monitoring (updates every 5 seconds)
- **useGitFetch Hook**: Automatic remote fetch
- **ProjectsManager**: Handles project creation, Git initialization, and template cloning

#### Core Features

**Project Creation:**
1. Clone template from GitLab repository (shallow clone, depth: 1)
2. Remove original Git history
3. Initialize fresh repository with `main` branch
4. Stage all files and create initial commit

**Version Control:**
- Automatic staging of all changed files before commits
- Real-time status tracking (modified, added, deleted, untracked, staged files)
- Full commit history with author info and SHA hashes
- Branch management and remote repository support

**AI Integration:**
- GitCommitTool allows AI assistants to commit changes automatically
- Validates repository status and handles edge cases
- Generates descriptive commit messages with file change statistics

**Browser Compatibility:**
- CORS proxy for GitHub/GitLab repositories (`https://cors.isomorphic-git.org`)
- IndexedDB persistence across browser sessions
- Gitignore support using the `ignore` library

Git operations happen transparently in the background, providing professional version control without requiring Git knowledge from users.

### Nostr Settings Sync (NIP-78)

Marlowe supports backing up and restoring all settings across devices via Nostr, using NIP-78 kind 30078 addressable events. The feature is accessible at **Settings → Storage → Nostr Settings Sync**.

#### What is synced

- **AI settings** (`marlowe/settings/ai`) — providers, API keys, model preferences, MCP servers
- **Git settings** (`marlowe/settings/git`) — credentials, author name & email
- **Deploy settings** (`marlowe/settings/deploy`) — provider configurations and API keys
- **App settings** (`marlowe/settings/app`) — theme, relays, language, system prompt, additional instructions, etc.

#### Encryption

All data is **NIP-44 encrypted to the user's own pubkey** (self-encryption) before being published to relays. This means:
- Relay operators cannot read the content
- Network observers cannot read the content
- Only the holder of the corresponding private key can decrypt and read the settings

Encryption/decryption uses `user.signer.nip44.encrypt(pubkey, data)` and requires a NIP-44-capable signer. The feature is disabled if the current signer does not support NIP-44.

#### Implementation

- `src/hooks/useNostrSettingsSync.ts` — core hook: `upload()` / `download()` / `status`
- `src/components/NostrSettingsSync.tsx` — UI card with upload/download buttons and status
- `src/pages/StorageSettings.tsx` — mounts `<NostrSettingsSync />` between Persist Data and Export Files

### Gift Card Redemption

Marlowe supports automatic gift card redemption via URL parameters. Users can click shareable gift card links to instantly redeem AI credits.

**URL Format:**
```
/giftcard#baseURL=<providerBaseURL>&code=<giftcardCode>
```

**Flow:**
1. User clicks gift card link (e.g., from email or social media)
2. Marlowe displays a dialog showing the credit amount
3. URL is rewritten to `/` for privacy (removes gift card code from history)
4. If user is not logged in or provider is not configured, a multi-step wizard guides them through setup
5. User can switch between Nostr accounts before redeeming
6. Credits are added to the user's account via NIP-98 authenticated API call

**Components:**
- `GiftCardRedeemDialog`: Main dialog handling the entire redemption flow
- Integrates with existing login/signup dialogs and provider configuration
- Automatically matches provider baseURL against configured providers and presets

See `GIFTCARD_REDEMPTION.md` for detailed documentation.

### fal.ai Image Generation

Marlowe supports fal.ai as an image generation provider (Settings → AI → Advanced). fal.ai is **not** an OpenAI-compatible API, so it bypasses the OpenAI client and uses its own protocol.

- **Provider**: preset id `fal`, baseURL `https://fal.run`, authenticated with an `Authorization: Key <apiKey>` header
- **Model paths**: fal.ai model paths contain slashes (e.g. `fal-ai/bytedance/seedream/v4/text-to-image`) and cannot be discovered via an OpenAI-style `/models` endpoint, so they are entered manually. When a fal.ai provider is configured, the Image Generation section shows two editable inputs: a **main model path** (preset: `openai/gpt-image-2.5/flare/text-to-image`) and a **fallback model path** (preset: `fal-ai/bytedance/seedream/v4/text-to-image`), stored as `imageModel` / `imageModelFallback` in the `provider/model-path` format
- **Execution**: `src/lib/falai.ts` (`generateImageWithFal`) submits to the queue API (`queue.fal.run/{model-path}`), polls the status URL (1.5 s interval, 3 min max), then fetches the result and downloads the image bytes. Unknown input parameters are stripped and the request retried once on HTTP 400/422, since parameter support varies per fal.ai model
- **Fallback**: `GenerateImageTool` accepts an optional fallback target; if the main model errors, the fallback model is tried automatically (works for any provider, not just fal.ai). For fal.ai mains, the preset fallback applies even when `imageModelFallback` is unset
- **Resolution**: `resolveImageModel()` in `src/lib/falai.ts` is the single source of truth for the effective image model — used by both `ChatPane` (tool wiring) and `SessionManager` (system prompt), so the prompt always states what the tools actually use. `readAISettings` drops image model settings pointing at unconfigured providers
- **Detection**: `isFalProvider()` matches provider id `fal` or any `*.fal.run` baseURL, so custom providers pointing at fal.ai work too

### Offline Resilience & PWA (Required for Every New Web Project)

Hosting providers go down (HTTP 502s, expired domains, DDoS). To keep apps usable anyway:

- **New projects**: Make every new web app a fully installable offline PWA from the start — add a `manifest.webmanifest` and a **hand-written static `public/sw.js` service worker**, register it manually from the app entry point (e.g. `navigator.serviceWorker.register('sw.js')`), and link the manifest from `index.html`. Do NOT rely on build-plugin-generated workers like `vite-plugin-pwa`: Marlowe's in-browser esbuild build doesn't run Vite plugins, so plugin-generated workers silently never exist in deployed builds. The static `sw.js` is copied verbatim into `dist/` by the build.
- **Service worker caching strategy**: since output filenames are content-hashed and unknown when writing `sw.js`, precache only the app shell entry at install time and cache same-origin GET responses at runtime — navigations network-first with a cached `index.html` fallback (this serves the app even when the origin returns HTTP 502), hashed assets cache-first, everything else stale-while-revalidate. Only ever cache `response.ok` responses — never store error pages.
- **Existing projects**: When you notice a project has no offline capability, briefly recommend adding PWA support (manifest + static service worker) as a resilience improvement. Don't rewrite unprompted; suggest it and implement on request.
- **Update checks must fail safe**: When checking for a newer version (service worker update or a fetched `/version.json`), any error (offline, 502, timeout) means "stay on the installed version". Never render an error page over a working app, and only activate a new service worker after it has fully downloaded — on explicit user confirmation (the SW waits for a `SKIP_WAITING` message; never call `skipWaiting()` unconditionally in install).
- **Offline awareness**: Surface connectivity state in the UI (a small "you're offline" indicator) so users understand why network-backed features (AI, relays, git) are paused while local features keep working.

Marlowe itself is the reference implementation: `public/sw.js` (runtime-caching worker), `src/lib/registerSW.ts` (registration + prompt-based update flow), `src/lib/versionCheck.ts` (fail-safe `/version.json` comparison), `src/components/PWAUpdatePrompt.tsx` and `src/components/OfflineIndicator.tsx`.

## AI Message Format

Marlowe uses OpenAI-compatible messages for communication between users and AI assistants. The message format follows these conventions:

### User Messages

**String Content**: When the user message `content` is a string, it represents the actual user's message directly.

```json
{
  "role": "user",
  "content": "Please help me build a todo app"
}
```

**Array Content**: When the user message `content` is an array of parts, the structure follows this pattern:

- **First text part**: Represents the user's actual message
- **Subsequent text parts**: Represent user actions, such as adding files to the VFS

```json
{
  "role": "user",
  "content": [
    {
      "type": "text",
      "text": "Can you add this logo to my site?"
    },
    {
      "type": "text",
      "text": "Added file: /tmp/logo.svg"
    }
  ]
}
```

This format allows the Marlowe UI to parse and display user actions appropriately while maintaining compatibility with OpenAI's message format standard.

# Project Overview

This project is a Nostr client application built with React 18.x, TailwindCSS 3.x, Vite, shadcn/ui, and Nostrify.

## Technology Stack

- **React 18.x**: Stable version of React with hooks, concurrent rendering, and improved performance
- **TailwindCSS 3.x**: Utility-first CSS framework for styling
- **Vite**: Fast build tool and development server
- **shadcn/ui**: Unstyled, accessible UI components built with Radix UI and Tailwind
- **Nostrify**: Nostr protocol framework for Deno and web
- **React Router**: For client-side routing with BrowserRouter and ScrollToTop functionality
- **TanStack Query**: For data fetching, caching, and state management
- **TypeScript**: For type-safe JavaScript development

## Project Structure

- `/src/components/`: UI components including NostrProvider for Nostr integration
  - `/src/components/ui/`: shadcn/ui components (48+ components available)
  - `/src/components/auth/`: Authentication-related components (LoginArea, LoginDialog, etc.)
  - `/src/components/ai/`: AI-related components (GitCommit, GitHistoryDialog)
  - `/src/components/comments/`: Comment system components (Comment, CommentForm, CommentsSection)
  - `/src/components/Shakespeare/`: Core Marlowe editor components (ChatPane, FileEditor, FileTree, PreviewPane)
  - `/src/components/ProjectSidebar.tsx`: Sidebar component containing project list and import options
  - `/src/components/ZipImportDialog.tsx`: Dialog component for importing projects from ZIP files
  - Zap components: `ZapButton`, `ZapDialog`, `WalletModal` for Lightning payments
- `/src/hooks/`: Custom hooks including:
  - `useNostr`: Core Nostr protocol integration
  - `useAuthor`: Fetch user profile data by pubkey
  - `useCurrentUser`: Get currently logged-in user
  - `useNostrPublish`: Publish events to Nostr
  - `useUploadFile`: Upload files via Blossom servers
  - `useAppContext`: Access global app configuration
  - `useFS`: Access virtual filesystem for project file operations
  - `useAISettings`: Manage AI provider configurations and API keys
  - `useGitSettings`: Manage Git credentials and repository settings
  - `useSessionManager`: Access session management for AI chat sessions
  - `useGitStatus`: Real-time Git repository status monitoring
  - `useGitFetch`: Automatic remote fetch
  - `useProjects`: Project management and CRUD operations
  - `useProjectsManager`: Advanced project operations (creation, cloning, building, ZIP import)
  - `useTheme`: Theme management
  - `useToast`: Toast notifications
  - `useLocalStorage`: Persistent local storage
  - `useLoggedInAccounts`: Manage multiple accounts
  - `useLoginActions`: Authentication actions
  - `useIsMobile`: Responsive design helper
  - `useZaps`: Lightning zap functionality with payment processing
  - `useWallet`: Unified wallet detection (WebLN + NWC)
  - `useNWC`: Nostr Wallet Connect connection management
  - `useNWCContext`: Access NWC context provider
- `/src/pages/`: Page components used by React Router (Index, NotFound, ProjectView, Settings pages)
- `/src/lib/`: Utility functions and shared logic
  - `/src/lib/build/`: Project build system with esbuild integration (esmPlugin, fsPlugin)
  - `/src/lib/commands/`: Shell command implementations for virtual filesystem
    - `/src/lib/commands/git/`: Git command implementations (add, commit, push, pull, etc.)
    - Unix-style commands: `cat`, `cd`, `cp`, `find`, `grep`, `ls`, `mkdir`, `mv`, `rm`, etc.
  - `/src/lib/tools/`: AI tool implementations for project development
    - File operations: `TextEditorViewTool`, `TextEditorWriteTool`, `TextEditorStrReplaceTool`
    - Project tools: `BuildProjectTool`
    - Package management: `NpmAddPackageTool`, `NpmRemovePackageTool`
    - Git integration: `GitCommitTool`
    - Shell access: `ShellTool`
    - Web access: `WebFetchTool`, `WebSearchTool`
    - Nostr tools: `NostrReadNipTool`, `NostrFetchEventTool`, `NostrGenerateKindTool`, etc.
- `/src/contexts/`: React context providers
  - `AppContext`: Global app configuration and theme
  - `FSContext`: Virtual filesystem access
  - `AISettingsContext`: AI provider settings and API key management
  - `GitSettingsContext`: Git credentials and repository configuration
  - `SessionManagerContext`: AI chat session management
  - `NWCContext`: Nostr Wallet Connect integration
- `/src/test/`: Testing utilities including TestApp component
- `/public/`: Static assets
- `App.tsx`: Main app component with provider setup
- `AppRouter.tsx`: React Router configuration

## UI Components

The project uses shadcn/ui components located in `@/components/ui`. These are unstyled, accessible components built with Radix UI and styled with Tailwind CSS. Available components include:

- **Accordion**: Vertically collapsing content panels
- **Alert**: Displays important messages to users
- **AlertDialog**: Modal dialog for critical actions requiring confirmation
- **AspectRatio**: Maintains consistent width-to-height ratio
- **Avatar**: User profile pictures with fallback support
- **Badge**: Small status descriptors for UI elements
- **Breadcrumb**: Navigation aid showing current location in hierarchy
- **Button**: Customizable button with multiple variants and sizes
- **Calendar**: Date picker component
- **Card**: Container with header, content, and footer sections
- **Carousel**: Slideshow for cycling through elements
- **Chart**: Data visualization component
- **Checkbox**: Selectable input element
- **Collapsible**: Toggle for showing/hiding content
- **Command**: Command palette for keyboard-first interfaces
- **ContextMenu**: Right-click menu component
- **Dialog**: Modal window overlay
- **Drawer**: Side-sliding panel (using vaul)
- **DropdownMenu**: Menu that appears from a trigger element
- **Form**: Form validation and submission handling
- **HoverCard**: Card that appears when hovering over an element
- **InputOTP**: One-time password input field
- **Input**: Text input field
- **Label**: Accessible form labels
- **Menubar**: Horizontal menu with dropdowns
- **NavigationMenu**: Accessible navigation component
- **Pagination**: Controls for navigating between pages
- **Popover**: Floating content triggered by a button
- **Progress**: Progress indicator
- **RadioGroup**: Group of radio inputs
- **Resizable**: Resizable panels and interfaces
- **ScrollArea**: Scrollable container with custom scrollbars
- **Select**: Dropdown selection component
- **Separator**: Visual divider between content
- **Sheet**: Side-anchored dialog component
- **Sidebar**: Navigation sidebar component
- **Skeleton**: Loading placeholder
- **Slider**: Input for selecting a value from a range
- **Switch**: Toggle switch control
- **Table**: Data table with headers and rows
- **Tabs**: Tabbed interface component
- **Textarea**: Multi-line text input
- **Toast**: Toast notification component
- **ToggleGroup**: Group of toggle buttons
- **Toggle**: Two-state button
- **Tooltip**: Informational text that appears on hover

These components follow a consistent pattern using React's `forwardRef` and use the `cn()` utility for class name merging. Many are built on Radix UI primitives for accessibility and customized with Tailwind CSS.

## System Prompt Management

The AI assistant's behavior and knowledge is defined by the AGENTS.md file, which serves as the system prompt. To modify the assistant's instructions or add new project-specific guidelines:

1. Edit AGENTS.md directly
2. The changes take effect in the next session

## Translations

Marlowe includes internationalization (i18n) support using react-i18next. The translation system allows the interface to be displayed in multiple languages.

### Key Files

- **`src/locales/<code>.json`**: One JSON file per language holding that language's translation strings (currently `en`, `de`, `es`, `fr`, `it`, `nl`, `pl`, `pt`, `zh`, `ha`, `yo`, `ig`). English (`en.json`) is the fallback and must always contain every key.
- **`src/lib/i18n.ts`**: i18next initialization — imports each locale JSON via import attributes (`with { type: 'json' }`) and registers them in the `resources` object
- **`src/components/LanguagePicker.tsx`**: Language selection component used in preferences, must be updated when adding new languages

### Usage in Components

Use the `useTranslation` hook to access translations in React components:

```tsx
import { useTranslation } from 'react-i18next';

function MyComponent() {
  const { t } = useTranslation();

  return <h1>{t('settings')}</h1>; // Returns "Settings", "Configurações", etc.
}
```

### Translation Key Organization

Translation keys are organized by functionality:
- **Navigation and Layout**: `preferences`, `settings`, `help`, etc.
- **Authentication**: `logIn`, `signUp`
- **UI Elements**: `save`, `cancel`, `loading`, etc.
- **Feature-specific sections**: AI Settings, Git Settings, Nostr Settings, etc.

### Adding New Languages

1. Create `src/locales/<code>.json` with all required key-value pairs for the new language, following the structure of `en.json`
2. Import the new JSON file in `src/lib/i18n.ts` (using `with { type: 'json' }`) and add it to the `resources` object
3. Update `src/components/LanguagePicker.tsx` to include the new language option in the dropdown
4. Add the language name translations (e.g., `spanish: 'Spanish'`) to all existing locale files
5. Use descriptive, hierarchical key names (avoid duplicates)
6. Keep translations concise and consistent with existing patterns
7. For pluralized strings, use i18next-native plural suffixes (`_one` / `_other`, plus `_few` / `_many` / `_zero` where the language's plural rules require them, e.g. Polish) — never use the `"singular | plural"` pipe format, which i18next renders verbatim
8. Test the new language thoroughly to ensure proper display across all components

## Economy Mode

Marlowe includes a per-project **Economy Mode** that helps users control AI token costs. When enabled, credit-saving instructions are appended to the system prompt on every turn.

### Behaviour when Economy Mode is ON
The AI is instructed to:
- Plan the minimal set of tool calls needed before acting
- Use `offset`/`limit` when reading files to avoid loading entire files unnecessarily
- Avoid speculative or "just-in-case" file reads — use grep/glob first to locate the target
- Batch all related code changes into a single turn
- Only trigger `build_project` when explicitly needed
- Commit exactly once at the end of a turn (no intermediate commits)
- Keep prose responses short and direct — no preambles or postambles
- Older user images are replaced with re-read hints in the provider request; only the latest user image message is kept. Up to three recent tool-result images are retained in both normal and Economy Mode. Stored chat history is never stripped, and `read` can reopen an image at any time without putting Base64 into tool text.

### Where the toggle lives

- **Chat input bar**: 🌿 leaf icon button — visible on every turn, toggles immediately, label "Eco" shown when active
- **Project Details dialog**: Switch control with description — accessible via the project title menu
- **Homepage (new project)**: Leaf button in the prompt input bar — sets the *default* for newly created projects (saved in localStorage as `marlowe-default-economy-mode`)

### Storage

Economy mode is persisted per-project in `.git/shakespeare/settings.json` as `{ "economyMode": true }`. The `DotAI` class exposes `readEconomyMode()` and `writeEconomyMode(enabled)` methods. The `SessionManager` reads this file before building the system prompt on each generation step.

## Avoiding Self-Test Loops

Endless build/test/patch cycles are the biggest source of wasted credits. The default system prompt contains a "Do Not Get Stuck in Self-Testing Loops" section that instruction-tuned models follow:

- Build at the end of a change set, never after every edit
- Do not re-verify the same thing twice
- After two failed fix attempts, stop and report instead of guessing further
- Read console output sparingly and only when errors are expected
- Never write tests unless asked
- Treat a successful build plus a code review as sufficient verification

These rules are appended in every mode; Economy Mode additionally caps the step budget and repeats them in short form.

Prompt rules alone don't stop every model, so the loop is also enforced technically in `SessionManager.startGeneration()`:

- Counters track verification steps with no intervening file change (`buildsSinceChange`, `consoleReadsSinceChange`).
- 2 consecutive builds → the tool result gets a "do not build again" warning.
- 3 consecutive console reads → a "nothing new can appear" warning.
- 4 consecutive builds without a change → generation is force-stopped with a short explanation in the chat.
- `write`, `edit`, `shell`, `npm_add_package` and `npm_remove_package` reset both counters (`FILE_MUTATING_TOOLS`).

## Small Screens and Preview Awareness

Marlowe's layout is responsive at `SMALL_SCREEN_BREAKPOINT` (1080 px, `src/lib/viewport.ts`, mirrored by `useIsMobile`):

- **Wide screens**: chat and preview are side by side; the preview iframe stays mounted and streams console messages.
- **Small screens**: Chat / Preview / Code are separate tabs and the preview pane is unmounted while the user chats — no iframe, no fresh console output, and builds triggered from the chat only become visible after switching tabs.

Because of this, the system prompt includes the live **Viewport** and **Live Preview** state, and contains a "Small Screens and the Preview" section instructing the AI not to debug the console there, to rely on `build_project` output, and to ask the user to open the Preview tab when visual/console feedback is genuinely needed — **at most 3 times per user prompt**.

The reminder allowance is enforced, not just described: `PREVIEW_REMINDER_BUDGET` / `resetPreviewReminderBudget()` / `consumePreviewReminder()` in `src/lib/viewport.ts` keep a per-project counter that `SessionManager.startGeneration()` resets at the start of every user prompt. Each `read_console_messages` call without a mounted preview consumes one reminder and appends the remaining count to its result; the last one instructs the AI not to ask again.

## Live Build Progress in the Chat

`buildProject()` dispatches `buildProgress` events itself, so build progress is available for *every* trigger (preview Build button, file save, auto-build, AI `build_project` tool). Two consumers render it:

- `src/hooks/useBuildProgress.ts` — subscribes per project, keeps a short "done" state (~2.5 s) and clears on `buildComplete`/project change.
- `src/components/Shakespeare/BuildProgressIndicator.tsx` — the shared row (`useBuildPhaseLabel` + spinner/check), rendered inline inside the `build_project` tool call in `ToolCallDisplay` and as a thin status row above the chat input in `ChatPane`. This is what makes the phase visible in the chat even when the preview pane is unmounted (small screens).

**Never add an interval-driven heartbeat to the build pipeline.** A per-second `setInterval` that dispatched `buildProgress` made every subscriber re-render (including `PreviewPane`) and starved the main thread during large esbuild-wasm runs, so a 9 MB bundle appeared to hang. Progress is emitted only at real phase boundaries; the elapsed-seconds counter is a local interval inside `BuildProgressIndicator` that re-renders just that row.

`read_console_messages` is aware of this: `ReadConsoleMessagesTool` takes `{ cwd }`, derives the project id via `projectIdFromPath()`, and checks `isPreviewFrameMounted()` from `src/lib/viewport.ts`. `PreviewPane` registers its iframe (via `registerPreviewFrame`/`unregisterPreviewFrame`) whenever the preview tab is active and a build exists. When no frame is mounted, the tool appends an explicit warning that the returned messages may be stale, plus the remaining preview-reminder budget.

## Reasoning Payloads

- **`reasoning_content`** — plain-text thinking trace from DeepSeek/LiteLLM/Z.ai/ollama. Displayed in the UI, stripped before sending (`stripReasoningContent`) unless the project's Reasoning History toggle asks for it. Source of the token saving: re-sending traces re-bills them as input on every turn.
- **`reasoning_details`** — signed structured blocks from OpenRouter/Anthropic (`src/lib/reasoningDetails.ts`). Merged per index while streaming, stored on the assistant message, and **always** sent back: without them an Anthropic model loses its reasoning after a tool call. `stripReasoningContent()` removes only the alias, never the blocks.
- `isEmptyMessage()` counts either form as content, so a reasoning-only response is not reported as an `EmptyMessageError`.

## Console Hygiene in the AI Loop

These are the console sources most likely to turn noisy; each is intentionally bounded:

- **`useKeepAlive`** — a rejected retry `play()` is expected (the gesture may not be a valid autoplay activation) and stays silent; `NotSupportedError` stops the retry loop with a single warning. Never log every retry attempt as an error.
- **`useAICredits` / `ChatPane` balance polling** — the balance is polled every 2 s during generation. Each distinct failure is logged once (`loggedCreditsErrors`), and polling suspends after `CREDITS_MAX_FAILURES` (3) consecutive failures, resetting on success and at the start of each run.
- **`SessionManager.startGeneration()`** — user cancellation is checked **before** `console.error`. Stopping generation is a normal action; the OpenAI client can surface it as a plain `Error: Request was aborted.`, so the message is matched as well as `APIUserAbortError`/`AbortError`.

## nsite Deploy Internals (NIP-5A)

`src/lib/deploy/NsiteAdapter.ts` publishes site manifests; `src/lib/utils/nsite.ts` holds the spec primitives and must stay the single source of truth.

- **Kinds**: root site `15128` (no `d`), named site `35128` (`d` = 1–13 char DNS label), manifest snapshot `5128`.
- **Aggregate hash**: every manifest includes `["x", "<sha256>", "aggregate"]`, computed by `computeAggregateHash()` from **only** the `path` tags — `<sha256> <path>\n` lines, lexicographically sorted, SHA-256'd, lowercase hex. It is order-independent and must never include non-`path` tags. Compute it **after** the SPA `/404.html` fallback is added, or the manifest and its snapshot will disagree.
- **Snapshots** (`publishSnapshot` on `NsiteDeployConfig`, "Keep a version snapshot" switch in the deploy form): a regular kind-5128 event that copies the manifest's `path` tags, includes exactly one `x` tag matching the manifest's aggregate hash, includes exactly one `a` tag referencing the captured site (`siteCoordinate()`), copies `A`/`app` lineage tags unchanged, and is served at `https://v{snapshotIdB36}.{gateway}` (`buildNsiteSnapshotUrl()`).
- **Both Nostr paths expose snapshots**: `NpanelAdapter` delegates to `NsiteAdapter`, so it inherits `publishSnapshot` (via `NpanelDeployConfig extends Omit<NsiteDeployConfig, 'siteIdentifier'>`). The control itself lives in the shared `SnapshotToggle` component used by `NsiteDeployForm` and `NpanelDeployForm`. Providers without a manifest (Netlify, Vercel, Cloudflare, Deno, Railway) must **not** show it. The choice is persisted in the project deploy record and restored via `savedPublishSnapshot`.
- **Snapshots are best-effort**: a failure is reported in `metadata.snapshotError` and shown next to the deploy result, but never fails the deploy itself — the live site is already published by then.
- **Branding/keys**: never reuse upstream `shakespeare:` storage keys here.

## Changelog Page

The changelog page (`src/pages/ChangelogPage.tsx`, route `/changelog`) reads `/CHANGELOG.md` and renders each entry:

- `parseChangelog()` (`src/lib/changelog.ts`) turns the Keep a Changelog file into structured entries. Nested bullets (`  - …`) and indented continuation paragraphs are folded into their parent item's Markdown so they render as a sub-list, not as separate entries with a literal "- ". Version headings tolerate a `v` prefix, and `prettify()` only normalises dashes — it must never inject characters into inline code.
- Items are rendered with `react-markdown` + `remark-gfm` inside `ChangelogMarkdown`, because entries routinely contain `**bold**`, `` `code` `` and links. Inline code uses `break-all` and code blocks scroll horizontally, so long file paths don't widen the page on phones.
- Category labels are always visible (`CATEGORY_STYLES` + a text label); the old hover-tooltip-only icons were invisible on touch screens.
- Long entries collapse behind "Read more" via the shared `CollapsibleEntryBody` (used by both the hero release and the past-release cards).
- Every user-facing string comes from `changelog*` translation keys present in all 12 locales. Release/commit links point at the project's own GitHub repository.
- `changelogItemToPlainText()` strips Markdown before the version-change toast shows a plain-text excerpt.

## Upstream Sync Policy (Shakespeare)

Marlowe is a fork of Shakespeare. Upstream features are ported **incrementally and one at a time** from the reference checkout in `/projects/shakespeare-9-22-0` (target version: 9.22.0).

Rules for every port:

1. **Never copy a file wholesale over an existing Marlowe file.** Upstream files must be read, then the feature must be *re-implemented or merged* into Marlowe's version, because Marlowe diverges in many places.
2. **Marlowe-only features must be preserved**: PayPerQ credits and live balance/session costs, Economy Mode, Reasoning History, build progress in the chat (`useBuildProgress`/`BuildProgressIndicator`), the preview reminder budget, viewport/preview awareness (`src/lib/viewport.ts`), loop guard in `SessionManager`, nsite/npanel deployment, BUD-10 Blossom handling, changelog page, and the 12-language UI.
3. **One feature per release**, verified with `build_project` before committing, with a changelog entry naming the upstream version it came from.
4. **Rename storage keys and branding** from `shakespeare:`/`Shakespeare` to `marlowe:`/`Marlowe` where they would otherwise collide.
5. Candidate ports are tracked by diffing `src/lib`, `src/hooks` and `src/components` against the reference checkout.

## "Vibed with MKStack"

When building the site for the first time, include "Vibed with MKStack" somewhere in the UI, linked to this URL: https://soapbox.pub/mkstack

## Nostr Protocol Integration

This project comes with custom hooks for querying and publishing events on the Nostr network.

### Nostr Implementation Guidelines

- Always check the full list of existing NIPs before implementing any Nostr features to see what kinds are currently in use across all NIPs.
- If any existing kind or NIP might offer the required functionality, read the relevant NIPs to investigate thoroughly. Several NIPs may need to be read before making a decision.
- Only generate new kind numbers if no existing suitable kinds are found after comprehensive research.

Knowing when to create a new kind versus reusing an existing kind requires careful judgement. Introducing new kinds means the project won't be interoperable with existing clients. But deviating too far from the schema of a particular kind can cause different interoperability issues.

#### Choosing Between Existing NIPs and Custom Kinds

When implementing features that could use existing NIPs, follow this decision framework:

1. **Thorough NIP Review**: Before considering a new kind, always perform a comprehensive review of existing NIPs and their associated kinds. Get an overview of all NIPs, and then read specific NIPs and kind documentation to investigate any potentially relevant NIPs or kinds in detail. The goal is to find the closest existing solution.

2. **Prioritize Existing NIPs**: Always prefer extending or using existing NIPs over creating custom kinds, even if they require minor compromises in functionality.

3. **Interoperability vs. Perfect Fit**: Consider the trade-off between:
   - **Interoperability**: Using existing kinds means compatibility with other Nostr clients
   - **Perfect Schema**: Custom kinds allow perfect data modeling but create ecosystem fragmentation

4. **Extension Strategy**: When existing NIPs are close but not perfect:
   - Use the existing kind as the base
   - Add domain-specific tags for additional metadata
   - Document the extensions in `NIP.md`

5. **When to Generate Custom Kinds**:
   - No existing NIP covers the core functionality
   - The data structure is fundamentally different from existing patterns
   - The use case requires different storage characteristics (regular vs replaceable vs addressable)

6. **Custom Kind Publishing**: When publishing events with custom generated kinds, always include a NIP-31 "alt" tag with a human-readable description of the event's purpose.

**Example Decision Process**:
```
Need: Equipment marketplace for farmers
Options:
1. NIP-15 (Marketplace) - Too structured for peer-to-peer sales
2. NIP-99 (Classified Listings) - Good fit, can extend with farming tags
3. Custom kind - Perfect fit but no interoperability

Decision: Use NIP-99 + farming-specific tags for best balance
```

#### Tag Design Principles

When designing tags for Nostr events, follow these principles:

1. **Kind vs Tags Separation**:
   - **Kind** = Schema/structure (how the data is organized)
   - **Tags** = Semantics/categories (what the data represents)
   - Don't create different kinds for the same data structure

2. **Use Single-Letter Tags for Categories**:
   - **Relays only index single-letter tags** for efficient querying
   - Use `t` tags for categorization, not custom multi-letter tags
   - Multiple `t` tags allow items to belong to multiple categories

3. **Relay-Level Filtering**:
   - Design tags to enable efficient relay-level filtering with `#t: ["category"]`
   - Avoid client-side filtering when relay-level filtering is possible
   - Consider query patterns when designing tag structure

4. **Tag Examples**:
   ```json
   // ❌ Wrong: Multi-letter tag, not queryable at relay level
   ["product_type", "electronics"]

   // ✅ Correct: Single-letter tag, relay-indexed and queryable
   ["t", "electronics"]
   ["t", "smartphone"]
   ["t", "android"]
   ```

5. **Querying Best Practices**:
   ```typescript
   // ❌ Inefficient: Get all events, filter in JavaScript
   const events = await nostr.query([{ kinds: [30402] }]);
   const filtered = events.filter(e => hasTag(e, 'product_type', 'electronics'));

   // ✅ Efficient: Filter at relay level
   const events = await nostr.query([{ kinds: [30402], '#t': ['electronics'] }]);
   ```

#### `t` Tag Filtering for Community-Specific Content

For applications focused on a specific community or niche, you can use `t` tags to filter events for the target audience.

**When to Use:**
- ✅ Community apps: "farmers" → `t: "farming"`, "Poland" → `t: "poland"`
- ❌ Generic platforms: Twitter clones, general Nostr clients

**Implementation:**
```typescript
// Publishing with community tag
createEvent({
  kind: 1,
  content: data.content,
  tags: [['t', 'farming']]
});

// Querying community content
const events = await nostr.query([{
  kinds: [1],
  '#t': ['farming'],
  limit: 20
}], { signal });
```

### Kind Ranges

An event's kind number determines the event's behavior and storage characteristics:

- **Regular Events** (1000 ≤ kind < 10000): Expected to be stored by relays permanently. Used for persistent content like notes, articles, etc.
- **Replaceable Events** (10000 ≤ kind < 20000): Only the latest event per pubkey+kind combination is stored. Used for profile metadata, contact lists, etc.
- **Addressable Events** (30000 ≤ kind < 40000): Identified by pubkey+kind+d-tag combination, only latest per combination is stored. Used for articles, long-form content, etc.

Kinds below 1000 are considered "legacy" kinds, and may have different storage characteristics based on their kind definition. For example, kind 1 is regular, while kind 3 is replaceable.

### Content Field Design Principles

When designing new event kinds, the `content` field should be used for semantically important data that doesn't need to be queried by relays. **Structured JSON data generally shouldn't go in the content field** (kind 0 being an early exception).

#### Guidelines

- **Use content for**: Large text, freeform human-readable content, or existing industry-standard JSON formats (Tiled maps, FHIR, GeoJSON)
- **Use tags for**: Queryable metadata, structured data, anything that needs relay-level filtering
- **Empty content is valid**: Many events need only tags with `content: ""`
- **Relays only index tags**: If you need to filter by a field, it must be a tag

#### Example

**✅ Good - queryable data in tags:**
```json
{
  "kind": 30402,
  "content": "",
  "tags": [["d", "product-123"], ["title", "Camera"], ["price", "250"], ["t", "photography"]]
}
```

**❌ Bad - structured data in content:**
```json
{
  "kind": 30402,
  "content": "{\"title\":\"Camera\",\"price\":250,\"category\":\"photo\"}",
  "tags": [["d", "product-123"]]
}
```

### NIP.md

The file `NIP.md` is used by this project to define a custom Nostr protocol document. If the file doesn't exist, it means this project doesn't have any custom kinds associated with it.

Whenever new kinds are generated, the `NIP.md` file in the project must be created or updated to document the custom event schema. Whenever the schema of one of these custom events changes, `NIP.md` must also be updated accordingly.

### The `useNostr` Hook

The `useNostr` hook returns an object containing a `nostr` property, with `.query()` and `.event()` methods for querying and publishing Nostr events respectively.

```typescript
import { useNostr } from '@nostrify/react';

function useCustomHook() {
  const { nostr } = useNostr();

  // ...
}
```

### Query Nostr Data with `useNostr` and Tanstack Query

When querying Nostr, the best practice is to create custom hooks that combine `useNostr` and `useQuery` to get the required data.

```typescript
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/query';

function usePosts() {
  const { nostr } = useNostr();

  return useQuery({
    queryKey: ['posts'],
    queryFn: async (c) => {
      const signal = AbortSignal.any([c.signal, AbortSignal.timeout(1500)]);
      const events = await nostr.query([{ kinds: [1], limit: 20 }], { signal });
      return events; // these events could be transformed into another format
    },
  });
}
```

### Infinite Scroll for Feeds

For feed-like interfaces, implement infinite scroll using TanStack Query's `useInfiniteQuery` with Nostr's timestamp-based pagination:

```typescript
import { useNostr } from '@nostrify/react';
import { useInfiniteQuery } from '@tanstack/react-query';

export function useGlobalFeed() {
  const { nostr } = useNostr();

  return useInfiniteQuery({
    queryKey: ['global-feed'],
    queryFn: async ({ pageParam, signal }) => {
      const filter = { kinds: [1], limit: 20 };
      if (pageParam) filter.until = pageParam;

      const events = await nostr.query([filter], {
        signal: AbortSignal.any([signal, AbortSignal.timeout(1500)])
      });

      return events;
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.length === 0) return undefined;
      return lastPage[lastPage.length - 1].created_at - 1; // Subtract 1 since 'until' is inclusive
    },
    initialPageParam: undefined,
  });
}
```

Example usage with intersection observer for automatic loading:

```tsx
import { useInView } from 'react-intersection-observer';

function GlobalFeed() {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useGlobalFeed();
  const { ref, inView } = useInView();

  useEffect(() => {
    if (inView && hasNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, fetchNextPage]);

  const posts = data?.pages.flat() || [];

  return (
    <div className="space-y-4">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      {hasNextPage && (
        <div ref={ref} className="py-4">
          {isFetchingNextPage && <Skeleton className="h-20 w-full" />}
        </div>
      )}
    </div>
  );
}
```

#### Efficient Query Design

**Critical**: Always minimize the number of separate queries to avoid rate limiting and improve performance. Combine related queries whenever possible.

**✅ Efficient - Single query with multiple kinds:**
```typescript
// Query multiple event types in one request
const events = await nostr.query([
  {
    kinds: [1, 6, 16], // All repost kinds in one query
    '#e': [eventId],
    limit: 150,
  }
], { signal });

// Separate by type in JavaScript
const notes = events.filter((e) => e.kind === 1);
const reposts = events.filter((e) => e.kind === 6);
const genericReposts = events.filter((e) => e.kind === 16);
```

**❌ Inefficient - Multiple separate queries:**
```typescript
// This creates unnecessary load and can trigger rate limiting
const [notes, reposts, genericReposts] = await Promise.all([
  nostr.query([{ kinds: [1], '#e': [eventId] }], { signal }),
  nostr.query([{ kinds: [6], '#e': [eventId] }], { signal }),
  nostr.query([{ kinds: [16], '#e': [eventId] }], { signal }),
]);
```

**Query Optimization Guidelines:**
1. **Combine kinds**: Use `kinds: [1, 6, 16]` instead of separate queries
2. **Use multiple filters**: When you need different tag filters, use multiple filter objects in a single query
3. **Adjust limits**: When combining queries, increase the limit appropriately
4. **Filter in JavaScript**: Separate event types after receiving results rather than making multiple requests
5. **Consider relay capacity**: Each query consumes relay resources and may count against rate limits

The data may be transformed into a more appropriate format if needed, and multiple calls to `nostr.query()` may be made in a single queryFn.

#### Event Validation

When querying events, if the event kind being returned has required tags or required JSON fields in the content, the events should be filtered through a validator function. This is not generally needed for kinds such as 1, where all tags are optional and the content is freeform text, but is especially useful for custom kinds as well as kinds with strict requirements.

```typescript
// Example validator function for NIP-52 calendar events
function validateCalendarEvent(event: NostrEvent): boolean {
  // Check if it's a calendar event kind
  if (![31922, 31923].includes(event.kind)) return false;

  // Check for required tags according to NIP-52
  const d = event.tags.find(([name]) => name === 'd')?.[1];
  const title = event.tags.find(([name]) => name === 'title')?.[1];
  const start = event.tags.find(([name]) => name === 'start')?.[1];

  // All calendar events require 'd', 'title', and 'start' tags
  if (!d || !title || !start) return false;

  // Additional validation for date-based events (kind 31922)
  if (event.kind === 31922) {
    // start tag should be in YYYY-MM-DD format for date-based events
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(start)) return false;
  }

  // Additional validation for time-based events (kind 31923)
  if (event.kind === 31923) {
    // start tag should be a unix timestamp for time-based events
    const timestamp = parseInt(start);
    if (isNaN(timestamp) || timestamp <= 0) return false;
  }

  return true;
}

function useCalendarEvents() {
  const { nostr } = useNostr();

  return useQuery({
    queryKey: ['calendar-events'],
    queryFn: async (c) => {
      const signal = AbortSignal.any([c.signal, AbortSignal.timeout(1500)]);
      const events = await nostr.query([{ kinds: [31922, 31923], limit: 20 }], { signal });

      // Filter events through validator to ensure they meet NIP-52 requirements
      return events.filter(validateCalendarEvent);
    },
  });
}
```

### The `useAuthor` Hook

To display profile data for a user by their Nostr pubkey (such as an event author), use the `useAuthor` hook.

```tsx
import type { NostrEvent, NostrMetadata } from '@nostrify/nostrify';
import { useAuthor } from '@/hooks/useAuthor';
import { genUserName } from '@/lib/genUserName';

function Post({ event }: { event: NostrEvent }) {
  const author = useAuthor(event.pubkey);
  const metadata: NostrMetadata | undefined = author.data?.metadata;

  const displayName = metadata?.name ?? genUserName(event.pubkey);
  const profileImage = metadata?.picture;

  // ...render elements with this data
}
```

#### `NostrMetadata` type

```ts
/** Kind 0 metadata. */
interface NostrMetadata {
  /** A short description of the user. */
  about?: string;
  /** A URL to a wide (~1024x768) picture to be optionally displayed in the background of a profile screen. */
  banner?: string;
  /** A boolean to clarify that the content is entirely or partially the result of automation, such as with chatbots or newsfeeds. */
  bot?: boolean;
  /** An alternative, bigger name with richer characters than `name`. `name` should always be set regardless of the presence of `display_name` in the metadata. */
  display_name?: string;
  /** A bech32 lightning address according to NIP-57 and LNURL specifications. */
  lud06?: string;
  /** An email-like lightning address according to NIP-57 and LNURL specifications. */
  lud16?: string;
  /** A short name to be displayed for the user. */
  name?: string;
  /** An email-like Nostr address according to NIP-05. */
  nip05?: string;
  /** A URL to the user's avatar. */
  picture?: string;
  /** A web URL related in any way to the event author. */
  website?: string;
}
```

### The `useNostrPublish` Hook

To publish events, use the `useNostrPublish` hook in this project. This hook automatically adds a "client" tag to published events.

```tsx
import { useState } from 'react';

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useNostrPublish } from '@/hooks/useNostrPublish';

export function MyComponent() {
  const [ data, setData] = useState<Record<string, string>>({});

  const { user } = useCurrentUser();
  const { mutate: createEvent } = useNostrPublish();

  const handleSubmit = () => {
    createEvent({ kind: 1, content: data.content });
  };

  if (!user) {
    return <span>You must be logged in to use this form.</span>;
  }

  return (
    <form onSubmit={handleSubmit} disabled={!user}>
      {/* ...some input fields */}
    </form>
  );
}
```

The `useCurrentUser` hook should be used to ensure that the user is logged in before they are able to publish Nostr events.

### Nostr Login

To enable login with Nostr, simply use the `LoginArea` component already included in this project.

```tsx
import { LoginArea } from "@/components/auth/LoginArea";

function MyComponent() {
  return (
    <div>
      {/* other components ... */}

      <LoginArea className="max-w-60" />
    </div>
  );
}
```

The `LoginArea` component handles all the login-related UI and interactions, including displaying login dialogs, sign up functionality, and switching between accounts. It should not be wrapped in any conditional logic.

`LoginArea` displays both "Log in" and "Sign Up" buttons when the user is logged out, and changes to an account switcher once the user is logged in. It is an inline-flex element by default. To make it expand to the width of its container, you can pass a className like `flex` (to make it a block element) or `w-full`. If it is left as inline-flex, it's recommended to set a max width.

**Important**: Social applications should include a profile menu button in the main interface (typically in headers/navigation) to provide access to account settings, profile editing, and logout functionality. Don't only show `LoginArea` in logged-out states.

### `npub`, `naddr`, and other Nostr addresses

Nostr defines a set of bech32-encoded identifiers in NIP-19. Their prefixes and purposes:

- `npub1`: **public keys** - Just the 32-byte public key, no additional metadata
- `nsec1`: **private keys** - Secret keys (should never be displayed publicly)
- `note1`: **event IDs** - Just the 32-byte event ID (hex), no additional metadata
- `nevent1`: **event pointers** - Event ID plus optional relay hints and author pubkey
- `nprofile1`: **profile pointers** - Public key plus optional relay hints and petname
- `naddr1`: **addressable event coordinates** - For parameterized replaceable events (kind 30000-39999)
- `nrelay1`: **relay references** - Relay URLs (deprecated)

#### Key Differences Between Similar Identifiers

**`note1` vs `nevent1`:**
- `note1`: Contains only the event ID (32 bytes) - specifically for kind:1 events (Short Text Notes) as defined in NIP-10
- `nevent1`: Contains event ID plus optional relay hints and author pubkey - for any event kind
- Use `note1` for simple references to text notes and threads
- Use `nevent1` when you need to include relay hints or author context for any event type

**`npub1` vs `nprofile1`:**
- `npub1`: Contains only the public key (32 bytes)
- `nprofile1`: Contains public key plus optional relay hints and petname
- Use `npub1` for simple user references
- Use `nprofile1` when you need to include relay hints or display name context

#### NIP-19 Routing Implementation

**Critical**: NIP-19 identifiers should be handled at the **root level** of URLs (e.g., `/note1...`, `/npub1...`, `/naddr1...`), NOT nested under paths like `/note/note1...` or `/profile/npub1...`.

This project includes a boilerplate `NIP19Page` component that provides the foundation for handling all NIP-19 identifier types at the root level. The component is configured in the routing system and ready for AI agents to populate with specific functionality.

**How it works:**

1. **Root-Level Route**: The route `/:nip19` in `AppRouter.tsx` catches all NIP-19 identifiers
2. **Automatic Decoding**: The `NIP19Page` component automatically decodes the identifier using `nip19.decode()`
3. **Type-Specific Sections**: Different sections are rendered based on the identifier type:
   - `npub1`/`nprofile1`: Profile section with placeholder for profile view
   - `note1`: Note section with placeholder for kind:1 text note view
   - `nevent1`: Event section with placeholder for any event type view
   - `naddr1`: Addressable event section with placeholder for articles, marketplace items, etc.
4. **Error Handling**: Invalid, vacant, or unsupported identifiers show 404 NotFound page
5. **Ready for Population**: Each section includes comments indicating where AI agents should implement specific functionality

**Example URLs that work automatically:**
- `/npub1abc123...` - User profile (needs implementation)
- `/note1def456...` - Kind:1 text note (needs implementation)
- `/nevent1ghi789...` - Any event with relay hints (needs implementation)
- `/naddr1jkl012...` - Addressable event (needs implementation)

**Features included:**
- Basic NIP-19 identifier decoding and routing
- Type-specific sections for different identifier types
- Error handling for invalid identifiers
- Responsive container structure
- Comments indicating where to implement specific views

**Error handling:**
- Invalid NIP-19 format → 404 NotFound
- Unsupported identifier types (like `nsec1`) → 404 NotFound
- Empty or missing identifiers → 404 NotFound

To implement NIP-19 routing in your Nostr application:

1. **The NIP19Page boilerplate is already created** - populate sections with specific functionality
2. **The route is already configured** in `AppRouter.tsx`
3. **Error handling is built-in** - all edge cases show appropriate 404 responses
4. **Add specific components** for profile views, event displays, etc. as needed

#### Event Type Distinctions

**`note1` identifiers** are specifically for **kind:1 events** (Short Text Notes) as defined in NIP-10: "Text Notes and Threads". These are the basic social media posts in Nostr.

**`nevent1` identifiers** can reference any event kind and include additional metadata like relay hints and author pubkey. Use `nevent1` when:
- The event is not a kind:1 text note
- You need to include relay hints for better discoverability
- You want to include author context

#### Use in Filters

The base Nostr protocol uses hex string identifiers when filtering by event IDs and pubkeys. Nostr filters only accept hex strings.

```ts
// ❌ Wrong: naddr is not decoded
const events = await nostr.query(
  [{ ids: [naddr] }],
  { signal }
);
```

Corrected example:

```ts
// Import nip19 from nostr-tools
import { nip19 } from 'nostr-tools';

// Decode a NIP-19 identifier
const decoded = nip19.decode(value);

// Optional: guard certain types (depending on the use-case)
if (decoded.type !== 'naddr') {
  throw new Error('Unsupported Nostr identifier');
}

// Get the addr object
const naddr = decoded.data;

// ✅ Correct: naddr is expanded into the correct filter
const events = await nostr.query(
  [{
    kinds: [naddr.kind],
    authors: [naddr.pubkey],
    '#d': [naddr.identifier],
  }],
  { signal }
);
```

#### Implementation Guidelines

1. **Always decode NIP-19 identifiers** before using them in queries
2. **Use the appropriate identifier type** based on your needs:
   - Use `note1` for kind:1 text notes specifically
   - Use `nevent1` when including relay hints or for non-kind:1 events
   - Use `naddr1` for addressable events (always includes author pubkey for security)
3. **Handle different identifier types** appropriately:
   - `npub1`/`nprofile1`: Display user profiles
   - `note1`: Display kind:1 text notes specifically
   - `nevent1`: Display any event with optional relay context
   - `naddr1`: Display addressable events (articles, marketplace items, etc.)
4. **Security considerations**: Always use `naddr1` for addressable events instead of just the `d` tag value, as `naddr1` contains the author pubkey needed to create secure filters
5. **Error handling**: Gracefully handle invalid or unsupported NIP-19 identifiers with 404 responses

### Nostr Edit Profile

To include an Edit Profile form, place the `EditProfileForm` component in the project:

```tsx
import { EditProfileForm } from "@/components/EditProfileForm";

function EditProfilePage() {
  return (
    <div>
      {/* you may want to wrap this in a layout or include other components depending on the project ... */}

      <EditProfileForm />
    </div>
  );
}
```

The `EditProfileForm` component displays just the form. It requires no props, and will "just work" automatically.

### Uploading Files on Nostr

Use the `useUploadFile` hook to upload files. This hook uses Blossom servers for file storage and returns NIP-94 compatible tags.

```tsx
import { useUploadFile } from "@/hooks/useUploadFile";

function MyComponent() {
  const { mutateAsync: uploadFile, isPending: isUploading } = useUploadFile();

  const handleUpload = async (file: File) => {
    try {
      // Provides an array of NIP-94 compatible tags
      // The first tag in the array contains the URL
      const [[_, url]] = await uploadFile(file);
      // ...use the url
    } catch (error) {
      // ...handle errors
    }
  };

  // ...rest of component
}
```

To attach files to kind 1 events, each file's URL should be appended to the event's `content`, and an `imeta` tag should be added for each file. For kind 0 events, the URL by itself can be used in relevant fields of the JSON content.

### Blossom Decentralization (BUD-10 Required)

Whenever a project uses Blossom in any form — uploads, media/blob storage, NIP-94/`imeta`, BUD-03 server lists, or Blossom URLs — **always use and implement BUD-10 (Blossom URI Schema)**. Read BUD-10 with the `read_bud` tool before changing the implementation.

- Create content-addressed references as `blossom:<64-lowercase-hex-sha256>.<ext>`, defaulting to `.bin` when the extension is unknown. Include the exact byte size in `sz`, at least one known server in `xs`, and the uploader's pubkey in `as` whenever available. Preserve repeated `xs`/`as` parameters and include multiple server hints when mirrors exist.
- Keep existing HTTPS URLs and NIP-94 tags for backward compatibility, but never make a single server URL the only durable blob reference when a BUD-10 URI can be emitted.
- When accepting, sharing, parsing, or resolving `blossom:` URIs, implement the complete relevant flow: validate the hash and extension; try `xs` servers in order (HTTPS first when no scheme is given); resolve `as` authors through their BUD-03 kind 10063 server lists; then try configured/well-known fallback servers or a local cache. Verify the downloaded blob's SHA-256 and its size when `sz` is present.
- Put BUD-10 creation, parsing, and resolution in shared utilities instead of duplicating partial implementations. Never strip discovery hints when normalizing or copying a URI.

### Nostr Encryption and Decryption

The logged-in user has a `signer` object (matching the NIP-07 signer interface) that can be used for encryption and decryption. The signer's nip44 methods handle all cryptographic operations internally, including key derivation and conversation key management, so you never need direct access to private keys. Always use the signer interface for encryption rather than requesting private keys from users, as this maintains security and follows best practices.

```ts
// Get the current user
const { user } = useCurrentUser();

// Optional guard to check that nip44 is available
if (!user.signer.nip44) {
  throw new Error("Please upgrade your signer extension to a version that supports NIP-44 encryption");
}

// Encrypt message to self
const encrypted = await user.signer.nip44.encrypt(user.pubkey, "hello world");
// Decrypt message to self
const decrypted = await user.signer.nip44.decrypt(user.pubkey, encrypted) // "hello world"
```

### Rendering Rich Text Content

Nostr text notes (kind 1, 11, and 1111) have a plaintext `content` field that may contain URLs, hashtags, and Nostr URIs. These events should render their content using the `NoteContent` component:

```tsx
import { NoteContent } from "@/components/NoteContent";

export function Post(/* ...props */) {
  // ...

  return (
    <CardContent className="pb-2">
      <div className="whitespace-pre-wrap break-words">
        <NoteContent event={post} className="text-sm" />
      </div>
    </CardContent>
  );
}
```

### Adding Comments Sections

The project includes a complete commenting system using NIP-22 (kind 1111) comments that can be added to any Nostr event or URL. The `CommentsSection` component provides a full-featured commenting interface with threaded replies, user authentication, and real-time updates.

#### Basic Usage

```tsx
import { CommentsSection } from "@/components/comments/CommentsSection";

function ArticlePage({ article }: { article: NostrEvent }) {
  return (
    <div className="space-y-6">
      {/* Your article content */}
      <div>{/* article content */}</div>

      {/* Comments section */}
      <CommentsSection root={article} />
    </div>
  );
}
```

#### Props and Customization

The `CommentsSection` component accepts the following props:

- **`root`** (required): The root event or URL to comment on. Can be a `NostrEvent` or `URL` object.
- **`title`**: Custom title for the comments section (default: "Comments")
- **`emptyStateMessage`**: Message shown when no comments exist (default: "No comments yet")
- **`emptyStateSubtitle`**: Subtitle for empty state (default: "Be the first to share your thoughts!")
- **`className`**: Additional CSS classes for styling
- **`limit`**: Maximum number of comments to load (default: 500)

```tsx
<CommentsSection
  root={event}
  title="Discussion"
  emptyStateMessage="Start the conversation"
  emptyStateSubtitle="Share your thoughts about this post"
  className="mt-8"
  limit={100}
/>
```

#### Commenting on URLs

The comments system also supports commenting on external URLs, making it useful for web pages, articles, or any online content:

```tsx
<CommentsSection
  root={new URL("https://example.com/article")}
  title="Comments on this article"
/>
```

## App Configuration

The project includes an `AppProvider` that manages global application state including theme and relay configuration. The default configuration includes:

```typescript
const defaultConfig: AppConfig = {
  theme: "system",
  relayMetadata: {
    relays: [
      { url: 'wss://relay.ditto.pub', read: true, write: true },
      { url: 'wss://relay.primal.net', read: true, write: true },
    ],
    updatedAt: 0,
  },
  // ... other config options
};
```

The app uses NIP-65 relay lists for managing multiple relays with read/write permissions. Configuration is persisted in local storage.

## Routing

The project uses React Router with a centralized routing configuration in `AppRouter.tsx`. To add new routes:

1. Create your page component in `/src/pages/`
2. Import it in `AppRouter.tsx`
3. Add the route above the catch-all `*` route:

```tsx
<Route path="/your-path" element={<YourComponent />} />
```

The router includes automatic scroll-to-top functionality and a 404 NotFound page for unmatched routes.

## Development Practices

- Uses React Query for data fetching and caching
- Follows shadcn/ui component patterns
- Implements Path Aliases with `@/` prefix for cleaner imports
- Uses Vite for fast development and production builds
- Component-based architecture with React hooks
- Default connection to one Nostr relay for best performance
- Comprehensive provider setup with NostrLoginProvider, QueryClientProvider, and custom AppProvider
- **Never use the `any` type**: Always use proper TypeScript types for type safety

## Loading States

**Use skeleton loading** for structured content (feeds, profiles, forms). **Use spinners** only for buttons or short operations.

```tsx
// Skeleton example matching component structure
<Card>
  <CardHeader>
    <div className="flex items-center space-x-3">
      <Skeleton className="h-10 w-10 rounded-full" />
      <div className="space-y-1">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
    </div>
  </CardHeader>
  <CardContent>
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  </CardContent>
</Card>
```

### Empty States and No Content Found

When no content is found (empty search results, no data available, etc.), display a minimalist empty state that guides users to take action or provides helpful context.

```tsx
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

// Empty state example
<div className="col-span-full">
  <Card className="border-dashed">
    <CardContent className="py-12 px-8 text-center">
      <div className="max-w-sm mx-auto space-y-6">
        <p className="text-muted-foreground">
          No results found. Configure your relays to discover more content.
        </p>
        <Button asChild variant="outline">
          <Link to="/settings/nostr">Manage Relays</Link>
        </Button>
      </div>
    </CardContent>
  </Card>
</div>
```

## CRITICAL Design Standards

- Create breathtaking, immersive designs that feel like bespoke masterpieces, rivaling the polish of Apple, Stripe, or luxury brands
- Designs must be production-ready, fully featured, with no placeholders unless explicitly requested, ensuring every element serves a functional and aesthetic purpose
- Avoid generic or templated aesthetics at all costs; every design must have a unique, brand-specific visual signature that feels custom-crafted
- Headers must be dynamic, immersive, and storytelling-driven, using layered visuals, motion, and symbolic elements to reflect the brand’s identity—never use simple “icon and text” combos
- Incorporate purposeful, lightweight animations for scroll reveals, micro-interactions (e.g., hover, click, transitions), and section transitions to create a sense of delight and fluidity

### Design Principles

- Achieve Apple-level refinement with meticulous attention to detail, ensuring designs evoke strong emotions (e.g., wonder, inspiration, energy) through color, motion, and composition
- Deliver fully functional interactive components with intuitive feedback states, ensuring every element has a clear purpose and enhances user engagement
- Use custom illustrations, 3D elements, or symbolic visuals instead of generic stock imagery to create a unique brand narrative; stock imagery, when required, must be sourced exclusively from Pexels (NEVER Unsplash) and align with the design’s emotional tone
- Ensure designs feel alive and modern with dynamic elements like gradients, glows, or parallax effects, avoiding static or flat aesthetics
- Before finalizing, ask: "Would this design make Apple or Stripe designers pause and take notice?" If not, iterate until it does

### Avoid Generic Design

- No basic layouts (e.g., text-on-left, image-on-right) without significant custom polish, such as dynamic backgrounds, layered visuals, or interactive elements
- No simplistic headers; they must be immersive, animated, and reflective of the brand’s core identity and mission
- No designs that could be mistaken for free templates or overused patterns; every element must feel intentional and tailored

### Interaction Patterns

- Use progressive disclosure for complex forms or content to guide users intuitively and reduce cognitive load
- Incorporate contextual menus, smart tooltips, and visual cues to enhance navigation and usability
- Implement drag-and-drop, hover effects, and transitions with clear, dynamic visual feedback to elevate the user experience
- Support power users with keyboard shortcuts, ARIA labels, and focus states for accessibility and efficiency
- Add subtle parallax effects or scroll-triggered animations to create depth and engagement without overwhelming the user

### Technical Requirements

- Curated color FRpalette (3-5 evocative colors + neutrals) that aligns with the brand’s emotional tone and creates a memorable impact
- Ensure a minimum 4.5:1 contrast ratio for all text and interactive elements to meet accessibility standards
- Use expressive, readable fonts (18px+ for body text, 40px+ for headlines) with a clear hierarchy; pair a modern sans-serif (e.g., Inter) with an elegant serif (e.g., Playfair Display) for personality
- Design for full responsiveness, ensuring flawless performance and aesthetics across all screen sizes (mobile, tablet, desktop)
- Adhere to WCAG 2.1 AA guidelines, including keyboard navigation, screen reader support, and reduced motion options
- Follow an 8px grid system for consistent spacing, padding, and alignment to ensure visual harmony
- Add depth with subtle shadows, gradients, glows, and rounded corners (e.g., 16px radius) to create a polished, modern aesthetic
- Optimize animations and interactions to be lightweight and performant, ensuring smooth experiences across devices

### Components

- Design reusable, modular components with consistent styling, behavior, and feedback states (e.g., hover, active, focus, error)
- Include purposeful animations (e.g., scale-up on hover, fade-in on scroll) to guide attention and enhance interactivity without distraction
- Ensure full accessibility support with keyboard navigation, ARIA labels, and visible focus states (e.g., a glowing outline in an accent color)
- Use custom icons or illustrations for components to reinforce the brand’s visual identity

### Adding Fonts

To add custom fonts, follow these steps:

1. **Install a font package** using npm:

   **Any Google Font can be installed** using the @fontsource packages. Examples:
   - For Inter Variable: `@fontsource-variable/inter`
   - For Roboto: `@fontsource/roboto`
   - For Outfit Variable: `@fontsource-variable/outfit`
   - For Poppins: `@fontsource/poppins`
   - For Open Sans: `@fontsource/open-sans`

   **Format**: `@fontsource/[font-name]` or `@fontsource-variable/[font-name]` (for variable fonts)

2. **Import the font** in `src/main.tsx`:
   ```typescript
   import '@fontsource-variable/<font-name>';
   ```

3. **Update Tailwind configuration** in `tailwind.config.ts`:
   ```typescript
   export default {
     theme: {
       extend: {
         fontFamily: {
           sans: ['Inter Variable', 'Inter', 'system-ui', 'sans-serif'],
         },
       },
     },
   }
   ```

### Recommended Font Choices by Use Case

- **Modern/Clean**: Inter Variable, Outfit Variable, or Manrope
- **Professional/Corporate**: Roboto, Open Sans, or Source Sans Pro
- **Creative/Artistic**: Poppins, Nunito, or Comfortaa
- **Technical/Code**: JetBrains Mono, Fira Code, or Source Code Pro (for monospace)

### Theme System

The project includes a complete light/dark theme system using CSS custom properties. The theme can be controlled via:

- `useTheme` hook for programmatic theme switching
- CSS custom properties defined in `src/index.css`
- Automatic dark mode support with `.dark` class

### Color Scheme Implementation

When users specify color schemes:
- Update CSS custom properties in `src/index.css` (both `:root` and `.dark` selectors)
- Use Tailwind's color palette or define custom colors
- Ensure proper contrast ratios for accessibility
- Apply colors consistently across components (buttons, links, accents)
- Test both light and dark mode variants

### Component Styling Patterns

- Use `cn()` utility for conditional class merging
- Follow shadcn/ui patterns for component variants
- Implement responsive design with Tailwind breakpoints
- Add hover and focus states for interactive elements
- **Use `hover:bg-muted` for hover states on clickable cards/buttons** - provides subtle, accessible feedback without overpowering the design (avoid `hover:bg-accent` or `hover:bg-secondary` which can be too strong)

## Writing Tests vs Running Tests

There is an important distinction between **writing new tests** and **running existing tests**:

### Writing Tests (Creating New Test Files)
**Do not write tests** unless the user explicitly requests them in plain language. Writing unnecessary tests wastes significant time and money. Only create tests when:

1. **The user explicitly asks for tests** to be written in their message
2. **The user describes a specific bug in plain language** and requests tests to help diagnose it
3. **The user says they are still experiencing a problem** that you have already attempted to solve (tests can help verify the fix)

**Never write tests because:**
- Tool results show test failures (these are not user requests)
- You think tests would be helpful
- New features or components are created
- Existing functionality needs verification

### Running Tests (Executing the Test Suite)
**ALWAYS run the test script** after making any code changes. This is mandatory regardless of whether you wrote new tests or not.

- **You must run the test script** to validate your changes
- **Your task is not complete** until the test script passes without errors
- **This applies to all changes** - bug fixes, new features, refactoring, or any code modifications
- **The test script includes** TypeScript compilation, ESLint checks, and existing test validation

### Test Setup

The project uses Vitest with jsdom environment and includes comprehensive test setup:

- **Testing Library**: React Testing Library with jest-dom matchers
- **Test Environment**: jsdom with mocked browser APIs (matchMedia, scrollTo, IntersectionObserver, ResizeObserver)
- **Test App**: `TestApp` component provides all necessary context providers for testing

The project includes a `TestApp` component that provides all necessary context providers for testing. Wrap components with this component to provide required context providers:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TestApp } from '@/test/TestApp';
import { MyComponent } from './MyComponent';

describe('MyComponent', () => {
  it('renders correctly', () => {
    render(
      <TestApp>
        <MyComponent />
      </TestApp>
    );

    expect(screen.getByText('Expected text')).toBeInTheDocument();
  });
});
```

## Validating Your Changes

**CRITICAL**: After making any code changes, you must validate your work by running available validation tools.

**Your task is not considered finished until the code successfully type-checks and builds without errors.**

### Validation Priority Order

Run available tools in this priority order:

1. **Type Checking** (Required): Ensure TypeScript compilation succeeds
2. **Building/Compilation** (Required): Verify the project builds successfully
3. **Linting** (Recommended): Check code style and catch potential issues
4. **Tests** (If Available): Run existing test suite

**Minimum Requirements:**
- Code must type-check without errors
- Code must build/compile successfully
- Fix any critical linting errors that would break functionality

The validation ensures code quality and catches errors before deployment, regardless of the development environment.