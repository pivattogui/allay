# syntax=docker/dockerfile:1.7

# Mirrors .tool-versions; CI fails when the two diverge.
ARG ELIXIR_VERSION=1.18.4
ARG OTP_VERSION=27.3.4
ARG NODE_VERSION=22.21.1
ARG DEBIAN_VERSION=bookworm-20250428-slim

# The bundle is platform-independent, so it is built once on the native
# platform instead of under emulation for every target architecture.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS frontend
RUN corepack enable
WORKDIR /app
COPY web/package.json web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

FROM hexpm/elixir:${ELIXIR_VERSION}-erlang-${OTP_VERSION}-debian-${DEBIAN_VERSION} AS release
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV MIX_ENV=prod
RUN mix local.hex --force && mix local.rebar --force
COPY server/mix.exs server/mix.lock ./
RUN mix deps.get --only prod && mix deps.compile
COPY server/config ./config
COPY server/lib ./lib
COPY server/priv ./priv
COPY --from=frontend /app/dist ./priv/static
# Declared late so a new version does not invalidate the dependency layers.
ARG APP_VERSION=0.0.0-dev
RUN mix compile && mix release

FROM debian:bookworm-slim AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      wget apt-transport-https gnupg curl ca-certificates libstdc++6 libncurses6 locales tar \
 && wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public \
      | gpg --dearmor -o /usr/share/keyrings/adoptium.gpg \
 && echo "deb [signed-by=/usr/share/keyrings/adoptium.gpg] https://packages.adoptium.net/artifactory/deb bookworm main" \
      > /etc/apt/sources.list.d/adoptium.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends temurin-8-jre temurin-17-jre temurin-21-jre temurin-25-jre \
 && rm -rf /var/lib/apt/lists/*
# UTF-8 locale for the BEAM
RUN sed -i '/en_US.UTF-8/s/^# //g' /etc/locale.gen && locale-gen
ENV LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
WORKDIR /app
COPY --from=release /app/_build/prod/rel/allay ./
RUN useradd -r -u 1000 allay \
 && mkdir -p /app/data \
 && chown -R allay:allay /app
USER allay
ENV DATA_DIR=/app/data PHX_SERVER=true PORT=4000
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://localhost:4000/health || exit 1
CMD ["/bin/sh", "-c", "bin/allay eval 'Allay.Release.migrate()' && exec bin/allay start"]
