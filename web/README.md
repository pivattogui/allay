# Allay frontend

React browser application. Production builds are copied into the backend release by the root `Dockerfile` and served by Phoenix from the same origin, so the app always calls relative `/api` and `/socket` paths.

Setup and development commands are documented in the [root README](../README.md#development). During `pnpm dev`, Vite proxies those paths to Phoenix on `http://localhost:4000`.

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` | Type-check and build the static bundle into `dist/` |
| `pnpm preview` | Preview the built bundle |
| `pnpm test` | Run frontend tests |
| `pnpm lint` | Run Biome lint and formatting checks |
