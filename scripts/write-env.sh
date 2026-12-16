#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

status="$(supabase status -o env 2>/dev/null)"
value() {
  printf '%s\n' "$status" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p" | head -n 1
}

api_url="$(value API_URL)"
publishable_key="$(value PUBLISHABLE_KEY)"
secret_key="$(value SECRET_KEY)"

if [ -z "$api_url" ] || [ -z "$publishable_key" ] || [ -z "$secret_key" ]; then
  echo "write-env: local Supabase is not running. Run: supabase start" >&2
  exit 1
fi

cat > .env.local <<ENV
NEXT_PUBLIC_SUPABASE_URL=$api_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$publishable_key
SUPABASE_SECRET_KEY=$secret_key
APP_TIMEZONE=Australia/Sydney
ENV

echo "write-env: wrote .env.local for $api_url"
