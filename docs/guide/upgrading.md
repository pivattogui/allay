# Upgrading Allay

Allay is published as `ghcr.io/pivattogui/allay:<version>`, where the version is `MAJOR.MINOR.PATCH`. `latest` always points to the newest release. Each release is tagged `v<version>` and listed on the repository's [Releases](https://github.com/pivattogui/allay/releases) page with its changes, and this guide is versioned with it.

To see which version is running:

```bash
docker compose exec allay bin/allay version
```

## Before you upgrade

1. Read the release notes of every version between yours and the new one on the [Releases](https://github.com/pivattogui/allay/releases) page. Until 1.0.0, any release may change stored configuration.
2. Dump the database. A new version may migrate it, and older versions cannot read a migrated database:

   ```bash
   docker compose exec -T postgres pg_dump -U allay allay > allay-before-upgrade.sql
   ```

3. Stop your Minecraft servers from the panel. Replacing the container ends every Java process; Allay asks each running server to save and stop and gives it 30 seconds, and the supplied `compose.yaml` lets Docker wait 60 seconds for that. Stopping them yourself first lets you see each one finish, and a large world may need longer.

Minecraft worlds and backup archives live in the `allay_data` volume and are not touched by an upgrade.

## Upgrade

Set the new version in `.env` next to `compose.yaml`:

```dotenv
ALLAY_VERSION=1.1.0
```

Then pull and recreate the container:

```bash
docker compose pull
docker compose up -d
```

Allay runs its database migrations before it starts serving. Servers with **Auto-start on Launch** start again on their own; start the others from the panel.

If you track `latest` instead of a pinned version, the same two commands upgrade to the newest release. Pinning is safer: you decide when an upgrade happens, and you know which version to return to.

## Rolling back

If the new version fails, return to the old one with the database as it was before the upgrade. From the directory holding `compose.yaml`:

```bash
docker compose down
docker volume rm allay_postgres_data
docker compose up -d postgres
docker compose exec -T postgres psql -U allay allay < allay-before-upgrade.sql
```

Set `ALLAY_VERSION` back to the old version in `.env` and run `docker compose up -d`.

`docker volume rm` deletes the current database permanently; run it only with the dump at hand. Anything changed in the panel after the dump, such as new servers or settings, is lost. The `allay_data` volume is not touched, so a server created after the dump keeps its files there, but Allay no longer lists it.

## Updating compose.yaml

New releases may change `compose.yaml` or `.env.example`. Compare yours with the version in the release's tag, and download it again if it changed:

```bash
curl -fsSLO https://raw.githubusercontent.com/pivattogui/allay/v<version>/compose.yaml
```

Keep your settings in `.env` rather than in `compose.yaml`, so replacing the file does not lose them.
