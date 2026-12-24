# Plugins and modpacks

## Plugins on Paper

Paper servers have a **Plugins** section in the server sidebar.

**Add plugins** searches [Modrinth](https://modrinth.com) for plugins that run on the server's Paper version: plugins made for Paper, Spigot or Bukkit. **Install** adds the newest release for that version, together with any plugins it requires that the server does not have yet. Installing a plugin that is already there replaces its jar. **Upload .jar** puts a jar of your own in `plugins/`.

The list shows every jar in `plugins/`, with the name and version read from the jar itself. Allay also looks each jar up on Modrinth by its content, so a jar you uploaded yourself shows where it came from and is offered updates like any other.

| Action | What it does |
|---|---|
| Enabled switch | Turning it off renames the jar to `.jar.disabled`, which Paper skips. Turning it on restores the name. |
| **Update to …** | Downloads the newer version, and any plugin it newly requires, and replaces the jar. A disabled plugin stays disabled. |
| **Remove** | Deletes the jar. The plugin's folder in `plugins/` stays, so its settings return if you install it again. |

Every download is checked against the hash Modrinth publishes before it reaches `plugins/`. Paper loads plugins when it starts, so while the server is running a **Restart now** prompt appears after a change.

## Modpack servers

Choose **New server**, then **Modpack** under **Start from**:

- **Modrinth** lists modpacks that run on a dedicated server. Search, choose a pack, then a version; the newest release is selected for you.
- **Upload a .mrpack** takes a Modrinth modpack file, for example one exported from your launcher.

The modpack decides the software and the Minecraft version: Fabric, Forge or NeoForge, on the version the pack was built for. Allay suggests 2 to 6 GB of memory for a modpack, within what the host has; most packs want 4 to 8 GB.

After **Create server**, the server appears at once and installs in the background, and its console shows each step: downloading the pack, its configuration, its mods, the loader and `server.properties`. You can leave the page while it works. If **Start the server once it is created** was ticked, the server starts as soon as the install finishes.

An install brings in the files the pack marks for a dedicated server, so client-only mods are left out, then the pack's `overrides/` and `server-overrides/`, and finally the loader. Downloads come only from the hosts Modrinth allows and are checked against their published hashes, and files that would land outside the server's folder are refused.

If an install fails, the console says why and offers **Try again**, which reuses the pack already downloaded, and **Delete server**. An install interrupted by a restart of Allay shows as failed, ready to try again.

**Settings → Version and Java** shows the loader and Minecraft version. A modpack server keeps both, since its mods are built for them. Each loader runs on the Java its Minecraft version requires; the image ships Temurin 8, 17, 21 and 25.
