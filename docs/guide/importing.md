# Importing an existing world

You can bring a world, or a whole server, into Allay in three ways:

| Where it comes from | How |
|---|---|
| A backup made by Allay, of any server | **New server** › **From a backup** |
| A `.zip`, `.tar.gz` or `.tgz` from another host | **New server** › **Upload an archive** |
| The same kind of archive, into a server that already exists | **Backups** › **Import archive** on that server |

Archives can be up to 25 GiB. An uploaded archive waits for you to finish for 30 minutes; after that, upload it again.

## Preparing an archive

Stop the source server first so its world is fully saved, then compress either the world folder alone or the whole server directory. Allay accepts both, and an archive whose contents sit inside one top-level folder is read as if that folder were the root. macOS `__MACOSX` entries are ignored, and so are symbolic links inside `.tar.gz` archives.

## What Allay detects

After the upload, Allay lists the archive and describes it:

- **World only**: a world folder (`level.dat`, `region/` and so on), with or without `_nether` and `_the_end` folders.
- **Full server backup**: a world plus `server.properties`, other configs or plugins.
- **Mixed contents**: nothing it recognises well enough to suggest a choice; pick the files yourself.

You then choose what to bring over:

| Choice | Imports |
|---|---|
| World only | The world folders. Configs start fresh. |
| World and configs | Also `server.properties`, `bukkit.yml`, `spigot.yml`, Paper's configs and plugin configs. |
| Everything but JARs | Also plugins, the whitelist, operators and other files. |

JAR files at the root of the archive, such as the old `server.jar`, are never imported: Allay downloads the JAR for the software and version you pick. When importing into an existing server, **Choose manually** lets you pick individual paths instead.

If `server.properties` is imported, its `level-name` decides which world folder the server loads. Otherwise a world stored under another folder name is placed in the folder the server already loads (`world` by default).

## Creating a new server from an archive or backup

Pick the source under **Start from**, then the software and version. Choose **the version the world was last saved with, or a newer one**; Allay cannot read it from the archive. Backups taken by Allay record their version and fill it in, except backups made before Allay started recording it.

The remaining fields are the same as for a new world (see [Your first server](first-server.md#create-it)), except the world and gameplay settings: the server keeps the ones that come with the backup or archive, and you can change them in **Settings** afterwards.

## Importing into an existing server

Stop the server; Allay refuses to import into a running one. Then open **Backups**, choose **Import archive** and follow **Upload**, **Analyze**, **Review** and **Import**.

Before it changes anything, Allay takes a Pre-import backup. The imported world **replaces** the server's world folder rather than merging into it, so player data and chunks the archive lacks are gone afterwards. Only the world folders you selected are replaced: importing just the Nether leaves the Overworld and the End alone. If anything fails, Allay restores that backup.

## Moving between Paper and Vanilla

Paper keeps parts of a world where Vanilla does not read them: before Minecraft 26.1, the Nether and the End in separate `<world>_nether` and `<world>_the_end` folders; from 26.1, a few data files under the Overworld. When the target is a Vanilla server, Allay moves them to where Vanilla expects them, following [PaperMC's migration guide](https://docs.papermc.io/paper/migration/). A Paper server converts a Vanilla world by itself on its first start.

## After the import

Allay rewrites `enable-rcon`, `rcon.port` and `rcon.password` in any imported `server.properties`, because it controls the server through RCON. Start the server and check the console. A world saved by a newer version than the one you picked may fail to load or be damaged, so pick the version carefully; you can change it in **Settings** › **Version and Java** while the server is stopped.
