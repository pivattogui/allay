# Security policy

## Supported versions

Only the latest release receives security fixes. Releases are published as `ghcr.io/pivattogui/allay:<version>`, and `latest` points to the newest one. Older versions and images built from unreleased code are not supported: upgrade to the latest release before reporting.

## Reporting a vulnerability

Report vulnerabilities privately through [GitHub security advisories](https://github.com/pivattogui/allay/security/advisories/new). Do not open a public issue, pull request or discussion for a suspected vulnerability.

Include as much of the following as you can:

- the Allay version (image tag) and how it is deployed (Compose, reverse proxy, host OS);
- the affected area, such as authentication, the REST API, server channels, file access, imports or backups;
- steps to reproduce, or a proof of concept;
- the impact you expect, such as unauthenticated access, reading or writing files outside a server's directory, or code execution on the host.

## What to expect

Allay is maintained by one person, so reports are handled on a best-effort basis. Follow-up happens in the advisory thread. A fix is shipped as a new release, and the advisory is then published with credit to the reporter unless they ask to stay anonymous.

## Scope

In scope: the Allay application (REST API, WebSocket channels, web app), the published image and the default `compose.yaml` installation.

Out of scope: vulnerabilities in Minecraft itself, Paper, Fabric, Forge, NeoForge, Java, or the plugins, mods and modpacks run on managed servers. Report those to their maintainers.
