<div align="center">
  <img src="docs/assets/allay-mark.svg" alt="Allay logo" width="88" height="88">
  <h1>Allay</h1>
  <p><strong>A self-hosted control panel for Minecraft Java servers.</strong></p>

  <p>
    <a href="https://github.com/pivattogui/allay/releases/latest"><img src="https://img.shields.io/github/v/release/pivattogui/allay?color=0a0a0a&label=release" alt="Latest release"></a>
    <a href="https://github.com/pivattogui/allay/actions/workflows/ci.yml"><img src="https://github.com/pivattogui/allay/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <a href="https://github.com/pivattogui/allay/pkgs/container/allay"><img src="https://img.shields.io/badge/ghcr.io-amd64%20%7C%20arm64-0a0a0a?logo=docker&logoColor=white" alt="Container image for amd64 and arm64"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-0a0a0a" alt="License: AGPL-3.0"></a>
  </p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#features">Features</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#documentation">Documentation</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#development">Development</a>
  </p>
</div>

![Creating a server from the Cobblemon modpack, sped up: pick it on Modrinth, create it, and Allay installs it and starts it](docs/assets/plug-and-play.gif)

Allay runs Paper, Vanilla and modpack servers on your own machine and gives you one web panel for everything around them: a live console, real-time metrics, plugins from Modrinth, a file editor and scheduled backups. It replaces the usual mix of SSH sessions, `screen`, cron jobs and backup scripts, while your worlds, backups and server JARs stay on infrastructure you control.

## Quick start

All you need is Docker with Compose:

```bash
mkdir allay && cd allay
curl -fsSLO https://raw.githubusercontent.com/pivattogui/allay/main/compose.yaml
docker compose up -d
```

Open <http://localhost:8080>, create the administrator account, then create a server, accept the Minecraft EULA and press **Start**. Players connect to `<host>:25565`.

> [!TIP]
> Java comes inside the image. Allay ships Temurin 8, 17, 21 and 25 and checks which one a Minecraft version needs before provisioning it, so the host only needs Docker.

## Features

**Run servers**
- Paper or Vanilla at any release, starting from a new world, an Allay backup or a `.zip`/`.tar.gz` from another host.
- Modpacks from Modrinth or a `.mrpack` file, on Fabric, Forge or NeoForge: the loader, the mods and the pack's configuration install in the background while the console shows each step.
- World generation and gameplay settings (seed, level type, game mode, difficulty, whitelist) ready before the first start.
- Switch software or version later; the Nether, the End and custom-named worlds come along.

**Plugins**
- Search Modrinth for plugins that run on your Paper version and install them with the plugins they need.
- Enable, disable, update or remove each one; jars you uploaded yourself are recognised and updated too.

**Operate**
- Live console over WebSockets: follow the log and send commands as they run.
- CPU, memory, players and uptime as soon as the console opens.
- Start, stop, restart or force-kill, with readiness confirmed over RCON.
- Automatic restart after a crash and scheduled restarts in your time zone.

**Edit**
- File manager confined to each server's directory: upload, download, rename and delete.
- In-browser text editor with line numbers and change marks.
- `server.properties` as typed forms or raw text, plus memory, Java version, server icon and game rules.

**Backup**
- Backups on demand or on a schedule with retention; scheduled runs happen only after someone has played.
- Restore in place, download any archive, or create a new server from it.
- Imports are analyzed before they run; importing into an existing server takes a backup first and rolls back to it on failure.

**Self-host**
- One image for `linux/amd64` and `linux/arm64` with the API, the web app and the Java runtimes.
- Database migrations at startup, rate-limited sign-in and a CLI password reset.

## Screenshots

| Live console | Every server at a glance |
|---|---|
| ![Allay console for a running Paper server, with CPU, memory, players and uptime above the live log](docs/assets/console.webp) | ![Server list with three servers, their state, software, port, memory and uptime](docs/assets/servers.webp) |
| **Start from a modpack** | **Plugins from Modrinth** |
| ![New server form with the Modpack source chosen: Cobblemon Official Modpack 1.8.4 from Modrinth sets Fabric and Minecraft 1.21.1](docs/assets/create-server.webp) | ![Plugins of a Paper server: six jars from Modrinth, one disabled, LuckPerms offering an update](docs/assets/plugins.webp) |
| **Modpacks install in the background** | **Edit files in the browser** |
| ![Install steps for the Cobblemon modpack: the pack downloaded, 12 of 36 mods so far](docs/assets/modpack-install.webp) | ![File manager with server.properties open in the editor](docs/assets/file-editor.webp) |
| **Backup and restore** | **Configure without SSH** |
| ![Backups page with the automatic schedule and the archive list](docs/assets/backups.webp) | ![Server settings with identity, resources, version and automation sections](docs/assets/settings.webp) |

## Documentation

The [user guide](docs/guide/README.md) walks through everything after the quick start:

| Guide | Covers |
|---|---|
| [Installation](docs/guide/installation.md) | Requirements, configuration, reverse proxy, running without Compose |
| [Your first server](docs/guide/first-server.md) | Creating, starting and connecting; console, files and settings |
| [Plugins and modpacks](docs/guide/plugins-and-modpacks.md) | Plugins on Paper; servers created from modpacks |
| [Importing an existing world](docs/guide/importing.md) | Bringing a world or a whole server from another host |
| [Backups and restore](docs/guide/backups.md) | Manual and automatic backups, retention, restore |
| [Upgrading Allay](docs/guide/upgrading.md) | Moving to a new release and rolling back |
| [Troubleshooting](docs/guide/troubleshooting.md) | Java, ports, the browser origin, sign-in and startup |

### Configuration

Every setting is optional. Download `.env.example` as `.env` next to `compose.yaml`, edit it and run `docker compose up -d` again:

```bash
curl -fsSL https://raw.githubusercontent.com/pivattogui/allay/main/.env.example -o .env
```

| Variable | Default | Description |
|---|---|---|
| `ALLAY_VERSION` | `latest` | Image tag, such as `1.1.0`. Pin a version in production. |
| `ALLAY_HTTP_PORT` | `8080` | Host port for the panel. |
| `ALLAY_ORIGIN` | empty | Public URL behind a TLS-terminating reverse proxy, e.g. `https://allay.example`. |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | TCP port range published for Minecraft servers. |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone for scheduled restarts. |
| `ALLAY_TRUST_PROXY_HEADERS` | `false` | Trust `X-Real-IP` for sign-in throttling when Allay is reachable only through a trusted proxy. |

## How it works

Allay is an Elixir/Phoenix application that owns the Java processes and their files, and a React app that Phoenix serves from the same origin.

```mermaid
flowchart LR
  browser[Browser] -->|REST + WebSocket| phoenix

  subgraph node[Allay container]
    phoenix[Phoenix API and Channels] --> contexts[Domain contexts]
    oban[Oban schedules] --> contexts
    contexts --> runtime[One OTP tree per server]
    runtime --> java[Java server process]
    runtime -. logs, metrics, state .-> phoenix
    contexts --> files[(Data volume)]
  end

  contexts --> postgres[(PostgreSQL)]
  players[Minecraft clients] --> java
```

- Each running server gets its own OTP supervision tree: one process owns the Java port, one tails the log, one samples metrics, and a crash stays inside that tree.
- Operations on the same server are serialized by a fail-fast lock, so a backup never races a restart, while different servers run fully in parallel.
- Oban persists backup and restart schedules; Phoenix PubSub streams status, logs and metrics to the browser.

| Layer | Stack |
|---|---|
| Backend | Elixir 1.18, Phoenix 1.8, Ecto, Oban, OTP |
| Frontend | React 19, TypeScript, Vite, TanStack Query, Zustand, Tailwind CSS |
| Storage | PostgreSQL 17 and the local filesystem |
| Delivery | Docker, GitHub Actions, GitHub Container Registry |

## Development

Toolchain versions are pinned in [`.tool-versions`](.tool-versions) for asdf or mise, and Docker runs the development database:

```bash
make setup    # PostgreSQL from compose.dev.yaml, mix setup, pnpm install
make server   # Phoenix on http://localhost:4000
make web      # second terminal: Vite on http://localhost:5173
make check    # everything CI runs: mix check, pnpm lint, test and build
```

Open <http://localhost:5173>; Vite proxies `/api` and `/socket` to Phoenix, the same single-origin paths as production. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening an issue or pull request, and [`AGENTS.md`](AGENTS.md) for the architecture rules.

---

<sub>Allay is not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Studios.</sub>
