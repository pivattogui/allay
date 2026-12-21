# Allay backend

Phoenix API, Phoenix Channels, Oban jobs, and the Minecraft runtime orchestrator. In production it also serves the frontend build from `priv/static`.

Setup, development, and verification commands are documented in the [root README](../README.md#development); module boundaries are described in [`AGENTS.md`](../AGENTS.md).

The backend listens on `http://localhost:4000` and exposes:

- `/api/*` for the REST API;
- `/socket` for Phoenix Channels;
- `/health` for liveness checks;
- every other `GET` path as the single-page application.
