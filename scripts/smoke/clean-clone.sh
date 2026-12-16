#!/usr/bin/env bash
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

sha="$(git -C "$root" rev-parse --short HEAD)"
dirty=""
if [ -n "$(git -C "$root" status --porcelain)" ]; then
  dirty=" (the working tree has uncommitted changes that this clone does not include)"
fi

if git clone --quiet "$root" "$work/clone" &&
  cd "$work/clone" &&
  pnpm install --frozen-lockfile --silent &&
  pnpm check; then
  echo "ok S1.1 pnpm check passes on a clean clone of $sha$dirty"
else
  echo "not ok S1.1 pnpm check fails on a clean clone of $sha$dirty"
  exit 1
fi
