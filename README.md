<div align="center">
  <img src="docs/assets/allay-mark.svg" alt="Allay logo" width="88" height="88">
  <h1>Allay</h1>
  <p><strong>A self-hosted control panel for Minecraft Java servers.</strong></p>
  <p>Run Paper and Vanilla servers on your own machine, with a live console, real-time metrics,<br>a file editor and scheduled backups. One Docker image, no configuration.</p>

  <p>
    <a href="https://github.com/pivattogui/allay/actions/workflows/ci.yml"><img src="https://github.com/pivattogui/allay/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <a href="https://github.com/pivattogui/allay/pkgs/container/allay"><img src="https://img.shields.io/badge/ghcr.io-amd64%20%7C%20arm64-0a0a0a?logo=docker&logoColor=white" alt="Container image for amd64 and arm64"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-0a0a0a" alt="License: AGPL-3.0"></a>
    <a href="https://github.com/pivattogui/allay/stargazers"><img src="https://img.shields.io/github/stars/pivattogui/allay?style=flat&color=0a0a0a" alt="GitHub stars"></a>
  </p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#features">Features</a> ·
    <a href="#screenshots">Screenshots</a> ·
    <a href="#configuration">Configuration</a> ·
    <a href="docs/guide/README.md">User guide</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#development">Development</a>
  </p>
</div>

![Allay console for a running Paper server, with CPU, memory, players and uptime above the live log](docs/assets/console.webp)

Allay replaces the usual mix of SSH sessions, `screen`, cron jobs and backup scripts with a single web panel. Your worlds, backups and server JARs stay on infrastructure you control; Allay only adds the panel around them.

> [!IMPORTANT]
> Allay is in active development and has not reached a stable release. Interfaces and stored configuration may change between versions, so pin an image tag in production.

## Quick start

All you need is Docker with Compose. Cloning the repository is not required:

```bash
mkdir allay && cd allay
curl -fsSLO https://raw.githubusercontent.com/pivattogui/allay/main/compose.yaml
docker compose up -d
```

Open <http://localhost:8080> and create the administrator account. Allay generates its own signing secret on first boot, and PostgreSQL plus all server data live in named volumes that survive `docker compose down`.

Create a server, accept the Minecraft EULA, press **Start**, and connect your game client to `<host>:25565`.

> [!TIP]
> The image ships Temurin 21 and 25, and Allay checks which Java a Minecraft version requires before it provisions anything. You don't need Java on the host.

The [user guide](docs/guide/README.md) covers the rest: your first server, importing a world from another host, backups, upgrading and troubleshooting.

## Features

**Servers**
- Create **Paper** or **Vanilla** servers from any release, starting from a new world, an existing Allay backup, or an uploaded `.zip`/`.tar.gz` from another host.
- Set world generation (seed, level type, structures) and gameplay (game mode, difficulty, max players, whitelist) before the first start.
- Switch software or version later. Downgrades require confirmation, and the Nether, the End and custom-named worlds survive the move between Paper and Vanilla.

**Operations**
- Start, stop, restart or force-kill from the list or the server page. Readiness is confirmed over RCON, not guessed from log output.
- Live console over WebSockets: follow the log and send commands as they run.
- CPU, memory, players and uptime readings as soon as the console opens.
- Automatic restart after a crash, with a retry limit, plus cron-style scheduled restarts in your time zone.

**Files and configuration**
- Browse, upload, download, rename and delete files, confined to the server's own directory.
- Edit text files in the browser with line numbers, change marks and discard.
- Edit `server.properties` through typed forms or as raw text, plus JVM memory, Java version, server icon and game rules.

**Backups**
- Back up on demand or on a schedule with retention, and skip scheduled backups when nobody has played since the last one.
- Restore in place, download any archive, or create a new server from it.
- Archives are analyzed before import: Allay detects the layout and suggests what to keep. Importing into an existing server takes a backup first and rolls back to it on failure.

**Self-hosting**
- One image for `linux/amd64` and `linux/arm64`: Phoenix API, web app and Java runtimes together, with database migrations run at startup.
- Session tokens stored in the database, rate-limited sign-in, and a CLI password reset.

## Screenshots

![Server list with three servers, their state, software, port, memory and uptime](docs/assets/servers.webp)

| Create a server | Edit files in the browser |
|---|---|
| ![New server form with new world, backup and archive sources](docs/assets/create-server.webp) | ![File manager with server.properties open in the editor](docs/assets/file-editor.webp) |
| **Back up and restore** | **Configure without SSH** |
| ![Backups page with the automatic schedule and the archive list](docs/assets/backups.webp) | ![Server settings with identity, resources, version and automation sections](docs/assets/settings.webp) |

## Configuration

Every setting is optional. To change one, download `.env.example` as `.env` next to `compose.yaml`, edit it and run `docker compose up -d` again:

```bash
curl -fsSL https://raw.githubusercontent.com/pivattogui/allay/main/.env.example -o .env
```

| Variable | Default | Description |
|---|---|---|
| `ALLAY_VERSION` | `latest` | Image tag: a released version such as `1.0.0`, or `latest` for the newest release. Pin a version in production. |
| `ALLAY_HTTP_PORT` | `8080` | Host port for the panel. |
| `ALLAY_ORIGIN` | empty | Public URL, needed only behind a TLS-terminating reverse proxy (e.g. `https://allay.example`). |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | TCP port range published for Minecraft servers. |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone for scheduled restarts. |
| `ALLAY_TRUST_PROXY_HEADERS` | `false` | Trust `X-Real-IP` for sign-in throttling. Enable only when Allay is reachable solely through a trusted proxy. |

> [!NOTE]
> PostgreSQL holds accounts, server settings and schedules; Minecraft backups don't include it. Back up the `postgres_data` volume separately if you need that state.

<details>
<summary><strong>Running the image without Compose</strong></summary>

`ghcr.io/pivattogui/allay` listens on port `4000` and needs only a PostgreSQL URL.

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | required | PostgreSQL connection URL. |
| `SECRET_KEY_BASE` | generated into `DATA_DIR` | Phoenix signing secret. |
| `ALLAY_ORIGIN` | unset | Public URL behind a TLS-terminating proxy. |
| `DATA_DIR` | `/app/data` | Servers, backups, imports, cached JARs and the generated secret. |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | Port range offered to new servers. |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone for scheduled restarts. |
| `ALLAY_TRUST_PROXY_HEADERS` | `false` | Trust `X-Real-IP` for sign-in throttling. Enable only when Allay is reachable solely through a trusted proxy. |
| `POOL_SIZE` | `10` | Database connection pool size. |
| `PORT` | `4000` | HTTP port. |

</details>

<details>
<summary><strong>Resetting a lost administrator password</strong></summary>

Change the password from the account menu while signed in. If it is lost, reset it from the host; every session is signed out:

```bash
docker compose exec allay bin/allay eval 'Allay.Release.reset_password("admin", "new-password")'
```

</details>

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

- Each running server gets its own OTP supervision tree: one process owns the Java port, one tails the log, one samples metrics. A crash stays inside that tree.
- Operations on the same server are serialized by a fail-fast lock, so a backup can't race a restart; different servers stay fully concurrent.
- The runtime receives a resolved spec and never reads the database, which keeps process management testable without PostgreSQL.
- Oban persists backup and restart schedules; Phoenix PubSub carries status, log and metric events to the browser.

| Layer | Stack |
|---|---|
| Backend | Elixir 1.18, Phoenix 1.8, Ecto, Oban, OTP |
| Frontend | React 19, TypeScript, Vite, TanStack Query, Zustand, Tailwind CSS |
| Storage | PostgreSQL 17 and the local filesystem |
| Delivery | Docker, GitHub Actions, GitHub Container Registry |

## Development

Toolchain versions (Erlang, Elixir, Node.js, pnpm and Java) are pinned in [`.tool-versions`](.tool-versions), which asdf and mise read directly. Docker runs the development database.

```bash
make setup    # PostgreSQL from compose.dev.yaml, mix setup, pnpm install
make server   # Phoenix on http://localhost:4000
make web      # second terminal: Vite on http://localhost:5173
```

Open <http://localhost:5173>. Vite proxies `/api` and `/socket` to Phoenix, so development uses the same single-origin paths as production. Optional backend settings are listed in [`server/.env.example`](server/.env.example).

```bash
make check    # mix check, pnpm lint, pnpm test, pnpm build (what CI runs)
make image    # build the release image locally
```

```text
allay/
├── server/           Phoenix API, persistence, jobs and the Minecraft runtime
├── web/              React app, served by Phoenix in production
├── Dockerfile        Single release image: web build, Phoenix release and Java
├── compose.yaml      Self-hosted installation
├── docs/guide/       User guide
└── compose.dev.yaml  PostgreSQL for local development
```

Architecture rules and conventions for contributors are in [`AGENTS.md`](AGENTS.md).

---

<sub>Allay is not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Studios.</sub>
