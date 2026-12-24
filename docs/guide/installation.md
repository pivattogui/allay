# Installation

## Requirements

- Docker with the Compose plugin, on a `linux/amd64` or `linux/arm64` host.
- Enough memory for the Minecraft servers you plan to run. Each server can grow up to its configured maximum memory, and Allay caps that setting at the host's RAM, or at the container's memory limit when one is set.
- Outbound HTTPS to Mojang and PaperMC, from which Allay downloads version lists and server JARs. Plugins and modpacks also need `api.modrinth.com` and `cdn.modrinth.com`, plus `github.com`, `raw.githubusercontent.com` and `gitlab.com` for packs that list files hosted there. A modpack install reaches its loader's host, `meta.fabricmc.net`, `maven.minecraftforge.net` or `maven.neoforged.net`, and the Forge and NeoForge installers download further libraries while they run.

You don't need Java on the host: the image ships Temurin 8, 17, 21 and 25.

## Install with Compose

Download `compose.yaml` into an empty directory and start it:

```bash
mkdir allay && cd allay
curl -fsSLO https://raw.githubusercontent.com/pivattogui/allay/main/compose.yaml
docker compose up -d
```

The stack has two services: `postgres` (PostgreSQL 17) and `allay` (the panel, its API and the Minecraft processes). Data lives in two named volumes:

| Volume | Contents |
|---|---|
| `allay_data` | Server directories, backup archives, staged imports, cached JARs and the generated signing secret, under `/app/data` |
| `postgres_data` | Accounts, sessions, server settings and schedules |

Both survive `docker compose down`. `docker compose down -v` deletes them, including every world and backup.

## First sign-in

Open `http://<host>:8080`. On the first visit Allay asks you to create the administrator account; there is only one account. A sign-in lasts 30 days in that browser, or until you choose **Sign out**.

To change the password, open the account menu at the bottom of the sidebar and choose **Change password**. Your other sessions are signed out. To reset a lost password, see [Troubleshooting](troubleshooting.md#lost-administrator-password).

## Configuration

Every setting is optional. Download `.env.example` as `.env` next to `compose.yaml`, edit it, and run `docker compose up -d` again to apply it:

```bash
curl -fsSL https://raw.githubusercontent.com/pivattogui/allay/main/.env.example -o .env
```

| Variable | Default | Purpose |
|---|---|---|
| `ALLAY_VERSION` | `latest` | Image tag to run. Pin a release such as `1.0.0` and change it on purpose when you upgrade. |
| `ALLAY_HTTP_PORT` | `8080` | Host port for the panel. |
| `ALLAY_ORIGIN` | empty | Public URL of the panel, needed only behind a TLS-terminating reverse proxy. |
| `MC_PORT_MIN` / `MC_PORT_MAX` | `25565` / `25575` | Host port range published for Minecraft servers and accepted for new ones. |
| `ALLAY_TIMEZONE` | `Etc/UTC` | IANA time zone in which scheduled restarts run, such as `America/Sao_Paulo`. |
| `ALLAY_TRUST_PROXY_HEADERS` | `false` | Use the `X-Real-IP` header as the visitor's address for sign-in throttling. See [Behind a reverse proxy](#behind-a-reverse-proxy). |

### Port range

Compose publishes every port from `MC_PORT_MIN` to `MC_PORT_MAX`, and a server's port must fall inside that range. Eleven ports means at most eleven servers. To run more, widen the range and run `docker compose up -d`; ports already in use on the host make the container fail to start.

Players outside your network also need the port forwarded on your router or allowed by your host's firewall. Allay does not configure either.

## Behind a reverse proxy

To serve the panel over HTTPS, put a reverse proxy in front of port `8080` and set the public URL:

```dotenv
ALLAY_ORIGIN=https://allay.example
```

Use the exact scheme and host the browser shows, without a path. The proxy must:

- forward WebSocket upgrades on `/socket`, which carries the console, logs and live readings;
- allow large request bodies on `/api` if you upload archives through it. Allay accepts uploads up to 25 GiB, while many proxies default to a few megabytes.

### Sign-in throttling behind a proxy

Allay refuses further sign-in attempts from one client address after 10 failures in 15 minutes, and answers with HTTP 429 until the window ends. A successful sign-in clears the count.

Behind a proxy, every request comes from the proxy's address, so all visitors share a single count: ten wrong passwords from anyone lock everyone out for up to 15 minutes. To count each visitor separately:

1. Make the proxy send the visitor's address in an `X-Real-IP` header. Allay reads only this header, not `X-Forwarded-For`.
2. Set `ALLAY_TRUST_PROXY_HEADERS=true` in `.env` and run `docker compose up -d`.

3. Make sure the panel port is reachable only through the proxy. With the header trusted, anyone who can reach Allay directly can claim any address.

For nginx, `proxy_set_header X-Real-IP $remote_addr;` sends the header. For other proxies, check their documentation for how to set a request header to the client address.

## Running the image without Compose

`ghcr.io/pivattogui/allay` listens on port `4000` and runs its database migrations before starting. It needs `DATABASE_URL`; the other variables are listed in the README under "Running the image without Compose". Mount a volume at `/app/data` and publish the Minecraft port range yourself.
