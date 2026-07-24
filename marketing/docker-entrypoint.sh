#!/bin/sh
set -eu

if ! cmp -s pnpm-lock.yaml node_modules/.lockfile-snapshot 2>/dev/null; then
  pnpm install --frozen-lockfile
  cp pnpm-lock.yaml node_modules/.lockfile-snapshot
fi

exec "$@"
