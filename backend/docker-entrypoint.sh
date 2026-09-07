#!/bin/sh
set -eu

if [ -n "${DATABASE_URL_FILE:-}" ]; then
  if [ -n "${DATABASE_URL:-}" ]; then
    echo "DATABASE_URL and DATABASE_URL_FILE cannot both be set" >&2
    exit 1
  fi

  DATABASE_URL="$(cat "${DATABASE_URL_FILE}")"
  export DATABASE_URL
fi

if [ -n "${SECRET_KEY_BASE_FILE:-}" ]; then
  if [ -n "${SECRET_KEY_BASE:-}" ]; then
    echo "SECRET_KEY_BASE and SECRET_KEY_BASE_FILE cannot both be set" >&2
    exit 1
  fi

  SECRET_KEY_BASE="$(cat "${SECRET_KEY_BASE_FILE}")"
  export SECRET_KEY_BASE
fi

bin/allay eval 'Allay.Release.migrate()'
exec bin/allay start
