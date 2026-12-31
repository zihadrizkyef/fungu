# Fungu 🍄

<p align="center">
  <a href="README.md">Bahasa Indonesia</a> | English
</p>

Fungu is a personal AI coding workbench with desktop, browser, and terminal interfaces. Fungu is a **fork of [ZCode](https://github.com/zai-org/ZCode)** (Apache-2.0) with a few features of its own added on top. This repository contains the clients, backend services, shared UI, and Agent CLI and runtime source code.

## Relationship to ZCode

- The agent harness (tools, MCP, permissions, subagents, todos, hooks, skills, plugins, providers) is used as-is from upstream. Fungu only adds features on top of it.
- **Current upstream base: ZCode v4.0.0** (clean reset on 2026-11-24).
- Fungu work from before the reset (node-tree canvas, Claude integration, and more) is kept on the `arsip/fungu-2026-11-24` branch. The pre-fork Fungu code lives on the `legacy-fungu` branch.
- Code-level names have not been renamed: packages are still `@zcode/*`, the command is still `zcode`, environment variables are still `ZCODE_*`, and the data folder is still `.zcode/`. This document uses those original names because they are what actually runs.
- Official ZCode services (accounts, Coding Plan, the official plugin marketplace, CDN, updates) still belong to upstream. Fungu does not operate them.

### Fungu features

**Fungu = ZCode + Project Management + Claude subscription** ([docs/fungu/](docs/fungu/README.md)). Each new feature is listed in this table together with its spec under `docs/fungu/` (following the "spec first" rule in [AGENTS.md](AGENTS.md)).

| Feature | Spec | Status |
| ------- | ---- | ------ |
| Claude subscription: chat with Claude models through the user's own Claude CLI (switch and model picks in Settings → Model, Claude group and effort in the composer, queue and steer during a running turn following Interaction behavior) | [docs/fungu/claude-subscription.md](docs/fungu/claude-subscription.md) | Desktop local |
| Plugin MCP in Claude chat: unauthenticated claude.ai connectors no longer hide plugin MCP servers with the same URL (e.g. Sera-App from the sera-scrum plugin) | [docs/fungu/claude-mcp-konektor.md](docs/fungu/claude-mcp-konektor.md) | Desktop local |
| opencode (free models): chat with opencode's free models through the user's own `opencode acp` (an opencode group in the composer model picker with no switch, tools and permission dialogs like other chats, cancel, resume, and queue) | [docs/fungu/opencode-subscription.md](docs/fungu/opencode-subscription.md) | Desktop local |
| Agnostic external engines: Claude CLI and opencode share a UI registry, capabilities, and runtime helpers, so an external-engine feature is written once (staged refactor, behavior unchanged) | [docs/fungu/mesin-luar-agnostik.md](docs/fungu/mesin-luar-agnostik.md) | Code phases A–D done; window test passed (2026-12-07) |
| Effort on every external engine: the composer shows the effort levels of Claude CLI, Qwen, and opencode models (per model, read from the engine) under one shared rule | [docs/fungu/mesin-luar-agnostik.md](docs/fungu/mesin-luar-agnostik.md#effort-capability-effort) |
| Qwen Code CLI: chat with Qwen models through the user's own `qwen --acp`, using the same external-engine bridge and ACP adapter as opencode (Qwen CLI group in the composer model picker, switch and visible-model picks in Settings → Model, effort selector from `reasoning_effort`, reactive subscription-quota panel when credits run out, tools and permission dialogs like other chats, cancel, queue, resume, and catch-up) | [docs/fungu/qwen-cli.md](docs/fungu/qwen-cli.md) | Desktop local (Q14 acceptance 2026-12-11) |
| Claude as a model: Claude becomes a regular model inside the ZCode agent through the user's own `claude` (subscription OAuth login, no API key), using ZCode tools, permissions, and subagents so models can be switched mid-session; concept from opencode's `claude-agent` provider | [docs/fungu/claude-sebagai-model.md](docs/fungu/claude-sebagai-model.md) | Planned; task board ready |
| Subagent model: the `Agent` tool accepts `model` (`providerId/modelId$effort`); the agent picks the model and effort per task, or uses the ones you name, for every provider in the ZCode agent (not external engines) | [docs/fungu/claude-sebagai-model.md](docs/fungu/claude-sebagai-model.md) | Done; not yet verified in the app window |
| Claude token indicator: the composer context popover shows token usage and the Claude model's context window from the CLI `result` line, beside the subscription quota meters | [docs/fungu/indikator-konteks-claude.md](docs/fungu/indikator-konteks-claude.md) | Desktop local |
| Focus (always on): the sidebar shows only projects and chats in the focus list; what you create joins it automatically, Done removes a chat, and the Focus dialog picks the rest | [docs/project-focus.md](docs/project-focus.md) | Desktop and Web |
| Main canvas: the canvas is the window's main layer (not sidebar content) with no left side panel; the top-left shows the built-in ZCode profile menu and a "Fungu" label (no sidebar toggle or back/forward), and the chat column becomes a floating card on the right with 12 px margins and its top below the top overlay (30% of the window by default, resizable from its left edge); projects and chats are colored nodes with arrows, clicking a chat opens it, a + button on a project node starts a chat in that project, double-clicking a project collapses it, nodes can be dragged and resized by dragging their edges/corners, layout/size/camera persist, and an X button closes the chat panel (full canvas, no node highlighted) with the same width animation | [docs/fungu/kanvas.md](docs/fungu/kanvas.md) | Desktop local (P1) |
| History: every chat by project, with search; clicking a chat opens it and puts it back on the canvas, and "Hide from canvas" hides a project (replaces the Focus dialog) | [docs/fungu/history.md](docs/fungu/history.md) | Desktop and Web |
| Later chats: a chat or a project on the canvas can be marked "Mark for later" from its right-click menu; the node stays visible but dimmed (focus need 50%, a project dims its whole cluster), and "Resume" brings it back | [docs/fungu/chat-nanti.md](docs/fungu/chat-nanti.md) | Desktop and Web |
| Duplicate projects: when adding a project, a folder already owned by another active project shows "Project already exists" with a "Use this project" button (focuses it right away instead of searching the Focus dialog); the canvas project right-click menu gains "Delete project" behind a confirmation (soft delete, restorable from Settings → Projects) | [docs/fungu/proyek-ganda.md](docs/fungu/proyek-ganda.md) | Desktop and Web |
| Prompt drafts: write a prompt now and save it as a draft under its project without running it; drafts show dashed on the canvas, clicking a node opens an editable card beside it, and Run copies the prompt/attachments into a new-chat composer and removes the draft from the canvas immediately | [docs/fungu/draft-prompt.md](docs/fungu/draft-prompt.md) | Desktop and Web |
| Canvas notes: free text owned by the user shows as a sticky-note node (pastel yellow paper with tape, a folded corner, and a per-note tilt — a UI clearly distinct from project/chat nodes), either free-standing or attached to a project with a dashed line; created from the background/project right-click menu, edited inline, dragged/resized, moved into projects/groups, deleted with Undo, renders light links and checkboxes, and is searchable from Ctrl+K; stored only on this laptop and never sent to an agent | [docs/fungu/catatan-kanvas.md](docs/fungu/catatan-kanvas.md) | Desktop local |
| Canvas tree: named groups that nest to any depth for organizing projects, chats, drafts, and notes (drag a chat onto another or onto the zones that appear, check several nodes, draw a "Make group" box, or "Move to…"), plus entering a branch so nothing outside it is drawn, showing several projects from different branches together (**Show only these**), holding `Esc` to exit a branch, with a breadcrumb and a marker for outside chats that need you; stored on the device | [docs/fungu/pohon-kanvas.md](docs/fungu/pohon-kanvas.md) | Desktop and Web |
| Comfortable canvas: `Ctrl+Z` and Undo buttons for canvas actions, a bottom bar with Note · Chat · Group (click or drag), double-clicking the background or pasting text creates a note, renaming chats directly on the node, colors for notes and groups, panning with the middle button or Space, and empty projects shown as compact chips under their group | [docs/fungu/kanvas-nyaman.md](docs/fungu/kanvas-nyaman.md) | Desktop and Web |
| Search from the canvas: Ctrl+K focuses a project, creates a new chat in a project (Enter on "New chat in …"), and picks a chat that stays on the canvas; typing a letter on the canvas opens the palette; the Focus dialog stays | [docs/fungu/cari-langsung-kanvas.md](docs/fungu/cari-langsung-kanvas.md) | Plan; task board ready |
| Fungu identity: every visible name and icon is Fungu; installed Fungu and Fungu Dev are separated (name, profile, data folder, protocol), installed with `pnpm fungu:install` | [docs/fungu/identitas-dan-isolasi.md](docs/fungu/identitas-dan-isolasi.md) | Windows desktop |
| Fungu color theme: warm amber-cream palette from the mushroom icon (amber brand, cream/warm-dark backgrounds, warm gray scale) replacing ZCode's blue/monochrome colors | [docs/fungu/tema-warna.md](docs/fungu/tema-warna.md) | Desktop and Web |
| Racikan style: Fungu's own design (forest palette, tactile surfaces, springy motion, friendly type); glow is reserved for things waiting for the user, and Send opens the model menu when no model is chosen | [docs/fungu/gaya-racikan.md](docs/fungu/gaya-racikan.md) | Desktop and Web |
| Mushroom composer: the project row is a cap in the same color as its canvas node, Send grows when a message is ready, and the Fungu mushroom hops in the empty draft and on the "Working" row | [docs/fungu/composer-jamur.md](docs/fungu/composer-jamur.md) | Desktop and Web |
| Coding Plan auto-claim: claim banners are claimed automatically once per banner, including while the window is closed to tray (background claim on desktop, a result notice appears when the window reopens) | [docs/fungu/auto-claim-langganan.md](docs/fungu/auto-claim-langganan.md) | Desktop and Web |
| "Voucher claimed" banner: after a successful Coding Plan claim a notice banner appears in the bottom-left sidebar slot (not a result dialog); clicking anywhere dismisses it | [docs/fungu/voucher-claimed-banner.md](docs/fungu/voucher-claimed-banner.md) | Desktop and Web |
| Claude quota: 5-hour and weekly meters (used percentage + reset time) in the composer context popover, in the same slot as the GLM quota | [docs/fungu/kuota-claude.md](docs/fungu/kuota-claude.md) | Desktop local |
| Account-level Claude quota: the 5-hour/weekly meters are read via `claude -p /usage` (no model turn, no token access), identical across sessions and shown as soon as the app opens; hover refreshes | [docs/fungu/kuota-claude-akun.md](docs/fungu/kuota-claude-akun.md) | Desktop local |
| Auto retry on transient errors: a turn that fails on concurrency/rate limit/network is retried automatically (5s, 10s, 20s) with the same input, so no duplicate message is added and the prompt cache is reused; shows a countdown and a Cancel button | [docs/fungu/auto-retry-error.md](docs/fungu/auto-retry-error.md) | Desktop and Web |
| Auto continue when the Claude quota returns: a 5-hour/weekly/Opus limit banner with a "continue automatically" checkbox; when the quota is back the session sends one "continue" turn by itself | [docs/fungu/claude-quota-continue.md](docs/fungu/claude-quota-continue.md) | Desktop and Web |
| Claude subagent activity: while a subagent works, the Agent card shows live activity (subagent text and the tool_use calls it makes) and can be expanded to read the history, replacing the silent card with no transcript | [docs/fungu/subagent-aktivitas-claude.md](docs/fungu/subagent-aktivitas-claude.md) | Desktop local |
| Claude and opencode subagent side panel: clicking the Agent card opens the full subagent transcript (text, thinking, tools, results) in the right panel, read-only, like ZCode subagents | [docs/fungu/subagent-panel-claude.md](docs/fungu/subagent-panel-claude.md) | Planned; task board ready |
| Sidebar loading while a subagent is working: the chat row keeps spinning while its subagent is still working (running/waiting/blocked), including after the main turn has finished | [docs/fungu/loading-subagent.md](docs/fungu/loading-subagent.md) | Desktop and Web |
| Fungu auto-update: the same update chip as ZCode in the title bar, fed by a `latest.yml` from Fungu's GitHub Releases and published without a terminal window by `pnpm fungu:publish` | [docs/fungu/pembaruan-otomatis.md](docs/fungu/pembaruan-otomatis.md) | Windows desktop |
| Engine-owned session titles for Claude and opencode chats: the title comes from the engine's own session title (Claude CLI through `generate_session_title` with `persist`, opencode through `session_info_update`), not a Fungu-made title, and never overwrites a title the user renamed | [docs/fungu/session-title-ai.md](docs/fungu/session-title-ai.md) | Desktop local |
| AI title right away: for API-key provider sessions the AI title replaces the prompt placeholder while the first answer is still running, instead of waiting for the turn to finish (account-plan providers keep the deferred path) | [docs/fungu/session-title-instant.md](docs/fungu/session-title-instant.md) | Desktop and Web |
| Question card sound: a newly appearing permission/question card plays the same sound as "session finished", including while the Fungu window is focused and when the card belongs to another chat | [docs/fungu/notifikasi-kartu-pertanyaan.md](docs/fungu/notifikasi-kartu-pertanyaan.md) | Desktop and Web |
| Claude question card: the `AskUserQuestion` tool in Claude chats shows the Fungu question card and its answers are sent back to the CLI, including while the session is in Full access | [docs/fungu/kartu-pertanyaan-claude.md](docs/fungu/kartu-pertanyaan-claude.md) | Desktop local |
| Selectable notification sound: several built-in sounds (Pop, Chime, Bubble, Bell) or the user's own audio file, with a test playback button in Settings → Notifications | [docs/fungu/suara-notifikasi.md](docs/fungu/suara-notifikasi.md) | Desktop and Web |
| Notification settings and quiet hours: a Settings → Notifications page with the notification and sound toggles, tone, and quiet hours (e.g. 22:00–07:00) that mute system notifications and sounds, while permission/question cards still appear | [docs/fungu/notifikasi-pengaturan.md](docs/fungu/notifikasi-pengaturan.md) | Desktop and Web |
| Fungu window toolbar: a 40 px bar with a 14 px brand inset, a project › session breadcrumb in the center, and Windows 11-style minimize/maximize/close caption buttons (46 × 40 px, flush right, red close) | [docs/fungu/toolbar-jendela.md](docs/fungu/toolbar-jendela.md) | Windows/Linux desktop |
| Marketing motion (Remotion): a 36-second demo (landscape + vertical) and a logo sting; one continuous project-map shot that moves through focus, working (light sweep), later (dimmed dashed), done (node disappears), and draft (born as a chat) | [docs/fungu/motion-marketing.md](docs/fungu/motion-marketing.md) | Design asset |
| Auto-compact limit: chats on every engine (ZCode models including Claude Agent, Claude CLI, opencode, Qwen CLI) are compacted past a token limit (default 400k, picked in the Context panel or Settings → Agent behavior) to save tokens | [docs/fungu/batas-auto-compact.md](docs/fungu/batas-auto-compact.md) | Available |
| Skill mentions shown by name: canvas, draft rows, queue, titles, and copied text show only the skill name (icon and color on screen, `$name` on the clipboard) instead of the link syntax and path; the message sent to the model is unchanged | [docs/fungu/mention-skill-tampil-nama.md](docs/fungu/mention-skill-tampil-nama.md) | Desktop and Web |
| Esc in the canvas chat panel: pressing `Esc` stops the AI, holding `Esc` for 0.6 s closes the panel (the AI keeps running) with a progress ring on the X button; menus and dialogs still close first | [docs/fungu/esc-panel-chat.md](docs/fungu/esc-panel-chat.md) | Desktop |
| Esc takes back a waiting steer message: a message sent while the AI is working returns to the composer (text, attachments, quotes) and the AI keeps running; the next `Esc` stops it | [docs/fungu/esc-stop-dan-batal-edit.md](docs/fungu/esc-stop-dan-batal-edit.md#esc-menarik-pesan-yang-menunggu) | Desktop and Web |
| New sessions from a prompt: chats created by the agent (`CreateSession`) appear in the sidebar and canvas without being opened, and inherit the parent permission level, model, and effort (adjustable from the prompt) | [docs/fungu/sesi-baru-ikut-induk.md](docs/fungu/sesi-baru-ikut-induk.md) | Desktop |
| Medium as default effort: newly picked models and subagents without a level suffix use `medium` (models without `medium` keep their highest level); saved choices are unchanged | [docs/fungu/effort-default.md](docs/fungu/effort-default.md) | Desktop, Web, CLI |
| Composer and canvas motion: banners, queue, attachments, Send/Stop, and canvas nodes and bars animate in and out; edit mode dims the edited turn and highlights the composer, and "Cancel & edit" also appears for stopped turns with a partial reply | [docs/fungu/animasi.md](docs/fungu/animasi.md) | Desktop and Web; not yet checked in a real window |
| Readable annotations in the composer: each annotation's comment and quote show above the input, can be edited in place, and appear in full on the sent message | [docs/fungu/anotasi-composer.md](docs/fungu/anotasi-composer.md) | Desktop and Web |
| Markdown in chat: code blocks, inline code, quotes, and lists are styled in the composer and rendered in sent message bubbles; Enter inside a code block inserts a new line | [docs/fungu/composer-markdown.md](docs/fungu/composer-markdown.md) | Desktop and Web |
| Images inline in chat: the model knows the chat renders images (e.g. a QR code to scan) instead of opening a photo viewer | [docs/fungu/gambar-di-chat.md](docs/fungu/gambar-di-chat.md) | Desktop and Web |

### Syncing with upstream

The `upstream` remote points to `zai-org/ZCode`. Upstream publishes each release as a `chore: sync ZCode source vX.Y.Z` commit on `upstream/main`.

```bash
git fetch upstream
git merge upstream/main
```

After resolving conflicts, update the "Current upstream base" line above and in [README.md](README.md).

## Setup

Install Git, Node.js **24.14.0**, and pnpm **10.33.2**; [mise.toml](mise.toml) is the source of truth for versions. Run all development and packaging commands below from the repository root.

```bash
pnpm bootstrap
```

`pnpm bootstrap` installs workspace dependencies, prepares local desktop runtime resources, and then runs `build:bootstrap`.

The Agent CLI and runtime source lives in [apps/zcode-cli/](apps/zcode-cli/) as a regular directory cloned with this repository. No Git submodule needs to be fetched or initialized.

Other setup and build entry points:

| Command                        | Purpose                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                 | Install dependencies                                                                                                    |
| `pnpm prepare:desktop-runtime` | Prepare desktop runtime resources, including remote resources by default                                                |
| `pnpm prepare:remote-assets`   | Prepare remote runtime resources only                                                                                   |
| `pnpm bootstrap:with-remote`   | Set up dependencies plus local and remote resources, then build related packages in order; skips the desktop app bundle |
| `pnpm build`                   | Run every workspace package's build script recursively, including in-package resource preparation                       |

The default `bootstrap` skips remote resource preparation, which suits local desktop development. Run the matching preparation command when you use remote workspaces or verify remote release resources.

## Development and Usage

### Desktop

```bash
pnpm dev:desktop

# Use the test environment
pnpm dev:desktop:test
```

`pnpm dev:desktop` is the same as `pnpm dev:desktop:prod` and uses the production service configuration. The script prepares local runtime resources, builds the desktop agent, then starts Electron and the source watchers.

Use a separate data directory via `ZCODE_DATA_BASE_DIR` so development data does not mix with the ZCode/Fungu install you use day to day. On macOS / Linux:

```bash
ZCODE_DATA_BASE_DIR="$HOME/.fungu-dev-home" pnpm dev:desktop:test
```

In PowerShell:

```powershell
$env:ZCODE_DATA_BASE_DIR = "$HOME\.fungu-dev-home"; pnpm dev:desktop:test
```

### Remote features (SSH/WSL)

Run `pnpm bootstrap:with-remote` first to prepare remote resources (mock-cdn), then `pnpm dev:desktop`. When connecting a remote project, choose "download locally, then upload" for resources. In development, resources come from `packages/desktop/mock-cdn` and local build output and are uploaded to the remote over SFTP without touching the CDN.

### Web development

When changing Web or backend source, use development mode:

```bash
pnpm dev:web

# Set the backend workspace (macOS / Linux)
ZCODE_SERVER_WORKSPACE=/path/to/project pnpm dev:web
```

This starts the Web dev server (default `http://localhost:5173`) and the backend (default `http://localhost:3030`); open the former in a browser. `/ws` and general `/api` requests are proxied to the local backend, while `/api/v1/oauth/token` is proxied separately to the configured product service.

After changing agent source, run `pnpm --filter @zcode/cli... build` and restart the service. To verify the full release package, extract and run it as described in [zcode CLI package](#zcode-cli-package).

### zcode command-line distribution

The command-line release package contains the TUI, Web, and agent, all started through `zcode`: with no arguments it enters the TUI; when the first argument is `--web` it starts Web; any other arguments go to the Agent CLI. Both modes run locally without Electron.

```bash
# Start the terminal UI
zcode

# Start the Web interface
zcode --web

# Set the project and port without opening a browser automatically
zcode --web --workspace /path/to/project --port 3030 --no-open

# Show CLI or Web options
zcode --help
zcode --web --help
```

Web mode defaults to the current directory as the workspace, listens on `127.0.0.1`, uses no access token, picks a free port automatically, and opens the browser. Open the address printed in the terminal; press `Ctrl+C` to stop. For LAN access use `--host 0.0.0.0`; when listening on a non-local address an access token is generated by default, so use the tokenized link printed in the terminal. Set a token with `--token` or disable token auth with `--no-token`.

When the generic Web service HTTP entry is started directly, configure API/WebSocket auth with `ZCODE_SERVER_AUTH_TOKEN`; when creating the service through the programmatic API, use the `authToken` option.

See packaging below for how to build it. `pnpm build:zcode` only produces the release package and does not replace a `zcode` already on your `PATH`. If the command still points to an old install or another source folder, check with `command -v zcode` (macOS / Linux) or `where.exe zcode` (Windows).

### CLI source development

Model configuration, non-interactive calls, tools and extensions, batch evaluation, and trajectory recording for the CLI are covered in the [CLI usage guide](apps/zcode-cli/docs/usage/README.md).

To work on the TUI or agent directly, run the source entry:

```bash
pnpm --filter @zcode/cli dev --help
pnpm --filter @zcode/cli dev

# Build the CLI and its workspace dependencies
pnpm --filter @zcode/cli... build
node apps/zcode-cli/packages/cli/dist/zcode.cjs --help
```

This entry runs the Agent CLI directly, without the release package's `--web` dispatch. For Web use `pnpm dev:web`; to verify the unified `zcode` command, use the extracted `bin/zcode.mjs` described below.

### UI Plugin development

See the [UI Plugin guide](UI_PLUGIN.en.md) for the Excalidraw workflow, supported APIs, plugin installation and updates, and host debugging.

Plugins submitted to the upstream `zcode-plugins` repository follow upstream's PR rules; see the [required plugin-type declaration](UI_PLUGIN.en.md#declare-the-plugin-type-in-pull-requests).

## Configuration

The root [.env.example](.env.example) provides sample service addresses and build settings. Copy it to `.env` as needed and put local overrides in `.env.local`. The desktop development environment is selected with `dev:desktop:test` / `dev:desktop:prod`.

| Setting                              | Purpose                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| `ZCODE_DATA_BASE_DIR`                | Base directory for app data; data is written to `.zcode/` inside it          |
| `ZCODE_SERVER_WORKSPACE`             | Workspace path for the Web backend                                           |
| `ZCODE_BUILTIN_PROVIDER_CONFIG_FILE` | Path to a local provider config file; the built-in config is used when unset |
| `ZCODE_DIST_BASE_URL`                | Download base URL used by the command-line install script                    |

Runtime variables can be set directly in the command's environment. Default configuration shipped with the client is described in [config/README.md](config/README.md).

## Packaging

How third-party notices are generated, the release verification flow, and where notices live inside release artifacts are covered in [third-party/README.md](third-party/README.md).

### Desktop

```bash
pnpm bundle:desktop

# Set the target platform and CPU architecture
pnpm bundle:desktop -- --os win --arch x64

pnpm bundle:desktop -- --help
```

The default target is macOS arm64, with output in `packages/desktop/dist/`. `--os` supports `mac`, `win`, `linux`; `--arch` supports `x64`, `arm64`. Real packaging and signing require the target platform's tools and configuration.

Local builds have not been renamed or re-iconed yet, so the installed app is still called ZCode. On macOS, open the DMG and drag ZCode into Applications. Local builds are unsigned; if macOS blocks the first launch, run:

```bash
sudo xattr -rd com.apple.quarantine /Applications/ZCode.app
```

### zcode CLI package

The build entry is `pnpm build:zcode`. It builds the CLI/TUI, backend, and Web in order, collects the TUI's native libraries, workers, and runtime dependencies, then assembles the release package. Running the release package still requires Node.js at the version in `mise.toml`.

Before packaging you must set the download base URL `ZCODE_DIST_BASE_URL` (in `.env`, `.env.local`, or the environment), or pass `--base-url`. The address below is a placeholder; replace it with the real hosting address when releasing:

```bash
pnpm build:zcode --base-url https://downloads.example.com/zcode/

# When ZCODE_DIST_BASE_URL is already configured
pnpm build:zcode

# Repackage existing Agent, backend, and Web build outputs
pnpm build:zcode --skip-build

# Show options for the version, output directory, and more
pnpm build:zcode --help
```

The version defaults to the root `package.json`, with output in `dist/zcode/`:

- `releases/<version>/zcode-<version>.tar.gz`: runtime package.
- `releases/<version>/sha256.txt`: checksum digest.
- `latest.json`, `install.sh`: version index and install script.

Upload the whole directory to the configured download base URL. The install script downloads the runtime package from there, installs it to `~/.zcode/runtime` by default, and creates a `zcode` command in `~/.local/bin`. Change the install directory with `ZCODE_DIST_HOME` and the command directory with `ZCODE_DIST_BIN_DIR`.

To debug a built package locally, extract and run it without uploading or installing:

```bash
zcode_version=$(node -p "require('./dist/zcode/latest.json').version")
mkdir -p dist/zcode/debug
tar -xzf "dist/zcode/releases/$zcode_version/zcode-$zcode_version.tar.gz" \
  -C dist/zcode/debug
# Start the TUI by default
node dist/zcode/debug/zcode/bin/zcode.mjs

# Start Web mode
node dist/zcode/debug/zcode/bin/zcode.mjs --web \
  --workspace "$PWD" --port 3030 --no-open
```

Open `http://127.0.0.1:3030` to verify the full path: one backend service hosting both the Web page and the agent. The port must be free; if `pnpm dev:web` is running, pick another `--port`.

## Repository Structure

| Directory                                            | Responsibility                                                              |
| ---------------------------------------------------- | --------------------------------------------------------------------------- |
| `packages/desktop`                                   | Electron Main, Host, Renderer, and desktop packaging                        |
| `packages/web`                                       | Web client                                                                  |
| `packages/server`                                    | HTTP / WebSocket service and remote connections                             |
| `packages/zcode-server-cli`                          | Standalone server startup and process management                            |
| `packages/ui`                                        | Shared React components, hooks, and Zustand state                           |
| `packages/services`                                  | Business services and persistence                                           |
| `packages/shared`, `packages/rpc`, `packages/client` | Shared protocol and types, RPC framework, agent client SDK                  |
| `packages/provider`, `packages/provider-node`        | Common provider capabilities and the Node implementation                    |
| `apps/zcode-cli`                                     | Agent CLI, TUI, runtime, and tools                                          |
| `scripts`, `config`, `third-party`                   | Build and maintenance scripts, built-in config, third-party notice material |

Rules for coding agents are in [AGENTS.md](AGENTS.md); UI design rules are in [DESIGN.md](DESIGN.md).

## License and Notices

Fungu is released under the [Apache License 2.0](LICENSE), like ZCode. Feature scope, execution and data risks, and third-party copyright are described in [NOTICE.md](NOTICE.md) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). "ZCode" is a product name owned by the upstream rights holders; Fungu is not an official ZCode product.
