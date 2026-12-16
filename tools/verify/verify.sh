#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."

usage() {
  echo "usage: tools/verify/verify.sh doctor | drive | cleanup"
}

doctor() {
  local problems=0
  if ! docker ps --format '{{.Names}}' | grep -q '^supabase_db_weekly-table$'; then
    echo "doctor: local Supabase for this project is not running. Run: supabase start"
    problems=1
  fi
  if ! curl -sf -o /dev/null http://127.0.0.1:55424/api/v1/messages; then
    echo "doctor: the mail catcher on port 55424 does not answer. Run: supabase start"
    problems=1
  fi
  if [ ! -f .env.local ]; then
    echo "doctor: .env.local is missing. Run: ./scripts/write-env.sh"
    problems=1
  fi
  local recipes
  recipes="$(docker exec supabase_db_weekly-table psql -U postgres -Atc 'select count(*) from public.recipes where owner_household_id is null' 2>/dev/null || echo 0)"
  if [ "$recipes" -lt 150 ]; then
    echo "doctor: only $recipes shared recipes are seeded. Run: supabase db reset"
    problems=1
  fi
  if ss -ltn | grep -q ':3213 '; then
    echo "doctor: port 3213 is already in use, so the verify server cannot start. Run: tools/verify/verify.sh cleanup"
    problems=1
  fi
  if [ "$problems" -eq 0 ]; then
    echo "doctor: ok ($recipes shared recipes, mail catcher up, port 3213 free)"
  fi
  return "$problems"
}

drive() {
  doctor
  rm -rf .verify/evidence .verify/playwright
  pnpm build
  pnpm exec playwright test --config playwright.verify.config.ts "$@"
  echo
  echo "evidence: $(pwd)/.verify/evidence"
  ls .verify/evidence
}

cleanup() {
  local pids
  pids="$(ss -ltnp 2>/dev/null | grep ':3213 ' | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u || true)"
  for pid in $pids; do
    if tr '\0' ' ' < "/proc/$pid/cmdline" | grep -q 'next'; then
      kill "$pid"
      echo "cleanup: stopped the verify server (pid $pid)"
    fi
  done
  rm -rf .verify/playwright
  echo "cleanup: evidence kept in $(pwd)/.verify/evidence"
}

case "${1:-}" in
  doctor) doctor ;;
  drive) shift; drive "$@" ;;
  cleanup) cleanup ;;
  *) usage; exit 2 ;;
esac
