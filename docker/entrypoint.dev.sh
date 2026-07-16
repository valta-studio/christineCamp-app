#!/bin/sh
# Re-sync node_modules (named volume) when the lockfile changed since the
# volume was seeded — e.g. after editing package.json without rebuilding.
set -e

if [ ! -d node_modules/.pnpm ] || ! cmp -s pnpm-lock.yaml node_modules/.lockfile-snapshot; then
  echo "[entrypoint] node_modules stale or missing — running pnpm install"
  pnpm install --frozen-lockfile
  cp pnpm-lock.yaml node_modules/.lockfile-snapshot
fi

exec "$@"
