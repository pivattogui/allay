# Contributing to Allay

Thanks for your interest in Allay. Bug reports, documentation fixes and code changes are all welcome. Allay is maintained by one person, so reviews happen on a best-effort basis.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Asking questions and reporting problems

- **Questions and help with an installation**: start a thread in [Discussions](https://github.com/pivattogui/allay/discussions). Check the [user guide](docs/guide/README.md), especially [troubleshooting](docs/guide/troubleshooting.md), first.
- **Bugs**: open an issue with the [bug report form](https://github.com/pivattogui/allay/issues/new?template=bug_report.yml). Include the image tag and the relevant part of `docker compose logs allay`.
- **Feature ideas**: open an issue with the [feature request form](https://github.com/pivattogui/allay/issues/new?template=feature_request.yml). Describe the problem you want solved before the solution you have in mind.
- **Security vulnerabilities**: never in a public issue. Follow [SECURITY.md](SECURITY.md).

## Before you write code

For anything beyond a small fix, open an issue (or comment on an existing one) before starting, so the approach can be agreed on before you spend time on it. Pull requests that change behavior without prior discussion may be declined even when the code is fine.

Issues labeled [`good first issue`](https://github.com/pivattogui/allay/labels/good%20first%20issue) are scoped for a first contribution.

## Development setup

You need Docker (for the development database) and the toolchain pinned in [`.tool-versions`](.tool-versions): Erlang, Elixir, Node.js, pnpm, and Java for running Minecraft servers locally. [asdf](https://asdf-vm.com) and [mise](https://mise.jdx.dev) both read that file directly.

```bash
make setup    # PostgreSQL from compose.dev.yaml, mix setup, pnpm install
make server   # Phoenix on http://localhost:4000
make web      # second terminal: Vite on http://localhost:5173
```

Open <http://localhost:5173>. Vite proxies `/api` and `/socket` to Phoenix, so development uses the same single-origin paths as production.

[`AGENTS.md`](AGENTS.md) describes the architecture: the backend context boundaries, the per-server runtime supervision tree, persistence, authentication and how the release image is built. Read the section that covers the area you are changing before you start.

## Making a change

- Keep one logical change per pull request. Unrelated refactors make a change harder to review and to revert.
- Add or update tests for behavior you change: ExUnit in `server/`, Vitest in `web/`.
- Update the [user guide](docs/guide/README.md) and the README when you change something a user sees or configures.
- Commit `server/mix.lock` or `web/pnpm-lock.yaml` together with dependency changes.
- Change toolchain versions in `.tool-versions`, the matching `Dockerfile` arguments and the `packageManager` field in `web/package.json` together. CI fails when they diverge.
- Use English for code, comments, documentation and commit messages.

### Commit messages

Write a short summary line, then a body that explains **why** the change is needed: what was wrong or missing, and what the change does about it. The diff already shows what changed. `git log` has plenty of examples.

## Opening a pull request

Run every check CI runs before pushing:

```bash
make check    # mix check in server/, pnpm lint, pnpm test and pnpm build in web/
```

Then open the pull request against `main` and fill in the template. CI and an image build run on every pull request, and both must pass before a merge.

## License

Allay is licensed under the [GNU Affero General Public License v3.0](LICENSE). By submitting a contribution, you agree that it is licensed under the same terms.
