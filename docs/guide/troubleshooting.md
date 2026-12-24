# Troubleshooting

Allay's own log is the first place to look:

```bash
docker compose logs -f allay
```

A Minecraft server's log is in its **Console**, and older logs and crash reports are in **Files** under `logs/` and `crash-reports/`.

## Java

The image ships Temurin 8, 17, 21 and 25. For each server, Allay reads the Java version that Mojang lists for that Minecraft version and uses that exact major if installed, or otherwise the nearest newer one, so every version runs on the Java it was built for; only versions that ask for Java 16 run on 17. Modded servers run on the Java of their Minecraft version too.

| Message | Cause | Fix |
|---|---|---|
| `Server <type>/<version> requires Java N, but only [...] are installed` | No installed Java is N or newer. | Pick another version, or use a custom Java path (below). |
| A failure while looking up the Java version (HTTP 502) | Allay could not reach Mojang's version metadata. | Check that the container has DNS and outbound HTTPS. |
| `UnsupportedClassVersionError` in the console | The server or a plugin needs a newer Java than the one selected. | Choose a newer runtime in **Version and Java**. |

**Settings** › **Version and Java** lists the runtimes Allay detected; **Refresh** detects them again. You can also enter a path to another `java` executable, but it must exist inside the container, for example on a volume you mount yourself.

## Ports

**The container does not start: "port is already allocated".** Another program on the host uses the panel port (`8080`) or a port in the Minecraft range. Change `ALLAY_HTTP_PORT`, `MC_PORT_MIN` or `MC_PORT_MAX` in `.env`.

**"out of configured range" when creating or editing a server.** A server's port must lie within `MC_PORT_MIN`..`MC_PORT_MAX`. Widen the range in `.env` and run `docker compose up -d`.

**"Port already in use by another server".** Each Allay server needs its own port. Pick a free one in **Settings** › **Identity**.

**Players cannot connect.**

- Use the port shown in the server list, and change it in **Settings** › **Identity**, not by editing `server-port` in `server.properties`: Compose only publishes the configured range.
- From outside your network, forward the port on your router and allow it in the host's firewall.
- Check that the server is shown as running, not starting.

## The console does not connect

The page loads, but the live log, readings and state never update, and the console shows **Disconnected**. Live updates use a WebSocket on `/socket`, and Allay accepts it only from the origin the browser is on.

- **Behind a reverse proxy with HTTPS**: set `ALLAY_ORIGIN` to the exact public URL, such as `https://allay.example`, without a path, and run `docker compose up -d`.
- **The proxy does not forward WebSockets**: enable WebSocket (HTTP Upgrade) forwarding for `/socket` in the proxy.
- **Opening the panel under a different address** from `ALLAY_ORIGIN`, such as the LAN IP, is rejected while `ALLAY_ORIGIN` is set. Use the public URL.

## Signing in

**"Too many failed attempts; try again in N seconds" (HTTP 429).** After 10 failed sign-ins from one address in 15 minutes, Allay refuses more until the window ends. Behind a reverse proxy every visitor shares the proxy's address; see [Sign-in throttling behind a proxy](installation.md#sign-in-throttling-behind-a-proxy). Restarting the container also clears the count.

**You are signed out unexpectedly.** Sign-ins last 30 days. Changing the password signs out every other session, and a password reset signs out all of them.

### Lost administrator password

Reset it from the host; every session is signed out:

```bash
docker compose exec allay bin/allay eval 'Allay.Release.reset_password("admin", "new-password")'
```

Replace `admin` with your username.

## The server does not start

**It stays "starting" and then stops.** Allay waits until it can reach the server over RCON. It gives up after 120 seconds without any new log line, or after 30 minutes in total, and ends the process. Read the console for the last lines before it stopped. A first start that generates a large world or downloads libraries can take several minutes, which is fine as long as the log keeps moving.

**RCON settings.** Allay sets `enable-rcon`, `rcon.port` and `rcon.password` before every start; editing them has no effect. The RCON port is the server port plus 10000 inside the container and is not published.

**It crashes with `OutOfMemoryError`.** Raise the maximum memory in **Settings** › **Resources**. The maximum cannot exceed the host's RAM, or the container's memory limit when one is set.

**It crashes again and again.** With **Auto-restart on Crash** on, Allay retries up to **Restart Attempt Limit** times within 10 minutes and then leaves the server crashed. Fix the cause shown in the console before starting it again.

## "Another operation is already in progress"

Allay runs one change at a time per server: start, stop, restart, backup, restore, import or version change. Wait for the current one to finish, then try again. Different servers are not affected by each other.

## Database

**The `allay` container restarts in a loop.** Check its log. A database connection error usually means PostgreSQL is not ready or `DATABASE_URL` was changed; with the supplied `compose.yaml`, `docker compose up -d` waits for PostgreSQL to report healthy first.

## Reporting a bug

Open an issue at <https://github.com/pivattogui/allay/issues> with the Allay version (`docker compose exec allay bin/allay version`), what you did, and the relevant lines from `docker compose logs allay`. Report security problems privately, as described in [`SECURITY.md`](../../SECURITY.md).
