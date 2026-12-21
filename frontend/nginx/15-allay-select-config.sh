#!/bin/sh
# Runs from the official nginx entrypoint before 20-envsubst-on-templates.sh.
#
# With ALLAY_BACKEND_UPSTREAM set (the bundled Compose stack), Nginx also
# proxies /api, /socket and /health to the backend, so the stack needs no
# configuration file from the repository. Without it, the image only serves the
# static build: the proxy template is left out because Nginx refuses to start
# when an upstream host cannot be resolved.
set -eu

mkdir -p /etc/nginx/templates

if [ -n "${ALLAY_BACKEND_UPSTREAM:-}" ]; then
  cp /etc/allay/proxy.conf.template /etc/nginx/templates/default.conf.template
else
  rm -f /etc/nginx/templates/default.conf.template
  cp /etc/allay/static.conf /etc/nginx/conf.d/default.conf
fi
