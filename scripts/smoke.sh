#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."
mkdir -p .smoke
rm -f .smoke/*

failed=0
step() {
  local name="$1"
  shift
  echo
  echo "== $name"
  if ! "$@"; then
    echo "== $name FAILED"
    failed=1
  fi
}

reset_database() {
  supabase db reset && ./scripts/write-env.sh || return 1
  local key tries=0
  key="$(sed -n 's/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=//p' .env.local)"
  until curl -sf -o /dev/null -H "apikey: $key" http://127.0.0.1:55421/auth/v1/health; do
    tries=$((tries + 1))
    if [ "$tries" -gt 600 ]; then
      echo "sign-in service did not come back after the reset"
      return 1
    fi
    read -r -t 0.2 _ < /dev/null || true
  done
}

clean_clone() {
  ./scripts/smoke/clean-clone.sh | tee .smoke/clean-clone.txt
  grep -q "^ok S1.1" .smoke/clean-clone.txt
}

database_tests() {
  supabase test db
  local status=$?
  for file in supabase/tests/*.test.sql; do
    docker exec -i supabase_db_weekly-table psql -U postgres -X -q -t -A < "$file"
  done > .smoke/pgtap.txt 2>&1
  return $status
}

unit_tests() {
  pnpm exec vitest run --reporter=default --reporter=json --outputFile.json=.smoke/vitest.json
}

bundle_scan() {
  node scripts/smoke/bundle-secrets.ts | tee .smoke/bundle.txt
  grep -q "^ok S6.4" .smoke/bundle.txt
}

browser_tests() {
  pnpm exec playwright test
}

step "fresh database" reset_database
step "S1.1 clean clone" clean_clone
step "database tests" database_tests
step "unit tests" unit_tests
step "production build" pnpm build
step "S6.4 bundle scan" bundle_scan
step "browser tests" browser_tests
step "smoke coverage" node scripts/smoke/coverage.ts

if [ "$failed" -ne 0 ]; then
  echo
  echo "smoke: FAILED"
  exit 1
fi
echo
echo "smoke: all smoke tests S1 to S6 passed"
