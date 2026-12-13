<img src="site/public/icons/icon.png" width="88" alt="" />

# Aleph

**One point of access to your Mac.**

Aleph is a menu bar app for macOS built with [Electrobun](https://electrobun.dev/) (Bun runtime) and React. It opens a global command palette (`⌘+Shift+Space`) that is extensible through plugins: each plugin is a provider that adds a new capability. It ships with 5 built-in plugins, including an embedded chat window for Claude Code, OpenAI Codex and Devin.

> When updating Aleph, quit the previous version before opening the new one. Your settings, conversations and Keychain credentials carry over.

🇧🇷 [Leia em Português](README.pt-BR.md)

[User guide](https://guichafy.github.io/aleph/docs/) · Search by initials in Local Search, use `⌘K` on a result for more actions, and manage local ranking in Configurações → Geral.

## Install

Requirements: macOS 14+ on Apple Silicon (arm64).

1. Download the latest `.zip` from [GitHub Releases](https://github.com/guichafy/aleph/releases) or the [project site](https://guichafy.github.io/aleph/).
2. Unzip it and drag the app into `/Applications`. On first launch, allow it in System Settings → Privacy & Security.
3. Press `⌘+Shift+Space`. The icon lives in the menu bar (there is no Dock icon).

In **Configurações → Claude Code → Preferências**, install the Claude Code CLI (`claude`) and sign in to Claude or configure an AWS Bedrock profile. The Codex plugin (off by default, enable it in **Configurações → Plugins**) needs the Codex CLI (`codex`) installed and signed in with ChatGPT or an API key; its settings can install it and open the login as well.

Devin is optional. Install the Devin CLI, run `devin auth login` and enable **Configurações → Plugins → Devin**. Use **Devin → Preferências → Verificar** to check the ACP connection. The local CLI sends messages to the Devin service. Your plan may incur usage charges.

## Quick start (development)

```bash
# Prerequisites: macOS (arm64), Bun, Xcode Command Line Tools
bun install
bun run dev:hmr
```

The first `bun install` needs network access: it runs `electrobun sync`, which downloads the Electrobun 2 toolchain (Hutch, checked against the release's SHA-256) into `~/.hutch` (about 110 MB) and projects the SDK into `.hutch/devkit/`. Typecheck, Vite and the tests resolve `electrobun/*` from there.

## Built-in plugins

| Plugin | Description |
|--------|-------------|
| **Local Search (Busca local)** | Search macOS apps, evaluate math expressions and open Google Chrome bookmarks. |
| **GitHub** | Search repositories, code, issues and users. Preview and clone projects or open them in VS Code. Includes custom filters, a qualifier builder and team repositories. |
| **Claude Code** | Chat with Claude in a dedicated window: streaming responses, persistent sessions, model picker, tool approval and MCP servers. Each conversation runs in its own isolated workspace. |
| **Codex** | Chat with OpenAI Codex in the same chat window, via the Codex SDK and your Codex CLI: persistent sessions, model and reasoning effort picker, live commands, file changes and plan. The Codex sandbox limits writes to the conversation workspace and offers a read-only mode. Opt-in. |
| **Devin** | Chat over ACP in `ask` mode without editing code. The folder and connection stay visible. Choose MCP servers before the first message. The selection stays fixed on resume. |

### Settings

Open **Configurações** and press `⌘F` to find a setting. Try `esforço` and press Enter to reach Codex reasoning effort, even with Codex disabled. Drag active plugins in **Plugins**, check the preview and select **Testar paleta**. In **Atalhos**, choose one of six shortcuts to open Aleph.

In **Busca local**, choose which sources and prefixes to use. Type `gh aleph` and press Enter to search GitHub. Use `sess deploy` to search conversation titles for enabled agents. To use `arq orçamento`, opt in under **Arquivos e pastas** and select Documents, Downloads or both. Aleph searches names in the Spotlight index.

Under **Configurações → GitHub → Repositórios**, choose the initial scope, clone folder and whether to open projects in Finder or Visual Studio Code. On a pull request result, press `⌘K` to prepare a review with an enabled agent. Edit the draft and send it when ready.

### GitHub repositories

Open **GitHub → Repositórios** and select **Conectar** to use your active GitHub CLI account on github.com. Open the account menu and select **Conta e token…** to switch sign-in methods or **Preferências de repositórios…** to change defaults. When you set an organization or list as the initial scope, Aleph saves your login with that preference on this Mac. You can search and clone public repositories without signing in.

1. Choose an organization, **Stars** or a star list under **Listas**. Type to filter and use ↑ and ↓ to preview each repository and its README.
2. Press `Enter` to choose a parent folder. The picker starts in your preferred folder if you set one. Check the destination and select **Clonar**. Cloning requires Git. Already have a clone? Select **Já tenho um clone** and choose its root folder. Aleph verifies the Git remote.
3. In **Locais**, press `Enter` to open a linked project in your chosen app (Visual Studio Code by default), even offline. Use `⌘K` to choose the other app or unlink the project without deleting files.

Disconnecting in Aleph leaves the CLI signed in and keeps local links. See the [GitHub plugin guide](https://guichafy.github.io/aleph/docs/#github) for account options, filters and shortcuts.

## Agent Skills and extensions

Claude and Codex use a compact AI Elements composer with one **Configurar** button: a resource summary opens the shared Skills, Plugins and MCP configuration modal. Choose resources before the first message or change an existing conversation between turns, preserving its history and workspace. Apply and Cancel control the conversation draft; saving defaults is a separate action for each agent. Explicit empty selections disable managed resources. Frozen revisions remain available after removing an installation; older sessions keep legacy behavior until explicitly configured.

In **Configurações → Claude Code or Codex**, manage dedicated **Skills / Extensões / MCP** pages with their own library and discovery views. Browse the public Anthropic Skills, Claude plugins and OpenAI plugins catalogs, add GitHub sources, inspect components before installation and enable only compatible components. Skill details show CLI ownership or the shared-library origin, with explicit installation/removal actions and a return to the list. Native CLI files stay managed by their harness. skills.sh opens as external discovery; installation uses public GitHub. Commands preserve arguments and dynamic expansion; supported agents delegate through the native runtime. Hooks require explicit authorization for the exact installed revision.

MCP registration is shared by all three agents and supports stdio and HTTP, masked Keychain credentials, explicit save and browser OAuth with refresh. Configured means available to select; it does not mean connected or tested. Codex may execute selected MCP tools without per-call confirmation. Claude retains its tool approval gate. Both retain the conversation workspace boundary. Executable hooks and dynamic commands read a protected backend package snapshot; writes belong in `PLUGIN_DATA`, inside the conversation.

Under **Configurações → Geral → Aparência**, choose **Sistema**, **Claro** or **Escuro** for the palette and settings. Chat always follows the macOS appearance. The palette uses native Liquid Glass on macOS 26+ and vibrancy fallback, respecting reduced transparency, contrast and motion preferences.

Runtime limits are reported per component: partial Claude builtin disabling blocks execution but may leave descriptions visible; Codex terminal-only commands are unavailable through `exec`; proprietary app/LSP/output-style features and unsupported hook semantics remain explicit incompatibilities. Enter starts a conversation, Shift+Enter inserts a line, and `/` discovers selected commands. Tab switches plugins from search; Shift+Tab and Tab from other controls keep the normal focus navigation. Left/Right changes the focused plugin tab, Up/Down navigates results and options, and Ctrl+Tab/Ctrl+Shift+Tab can switch plugins from any palette control. See the [Skills and extensions guide](docs/skills.md) for selection, OAuth, limits and persistence, and the [architecture decisions](docs/architecture/agent-extension-decisions.md) for implementation tradeoffs.

## Plugin system

See [SearchProvider and SearchResult](src/mainview/providers/types.ts) for the full interfaces, including partial results, cancellation and additional actions. The example below uses Aleph’s RPC to open the package page.

### Creating a plugin

```typescript
// src/mainview/providers/npm-provider.ts
import { Package } from "lucide-react";
import { rpc } from "./rpc";
import type { SearchProvider } from "./types";

export const npmProvider: SearchProvider = {
  id: "npm",
  label: "npm",
  icon: Package,
  placeholder: "Buscar pacotes npm...",

  async search(query, signal) {
    if (!query) return [];
    const res = await fetch(
      `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=10`,
      { signal },
    );
    if (!res.ok) throw new Error("Não foi possível buscar pacotes npm.");
    type PackageInfo = { name: string; description?: string; version: string };
    const data: { objects: { package: PackageInfo }[] } = await res.json();
    return data.objects.map((obj) => ({
      id: obj.package.name,
      title: obj.package.name,
      subtitle: obj.package.description,
      badge: obj.package.version,
      onSelect: () => rpc.request.openUrl({ url: `https://www.npmjs.com/package/${obj.package.name}` }),
    }));
  },
};
```

Register it in `src/mainview/providers/registry.ts`:

```typescript
import { npmProvider } from "./npm-provider";

export const PLUGIN_REGISTRY: Record<string, SearchProvider> = {
  // ... existing plugins
  npm: npmProvider,
};

export const PLUGIN_META: PluginMeta[] = [
  // ... existing entries
  { id: "npm", label: "npm", description: "Buscar pacotes npm", icon: npmProvider.icon },
];
```

UI labels and descriptions are in Portuguese (pt-BR), like the rest of the app.

### Plugin ideas

Looking for inspiration? Here are some plugins the community could build:

- **Jira / Linear**: issues, boards, sprint status
- **Slack**: channels, messages, people
- **AWS Console**: services, resources, CloudWatch
- **Docker**: containers, images, compose stacks
- **npm / PyPI**: package registry search
- **Homebrew**: formulae, casks
- **Kubernetes**: pods, deployments, services
- **CI/CD**: GitHub Actions, CircleCI run status
- **Bookmarks**: browser bookmarks search
- **Notes**: Apple Notes, Obsidian vault search

Don't see your tool? Build a plugin and open a PR.

## Architecture

| Process / view | Path | Role |
|----------------|------|------|
| **Main (Bun)** | `src/bun/` | System tray, windows, native FFI, global hotkey, agent session manager (Claude, Codex and Devin), proxy-aware fetch. |
| **Palette renderer** | `src/mainview/` | React command palette in a hidden BrowserWindow toggled by `⌘+Shift+Space`. |
| **Chat renderer** | `src/chatview/` | Separate React app for the agent chat window (Claude, Codex or Devin), created on first open. |

```
                       ┌───────────────────┐
                  RPC  │  Palette (React)  │
              ┌──────► │  cmdk, plugins    │
┌──────────────┐       └───────────────────┘
│  Main (Bun)   │
│  tray, FFI,   │       ┌───────────────────┐
│  Agents       │  RPC  │  Chat (React)     │
│  proxy, RPC   ├─────► │  AI Elements      │
└──────────────┘       └───────────────────┘
```

Each window gets its own Electrobun RPC instance (one transport per window) but shares the same handler set. See [AGENTS.md](AGENTS.md) for the detailed architecture, RPC reference and conventions. It is also the instruction file for AI coding agents working on this repo.

## Development

**Dev with HMR (recommended)**

```bash
bun run dev:hmr            # Vite (mainview + chatview) + Electrobun, all watching
```

**Build**

```bash
bun run build:native       # Compile Objective-C → liboverlay.dylib
bun run build:vite         # Build mainview (dist/) and chatview (dist-chat/)
bun run build:dev-bundle   # Dev .app bundle (needed for E2E)
bun run build:canary       # Production build (canary channel)
bun run build:release      # Production build (stable channel)
```

**Test**

```bash
bun run test               # Vitest: node + jsdom projects
bun run test:watch         # Vitest in watch mode
bun run test:coverage      # Coverage report (HTML in ./coverage/)
bun run test:e2e           # E2E (Appium Mac2; requires the dev bundle)
bun run test:integration   # Claude + Codex integration, against local API mocks (offline)
bun run test:integration:live  # Same, against the real services (uses your signed-in CLIs)
bun run screenshots        # Build dev bundle + run E2E + regenerate docs/screenshots/
bun run screenshots:chat   # Chat E2E (Claude + Codex against local mocks) + regenerate site/public/screenshots/chat-*.png
```

The E2E suite drives the real macOS app via Appium Mac2 and writes PNG screenshots to `docs/screenshots/`. Both the CI `e2e` job and the `screenshots` script build the dev bundle with `electrobun build --env=dev` before running.

Vitest runs two projects side by side:

- `node`: backend modules (`src/bun/**`, `src/chatview/lib/**`, `src/chatview/hooks/**`)
- `jsdom`: React UI (`src/mainview/**`, `src/chatview/components/**`, `src/lib/**`)

The agent integration tests (`test/integration/`) run one conversation per agent through the real session manager: create a file, run a command, then check that the agent remembers the conversation, including after switching agents. `test:integration` uses the real SDKs and CLIs bundled with them, talking to local mocks of the Anthropic and OpenAI APIs, so it needs no network or sign-in and runs in CI. `test:integration:live` runs the same scenario with the `claude` and `codex` CLIs installed and signed in on your machine (`claude /login`, `codex login`); an agent that is missing or signed out is skipped with a message. To run only one agent or pick models, set `ALEPH_IT_AGENTS=claude` (or `codex`), `ALEPH_IT_CLAUDE_MODEL=sonnet` or `ALEPH_IT_CODEX_MODEL=gpt-6-luna`, inline or in a `.env.test.local` file (git-ignored, loaded by `bun test`). Your Aleph settings and sessions are never touched: the tests use a temporary data folder. Full guide (in Portuguese): [docs/testing/integration-tests.md](docs/testing/integration-tests.md).

`screenshots:chat` (`test/e2e-chat/`) runs the same scenario through the real chat UI: the Bun request handlers, session manager, SDKs and bundled CLIs are real (against the local mocks), and the chat webview is built by Vite and driven by Playwright in Chromium, with a WebSocket in place of Electrobun's RPC. It checks the tool cards, the model shown, the context gauge and the context details, and writes the screenshots the site uses. It runs on any OS; install the browser once with `bunx playwright install chromium`.

**Lint and types**

```bash
bun run lint               # Biome check
bun run lint:fix           # Biome auto-fix
bun run typecheck          # tsc --noEmit
```

**Git hooks (lefthook)**

Lefthook installs automatically via `bun install` (the `prepare` script runs `lefthook install`). Every commit runs Biome on the staged files and Vitest on the tests affected by the change. To skip once: `LEFTHOOK=0 git commit …`.

**Landing page**

The project site lives in `site/` (Astro). Run it with `bun run dev:site`; it is deployed to GitHub Pages by `.github/workflows/site.yml`, which runs after the Release workflow and is the only publisher of `gh-pages` (site, release mirror and `latest.json` in one commit, then it waits until Pages serves that commit). To redeploy, run the Site workflow; do not re-run old "pages build and deployment" runs.

## Releases

CI runs on pull requests to `main`. After a merge, semantic-release uses Conventional Commits and the last Git tag to decide whether to publish. Git tags and [GitHub Releases](https://github.com/guichafy/aleph/releases) are the official version history. The stable build receives `ALEPH_RELEASE_VERSION` and publishes `aleph-<version>-macos-arm64.zip`. Local builds default to `0.0.0-dev`. The Site workflow mirrors the download on GitHub Pages automatically.

For each new version, review the commit and approve the `production` deployment. The [release workflow](.github/workflows/release.yml) signs the app with Developer ID on a separate runner, submits it to Apple for notarization and staples the ticket before packaging. Publication requires a valid signature, ticket, Gatekeeper assessment and bundled launcher tests.

## Contributing

### Report bugs

Open an issue with reproduction steps. Include your macOS version, Bun version and steps to reproduce.

### Suggest a plugin

Open an issue tagged `plugin-idea`. Describe the tool or service and what searches it would enable.

### Build a plugin

1. Implement the `SearchProvider` interface (see [Plugin system](#plugin-system) above)
2. Add your provider to `PLUGIN_REGISTRY` in `src/mainview/providers/registry.ts`
3. Add a `PluginMeta` entry with icon, label and description
4. Open a PR

### Code standards

- **Linter/formatter:** Biome; run `bun run lint:fix` before committing
- **Commits:** Conventional Commits (`feat(scope):`, `fix(scope):`)
- **UI labels:** Portuguese (pt-BR), e.g. "Abrir", "Sair", "Buscar"
- **Package manager:** Bun only (`bun install`, `bun run`)
- **Path alias:** `@/*` maps to `src/*`

### PR process

1. Fork the repo
2. Create a feature branch (`feat/my-plugin`)
3. Run `bun run lint:fix && bun run typecheck && bun run test`
4. Open a PR with a description of your changes

## License

Apache 2.0, see [LICENSE](LICENSE) for details.

---

In Jorge Luis Borges’s *The Aleph*, one point contains every point in the universe. On your Mac, [Aleph’s mark](docs/brand/tray-icon.md) is where apps, bookmarks and conversations meet.
