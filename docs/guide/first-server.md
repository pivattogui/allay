# Your first server

## Create it

Choose **New server** on the server list. The form asks for:

- **Start from**: **New world** (generated on the first start), **From a backup**, **Upload an archive** or **Modpack**. Backups and archives are covered in [Importing an existing world](importing.md), modpacks in [Plugins and modpacks](plugins-and-modpacks.md).
- **Software**: **Paper**, which runs plugins and is tuned for performance, or **Vanilla**, the unmodified official server. A modpack brings its own.
- **Version**: the list holds every Vanilla release, or the Paper versions with a stable build. The newest is listed first.
- **Name**: shown in the list and the console. You can rename the server later.

**Advanced settings** holds the rest, with defaults you can keep:

- **Resources**: the port, within the range set by `MC_PORT_MIN`/`MC_PORT_MAX`, and the minimum and maximum memory. The maximum cannot exceed the host's RAM.
- **World**: seed, world type and structures. These are used once, when the server generates its world on the first start.
- **Gameplay**: game mode, difficulty, max players, whitelist and the other options shown. You can change them later in **Settings**.

Tick the box that accepts the [Minecraft EULA](https://aka.ms/MinecraftEULA); Allay writes `eula=true` for you and does not create a server without it. Tick **Start the server once it is created** if you want it running straight away, then choose **Create server**.

Allay checks that a compatible Java is installed before it downloads anything. If none is, creation fails with a message naming the Java version required; see [Troubleshooting](troubleshooting.md#java).

## Start, stop and connect

Use **Start** on the server list or the server page. The server is shown as starting until Allay can reach it over RCON, which it configures on every server; then it is running. In your game client, add a server at `<host>:<port>`, where the port is the one shown in the list (`25565` by default).

On the server page, **Stop** saves the world and shuts the server down, and **Restart** stops and starts it again. If a server stops responding, the actions menu next to these buttons has **Force kill**, which ends the Java process without saving. The same menu has **Delete server**, which asks you to type the server's name and removes its files **and its backups**.

## Console

**Console** shows CPU, memory, players and uptime above the live log. Type a server command such as `say hello` in the **Command** field and choose **Send**; it runs as a console command, and its output appears in the log.

When a server crashes, the console shows the exit code and, when one was logged, the line naming the fatal error (an `OutOfMemoryError`, for example). **Open crash report** opens the `crash-reports` folder in **Files**, and **Raise memory** opens the memory settings.

## Files

**Files** browses the server's directory, and only that directory: paths and links that lead outside it are refused. You can upload, download, rename and delete files and folders.

Text and configuration files up to 1 MiB open in the editor, with line numbers, marks on changed lines and **Discard**. Files marked **Sensitive** (`server.jar`, `eula.txt`, `ops.json`, `whitelist.json` and the ban lists) can still be edited, but a mistake there can stop the server from starting or change who can join.

## Settings

**Settings** has one section per topic:

| Section | What it changes |
|---|---|
| Identity | Name, port and server icon. |
| Resources | Minimum and maximum memory, and extra JVM arguments. |
| Version and Java | Switch between Paper and Vanilla or change version, and pick the Java runtime. A modpack server shows its loader and Minecraft version instead. |
| Automation | Auto-start when Allay starts, automatic restart after a crash, and scheduled restarts. |
| Game rules | MOTD, max players, difficulty, game mode, view distance, spawn protection, PVP and hardcore. |
| server.properties | The whole file as raw text, comments included. |

Changes to memory, Java, JVM arguments and `server.properties` apply on the next start. Allay manages `enable-rcon`, `rcon.port` and `rcon.password` itself; they are hidden from both editors and rewritten before every start.

### Changing software or version

Stop the server, then use **Change Server Version** in **Version and Java**. Allay takes a backup first, so you can restore it if the new version fails. Choosing an older version than the current one asks you to confirm, because opening a world in an older version can corrupt it permanently. The Nether, the End and custom-named worlds are kept when you switch between Paper and Vanilla.

### Automatic and scheduled restarts

**Auto-restart on Crash** starts the server again after a crash. **Restart Attempt Limit** (0 to 10) is how many attempts Allay makes within 10 minutes before it gives up and leaves the server crashed.

**Scheduled Restart** offers daily, weekly and monthly presets, or a custom cron expression such as `0 6 * * *`. Times are in the zone set by `ALLAY_TIMEZONE`, which the section shows.
