#!/bin/sh
# Redis listens inside the container only; the HTTP adapter in front of it asks for the token.
set -eu
if [ "$(printf %s "${SRH_TOKEN:-}" | wc -c)" -lt 32 ]; then
  echo "SRH_TOKEN must be at least 32 characters (openssl rand -hex 32)" >&2
  exit 1
fi
redis-server --bind 127.0.0.1 --port 6379 --save "" --appendonly no --maxmemory 100mb --maxmemory-policy noeviction --daemonize yes
exec /app/_build/prod/rel/prod/bin/prod start
