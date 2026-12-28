# AGENTS.md

This file provides repository-specific guidance for automated coding agents.

## Project overview

Allay is a self-hosted Minecraft server management platform. The Phoenix backend manages Java processes and local server files and persists configuration in PostgreSQL. The React frontend consumes its REST API and Phoenix Channels from the same origin: the release image bundles the frontend build and Phoenix serves it.

The supported production topology is a single Allay application node. Runtime ownership, process registries, logs, metrics, and filesystem access are node-local.

## Projects

| Path | Stack | Port | Purpose |
|---|---|---:|---|
| `server/` | Elixir 1.18, Phoenix 1.8, Ecto, Oban | 4000 | API, Channels, jobs, and OTP orchestration |
| `web/` | React 19, Vite, TanStack Query, Zustand | 5173 | Browser application, served by Phoenix in production |
| `landing/` | Static HTML and CSS | 8090 | Project landing page, published to GitHub Pages by `.github/workflows/landing.yml`; not part of the release image |

## Development commands

Toolchain versions live in the root `.tool-versions` (Erlang, Elixir, Node.js, pnpm, and Java for running Minecraft locally). CI fails when the `Dockerfile` arguments or the `packageManager` field in `web/package.json` diverge from it.

The root `Makefile` wraps the common workflows:

```bash
make setup    # start PostgreSQL (compose.dev.yaml), mix setup, pnpm install
make server   # Phoenix on :4000
make web      # Vite on :5173, proxying /api and /socket to :4000
make landing  # the static landing page on :8090
make check    # every validation CI runs
make image    # build the release image locally
```

Underlying commands, when working inside one project:

| Project | Commands |
|---|---|
| `server/` | `mix test`, `mix check`, `mix ecto.migrate` |
| `web/` | `pnpm lint`, `pnpm test`, `pnpm build` |

## Backend boundaries

| Module area | Responsibility |
|---|---|
| `Allay.Accounts` | users, API tokens, and request scopes |
| `Allay.Servers` | server configuration, lifecycle, files, and import use cases |
| `Allay.Servers.*` | internal implementations for provisioning, files, imports, and scheduling |
| `Allay.Runtime` | public API for node-local Minecraft runtime processes |
| `Allay.Runtime.*` | per-server supervision tree, Java Port ownership, logs, and metrics |
| `Allay.Backups` | backup persistence, archive, retention, and restore |
| `Allay.Minecraft.*` | version APIs, JAR cache, mod loader installers, the Modrinth client, `.mrpack` reading, properties, Java discovery, and RCON |
| `AllayWeb.*` | HTTP and Channel transport boundary only |

The runtime receives a resolved `%Allay.Runtime.Spec{}` and must not read from Ecto directly. Server file and import use cases enter through `Allay.Servers`; their implementation modules remain behind that public context boundary.

Mutating operations for the same server are serialized by `Allay.Servers.OperationLock`, a node-local, fail-fast, reentrant lock backed by a unique OTP Registry. Operations for different servers remain concurrent.

## Runtime model

`Allay.Runtime.Supervisor` owns a unique Registry and a DynamicSupervisor. Each active Minecraft server has an `InstanceSupervisor` containing:

- `ServerRuntime`, the Java Port owner and lifecycle state machine;
- `LogWatcher`, which tails `logs/latest.log`;
- `MetricsSampler`, started temporarily after the runtime reaches `running`.

Runtime states are:

```text
stopped -> starting -> running -> stopping -> stopped
                    \-> crashed
```

Readiness is determined by an RCON handshake. Runtime events are broadcast through Phoenix PubSub and serialized by `AllayWeb.ServerChannel`.

## Persistence and jobs

- Ecto schemas persist users, tokens, servers, backup configurations, and backups.
- Oban persists scheduled backup and restart jobs.
- Application data is stored under `DATA_DIR` in `servers/`, `backups/`, `imports/`, `jars/`, and `modpacks/`, which keeps a modpack's file until its install succeeds.
- PostgreSQL is not included in application-level Minecraft backups.

## Authentication

REST routes use `AllayWeb.Plugs.ApiAuth`, which resolves a database-backed bearer token into `%Allay.Accounts.Scope{}`. `AllayWeb.UserSocket` validates the same token during connection and assigns the scope used to authorize server channels.

## Production

The root `Dockerfile` builds the frontend, copies `web/dist` into the release's `priv/static`, assembles the Phoenix release, and installs Temurin 8, 17, 21 and 25. Phoenix serves the bundle through `Plug.Static` and falls back to `index.html` through `AllayWeb.SPAController`, so production is single-origin and needs no CORS. The image runs Ecto migrations before starting and requires only `DATABASE_URL`; `SECRET_KEY_BASE` is generated into `DATA_DIR` on first boot when unset.

`compose.yaml` is the supported installation: PostgreSQL plus the `ghcr.io/pivattogui/allay` image, with no required configuration. `ALLAY_ORIGIN` is needed only behind a TLS-terminating proxy, where Phoenix cannot infer the browser origin for the WebSocket origin check.

## Required verification

Before considering a change complete, run:

```bash
make check
```

It runs `mix check` in `server` and `pnpm lint`, `pnpm test`, and `pnpm build` in `web`. The CI workflow runs these validations plus Compose and toolchain consistency checks on every push to `main` and every pull request. The image check workflow builds the image on the same events without publishing it.

## Releasing

Images are published only by hand, never by a push to `main`. Run the `Release image` workflow from the GitHub Actions tab on `main` with a `MAJOR.MINOR.PATCH` version, or `gh workflow run release.yml -f version=1.0.0`. It rejects a malformed or already released version, runs the CI checks, publishes `ghcr.io/pivattogui/allay:<version>` and moves `latest` to it for `linux/amd64` and `linux/arm64`, then tags the commit `v<version>` and publishes a GitHub release for that tag with generated notes.

The version exists only in that input: the workflow passes it to the `Dockerfile` as `APP_VERSION`, which `server/mix.exs` reads, so no file is bumped before a release. Local builds report `0.0.0-dev`.

## Dependency and repository rules

- Commit `mix.lock` with backend dependency changes.
- Commit `web/pnpm-lock.yaml` with frontend dependency changes.
- Keep Node.js tooling inside `web/`; do not add a root package or pnpm workspace.
- Keep `landing/` free of build tooling and dependencies. Its colours, fonts and motion values mirror `web/src/index.css` and `web/src/components/ui`, and its screenshots are copies of `docs/assets/`; refresh them together.
- Change toolchain versions in `.tool-versions`, the matching `Dockerfile` arguments, and `packageManager` together.
- Keep generated frontend `dist/`, `server/priv/static/`, and local backend `_build/`, `deps/`, and PLTs out of commits.
- Use English for code, identifiers, comments, documentation, and commit messages.
