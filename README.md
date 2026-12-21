<div align="center">
  <img src="docs/readme/assets/allay-mark.svg" alt="Allay logo" width="88" height="88">
  <h1>Allay</h1>
  <p><strong>Self-hosted Minecraft server management, built for control.</strong></p>
  <p>Run, observe, configure, and protect Minecraft Java servers from one focused control panel.</p>

  <p>
    <a href="https://github.com/pivattogui/allay/actions/workflows/ci.yml"><img src="https://github.com/pivattogui/allay/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-2563eb.svg" alt="License: AGPL-3.0"></a>
    <img src="https://img.shields.io/badge/Elixir-1.18-4B275F.svg" alt="Elixir 1.18">
    <img src="https://img.shields.io/badge/React-19-149ECA.svg" alt="React 19">
    <img src="https://img.shields.io/badge/status-active%20development-f59e0b.svg" alt="Status: active development">
  </p>
</div>

![Allay orchestration hero](docs/readme/assets/hero.webp)

> [!IMPORTANT]
> Allay is under active development. Interfaces, deployment requirements, and persisted configuration may change before the first stable release.

## Why Allay

Minecraft administration often means combining shell sessions, process managers, file tools, backup scripts, and monitoring. Allay brings those responsibilities together while keeping the server and its data on infrastructure you control.

It is designed for a **single Allay application node** and ships as one image. The Phoenix backend owns the local Java processes and filesystem and serves the React frontend, which communicates through REST and Phoenix Channels.

![Allay server overview showing running, stopped, and starting servers](docs/readme/assets/servers-overview.webp)

## Features

- **Server lifecycle** — provision, start, stop, kill, migrate, and remove Vanilla or Paper servers.
- **Live operations** — stream console logs, send commands, and inspect CPU, memory, and player metrics in real time.
- **File management** — browse, edit, upload, download, rename, and remove files within a sandboxed server directory.
- **Backups and restore** — create, download, restore, and retain manual or scheduled archives.
- **Safe imports** — analyze uploaded archives, review detected content, and create a pre-import backup before extraction.
- **Configuration** — manage JVM resources, Java versions, restart behavior, schedules, server metadata, and `server.properties`.
- **Authentication** — protect both REST requests and server channels with database-backed bearer tokens.
- **Runtime resilience** — supervise each Minecraft process through an isolated OTP subtree with readiness determined by RCON.

## Product tour

### Live console and metrics

Follow startup output, server activity, resource usage, and connected players without leaving the control panel.

![Allay live console with CPU, memory, player metrics, and server logs](docs/readme/assets/server-console.webp)

### Files and configuration

Inspect the server directory and edit supported configuration files from the browser. Filesystem operations are constrained to each server's managed root.

![Allay file manager editing server.properties](docs/readme/assets/file-manager.webp)

## Engineering highlights

- A Phoenix 1.8 API provides explicit context boundaries for accounts, servers, backups, Minecraft integration, and runtime orchestration.
- Each active server runs under its own OTP supervision tree; `ServerRuntime` owns the Java port while dedicated processes watch logs and sample metrics.
- Per-server mutations are serialized with a fail-fast, reentrant operation lock while different servers remain concurrent.
- Runtime state never depends directly on Ecto: persisted configuration is resolved into an `Allay.Runtime.Spec` before reaching the process layer.
- Oban persists restart and backup schedules, while Phoenix PubSub carries node-local status, log, and metric events to Channels.
- Path validation, streamed uploads, archive analysis, pre-import backups, and short-lived download tickets keep file operations behind the server context boundary.

## Architecture

```mermaid
flowchart LR
  browser[Administrator browser]
  players[Minecraft clients]

  subgraph frontend[React application]
    ui[Pages and components]
    query[TanStack Query]
    channel[Phoenix socket client]
    ui --> query
    ui --> channel
  end

  subgraph node[Single Allay application node]
    api[Phoenix REST API]
    sockets[Phoenix Channels]
    contexts[Application contexts]
    jobs[Oban workers]
    runtime[Per-server OTP trees]
    files[(Managed data directory)]
    java[Java server processes]

    api --> contexts
    sockets --> contexts
    contexts --> runtime
    jobs --> contexts
    contexts --> files
    runtime --> java
    runtime -. logs, metrics, status .-> sockets
  end

  postgres[(PostgreSQL)]

  browser --> frontend
  query --> api
  channel --> sockets
  contexts --> postgres
  jobs --> postgres
  players --> java
```

The runtime registry, process ownership, live events, metrics, and filesystem access are node-local. PostgreSQL stores users, tokens, server configuration, backup metadata, and Oban jobs; it is not included in Minecraft backups.

## Technology

| Area | Stack | Responsibility |
|---|---|---|
| Backend | Elixir 1.18, Phoenix 1.8, Ecto | REST API, authentication, persistence, and domain boundaries |
| Runtime | OTP, Erlang Ports, RCON, Phoenix PubSub | Java process ownership, lifecycle, readiness, logs, and metrics |
| Jobs | Oban | Durable backup and restart schedules |
| Frontend | React 19, TypeScript, Vite | Browser application served by Phoenix |
| Client state | TanStack Query, Zustand, Phoenix Channels | Server state, authentication, and live events |
| Storage | PostgreSQL 17 and local filesystem | Configuration, jobs, server files, JARs, imports, and backups |
| Delivery | Docker, GitHub Actions, GHCR | Multi-architecture image and continuous verification |

## Getting started

### Run with Docker Compose

The stack needs only `compose.yaml`; cloning the repository is not required:

```bash
mkdir allay && cd allay
curl -fsSLO https://raw.githubusercontent.com/pivattogui/allay/main/compose.yaml
docker compose up -d
```

Open `http://localhost:8080` and create the initial administrator account. No configuration is required: Allay generates its signing secret on first boot, and PostgreSQL and application data persist in named volumes when the stack is stopped.

Every setting is optional. To change one, download `.env.example` as `.env` next to `compose.yaml` and edit it:

```bash
curl -fsSL https://raw.githubusercontent.com/pivattogui/allay/main/.env.example -o .env
```

| Variable | Default | Description |
|---|---|---|
| `ALLAY_VERSION` | `latest` | Image tag; pin a release in production |
| `ALLAY_HTTP_PORT` | `8080` | Host port for the control panel |
| `ALLAY_ORIGIN` | Empty | Public browser origin; required only behind a TLS-terminating reverse proxy (e.g. `https://allay.example`) |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | Host TCP ports published for managed Minecraft servers |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone used to evaluate scheduled restarts |

Stop the stack without deleting its data:

```bash
docker compose down
```

To change the administrator password, use **Change password** in the sidebar. If the password is lost, reset it from the host; every session is signed out:

```bash
docker compose exec allay bin/allay eval 'Allay.Release.reset_password("admin", "new-password")'
```

### Image reference

`ghcr.io/pivattogui/allay` contains the Phoenix release, the frontend build, and Temurin 21 and 25. It runs database migrations before starting and listens on port `4000`. When running it without Compose, these environment variables apply:

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | Required | PostgreSQL connection URL |
| `SECRET_KEY_BASE` | Generated into `DATA_DIR` | Phoenix signing secret |
| `ALLAY_ORIGIN` | Unset | Public browser origin, needed behind a TLS-terminating proxy |
| `DATA_DIR` | `/app/data` | Root for servers, backups, imports, cached JARs, and the generated secret |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | Allocatable Minecraft TCP port range |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone for scheduled restarts |
| `ALLAY_TRUST_PROXY_HEADERS` | `false` | Use `X-Real-IP` as the client address for login throttling; enable only when Allay is reachable solely through a trusted proxy |
| `POOL_SIZE` | `10` | Ecto connection pool size |
| `PORT` | `4000` | HTTP port |

## Development

### Requirements

- Erlang/OTP, Elixir, Node.js, pnpm, and Java as pinned in [`.tool-versions`](.tool-versions); asdf and mise read it directly
- Docker, for the development PostgreSQL

### Run locally

```bash
make setup    # PostgreSQL from compose.dev.yaml, mix setup, pnpm install
make server   # Phoenix on http://localhost:4000
make web      # in a second terminal: Vite on http://localhost:5173
```

Open `http://localhost:5173` and create the initial administrator account. Vite proxies `/api` and `/socket` to Phoenix, so development uses the same single-origin paths as production. Optional backend settings for native development are listed in [`server/.env.example`](server/.env.example).

### Verify

```bash
make check    # mix check, pnpm lint, pnpm test, pnpm build
make image    # build the release image locally
```

Backend changes must preserve the public context boundaries described in `AGENTS.md`.

## Repository structure

```text
allay/
├── server/           Phoenix API, persistence, jobs, and Minecraft runtime
├── web/              React browser application
├── Dockerfile        Single release image (frontend build + Phoenix release + Java)
├── compose.yaml      Self-hosted installation
├── compose.dev.yaml  PostgreSQL for local development
├── Makefile          Development shortcuts
└── .tool-versions    Toolchain versions shared by development, CI, and the image
```

## Contributing

Issues and focused pull requests are welcome. Before submitting a change:

1. Keep code, identifiers, comments, documentation, and commit messages in English.
2. Add or update tests for changed behavior.
3. Run the complete verification commands above.
4. Describe the motivation and operational impact of the change.

## License

Allay is available under the [GNU Affero General Public License v3.0](LICENSE).
