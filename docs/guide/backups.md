# Backups and restore

## What a backup contains

A backup is a `.tar.gz` of the server's whole directory: worlds, configs, plugins and mods. It leaves out:

- the root `server.jar`, which Allay downloads again when needed;
- `logs/`, unless **Include logs** is turned on in the automatic backup settings;
- everything kept in PostgreSQL: accounts, server settings and schedules. See [Backing up Allay itself](#backing-up-allay-itself).

Archives are stored in the `allay_data` volume under `/app/data/backups`.

Backing up a running server is safe. Allay pauses autosave, saves the world with `save-all flush`, waits until the server logs `Saved the game` (at most 120 seconds; after that the archive is taken anyway and a warning is logged), writes the archive and turns autosave back on.

## Manual backups

On **Backups**, choose **Back up now**. The list shows each backup's kind:

| Kind | Created by |
|---|---|
| Manual | **Back up now** |
| Scheduled | Automatic backups |
| Pre-import | Importing an archive into the server |
| Pre-migration | Changing the server's software or version |

## Automatic backups

New servers back up automatically every 60 minutes and keep the 10 newest scheduled backups. Change this with **Edit schedule**:

- **Interval (minutes)**: 5 to 1440. It counts from the last scheduled backup, not from the clock.
- **Scheduled backups to keep**: 1 to 100. Older scheduled backups are deleted after each new one. Manual, Pre-import and Pre-migration backups are never deleted by this; remove them yourself.
- **Include logs**: adds `logs/` to the archive.

A scheduled backup runs only when it is due **and** players are online, or someone joined since the last scheduled backup. An idle or stopped server does not fill the disk with identical archives. Allay keeps the record of who joined in memory, so after Allay itself restarts, the next scheduled backup waits until a player is online.

## Restore

Stop the server, then choose **Restore** on the backup. The server's whole directory is replaced by the archive. Files created since the backup are lost, so take a manual backup first if you might want them.

The server keeps its current `server.jar`. If the restore fails, Allay puts the previous directory back. Restoring a backup taken while the server ran Paper onto a server that now runs Vanilla moves the Nether and the End to where Vanilla reads them.

To restore a backup into a separate server instead, for example to inspect an old world, create a new server from it: see [Importing an existing world](importing.md).

## Downloading and deleting

The download button saves the archive to your computer, and the actions menu deletes it.

Deleting a server also deletes all of its backups. Download the ones you want to keep before deleting the server.

## Backing up Allay itself

Minecraft backups do not include the database. To keep accounts, server settings and schedules, dump PostgreSQL from the directory holding `compose.yaml`:

```bash
docker compose exec -T postgres pg_dump -U allay allay > allay-$(date +%F).sql
```

To copy everything, including every world and archive, stop the stack and back up both named volumes (`allay_data` and `postgres_data`) with your usual volume backup tool.
