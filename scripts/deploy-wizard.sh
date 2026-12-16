#!/usr/bin/env bash

set -euo pipefail

if [[ -t 1 ]] && command -v tput >/dev/null 2>&1 && [[ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]]; then
  BOLD=$(tput bold); DIM=$(tput dim); RESET=$(tput sgr0)
  BLUE=$(tput setaf 4); GREEN=$(tput setaf 2); YELLOW=$(tput setaf 3)
else
  BOLD=""; DIM=""; RESET=""; BLUE=""; GREEN=""; YELLOW=""
fi

TOTAL_STAGES=0

_STAGE_INDEX=0
ENV_FILE="${ENV_FILE:-.env}"
WRITTEN_ENV=()
WRITTEN_SECRET=()
SKIPPED=()

_clear() {
  [[ -t 1 ]] || return 0
  if command -v tput >/dev/null 2>&1 && tput clear 2>/dev/null; then return 0; fi
  printf '\033[2J\033[3J\033[H'
}

banner() {
  _clear
  printf '\n%s%s  %s%s\n' "$BOLD" "$BLUE" "$1" "$RESET"
  printf '%s  %s stages%s\n\n' "$DIM" "$TOTAL_STAGES" "$RESET"
  printf '%s  You drive the browser; this wizard tells you exactly what to do and\n' "$DIM"
  printf '  captures the values you copy back. Stop any time with Ctrl-C and re-run\n'
  printf '  later, since it remembers values already saved.%s\n' "$RESET"
  pause "Ready to start?"
}

stage() {
  _clear
  _STAGE_INDEX=$((_STAGE_INDEX + 1))
  printf '\n%s%s▸ Stage %s/%s · %s%s\n' \
    "$BOLD" "$BLUE" "$_STAGE_INDEX" "$TOTAL_STAGES" "$1" "$RESET"
}

say()  { printf '  %s\n' "$1"; }
step() { printf '  %s•%s %s\n' "$BLUE" "$RESET" "$1"; }
note() { printf '  %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '  %s⚠ %s%s\n' "$YELLOW" "$1" "$RESET"; }

open_url() {
  local url="$1"
  printf '  %s↗ opening%s %s\n' "$GREEN" "$RESET" "$url"
  { if   command -v wslview     >/dev/null 2>&1; then wslview "$url"
    elif command -v explorer.exe >/dev/null 2>&1; then explorer.exe "$url"
    elif command -v xdg-open    >/dev/null 2>&1; then xdg-open "$url"
    elif command -v open        >/dev/null 2>&1; then open "$url"
    else false; fi
  } >/dev/null 2>&1 || warn "couldn't open a browser, so visit it manually: $url"
}

pause() {
  printf '  %s%s%s ' "$DIM" "${1:-Press Enter to continue}" "$RESET"
  read -r _ || true
}

confirm() {
  local reply=""
  printf '  %s? %s [y/N] ' "$YELLOW" "$1"
  read -r reply || true
  [[ "$reply" =~ ^[Yy] ]]
}

_existing() {
  [[ -f "$ENV_FILE" ]] || return 1
  local line value sq="'\\''"; line=$(grep -E "^${1}=" "$ENV_FILE" | tail -n1) || return 1
  value="${line#*=}"
  if [[ "$value" == \'*\' ]]; then value="${value:1:${#value}-2}"; value="${value//"$sq"/\'}"
  elif [[ "$value" == \"*\" ]]; then
    value="${value:1:${#value}-2}"
    [[ "$value" == *[\\\$\"]* ]] && return 1
  fi
  printf '%s' "$value"
}

ask() {
  local key="$1" prompt="$2" current input s=$'\001' e=$'\002' p rc=0
  current=$(_existing "$key" || true)
  p="  $s$BOLD$e$prompt$s$RESET$e "
  [[ -n "$current" ]] && p+="$s$DIM$e[Enter keeps current]$s$RESET$e "
  read -e -r -p "$p" input || rc=1
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

ask_secret() {
  local key="$1" prompt="$2" current input rc=0
  current=$(_existing "$key" || true)
  if [[ -n "$current" ]]; then
    printf '  %s%s%s %s[Enter keeps current]%s ' "$BOLD" "$prompt" "$RESET" "$DIM" "$RESET"
  else
    printf '  %s%s%s ' "$BOLD" "$prompt" "$RESET"
  fi
  read -rs input || rc=1
  printf '\n'
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

write_env() {
  local key="$1" value="$2" tmp sq="'\\''"
  [[ -e "$ENV_FILE" ]] || (umask 077 && : > "$ENV_FILE")
  tmp=$(mktemp)
  grep -vE "^${key}=" "$ENV_FILE" > "$tmp" || true
  printf "%s='%s'\n" "$key" "${value//\'/$sq}" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"
  rm -f "$tmp"
  printf -v "$key" '%s' "$value"
  WRITTEN_ENV+=("$key")
  printf '  %s✓ wrote%s %s → %s\n' "$GREEN" "$RESET" "$key" "$ENV_FILE"
}

set_secret() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if printf '%s' "$value" | gh secret set "$name" >/dev/null 2>&1; then
      WRITTEN_SECRET+=("$name")
      printf '  %s✓ set%s GitHub secret %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub secret $name (set it manually: gh secret set $name)")
  warn "skipped GitHub secret $name: gh not ready; set it later"
}

set_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s GitHub variable %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name")
  warn "skipped GitHub variable $name, gh not ready; set it later"
}

finish() {
  _clear
  printf '\n%s%s  ✓ Setup complete%s\n' "$BOLD" "$GREEN" "$RESET"
  (( ${#WRITTEN_ENV[@]} ))    && note "wrote ${#WRITTEN_ENV[@]} value(s) to $ENV_FILE: ${WRITTEN_ENV[*]}"
  (( ${#WRITTEN_SECRET[@]} )) && note "set ${#WRITTEN_SECRET[@]} GitHub secret(s): ${WRITTEN_SECRET[*]}"
  if (( ${#SKIPPED[@]} )); then
    printf '\n'; warn "still to do by hand:"
    for s in "${SKIPPED[@]}"; do note "  - $s"; done
  fi
  printf '\n'
}

run_wizard() {
TOTAL_STAGES=7
ENV_FILE=".env.production.local"

banner "Weekly Table: deploy to Vercel and hosted Supabase"

stage "Before you start"
say "This build was only ever run locally. Nothing below has been run for you."
step "You need: a GitHub account, a Supabase account, a Vercel account, and the gh and supabase CLIs signed in."
step "Run pnpm check and pnpm smoke first. Deploy only a green commit."
note "Values you enter are saved to $ENV_FILE, which git ignores."
pause

stage "GitHub: put the code somewhere Vercel can read"
say "The repo has no remote yet."
step "Create an empty private repository on GitHub."
open_url "https://github.com/new"
ask GITHUB_REPO "Paste the repository URL (https://github.com/you/weekly-table):"
step "In another terminal, from this folder, run:"
note "  git remote add origin $GITHUB_REPO"
note "  git push -u origin main"
pause

stage "Supabase: create the hosted project"
open_url "https://supabase.com/dashboard/new"
step "Create a project in the region nearest you (Sydney for Australia). Save the database password in your password manager."
step "When it is ready, open Project Settings and copy the Reference ID."
ask SUPABASE_PROJECT_REF "Paste the project Reference ID:"
write_env SUPABASE_PROJECT_REF "$SUPABASE_PROJECT_REF"
step "In another terminal, link this folder to the project:"
note "  supabase link --project-ref $SUPABASE_PROJECT_REF"
pause

stage "Supabase: apply the schema and the recipes"
warn "This writes to the hosted database. It creates tables and loads 163 shared recipes."
say "Leave out supabase/seed/30_fixtures.sql. It holds two test households that must not exist in production."
if confirm "Ready to apply migrations to project $SUPABASE_PROJECT_REF?"; then
  step "In another terminal, run:"
  note "  supabase db push"
  step "Then load the two recipe seed files, in this order, with the SQL editor or psql:"
  note "  supabase/seed/10_ingredients.sql"
  note "  supabase/seed/20_recipes.sql"
  note "The exact CLI flag for seeding a hosted project was not verified for this build. Check supabase db push --help."
  open_url "https://supabase.com/dashboard/project/$SUPABASE_PROJECT_REF/sql/new"
  step "In the SQL editor, confirm: select count(*) from recipes; returns 163."
fi
pause

stage "Vercel: create the project"
open_url "https://vercel.com/new"
step "Import the GitHub repository. Framework preset: Next.js. Leave the build settings as they are."
step "Open the API keys page of the Supabase project and copy the Project URL and the Publishable key."
open_url "https://supabase.com/dashboard/project/$SUPABASE_PROJECT_REF/settings/api-keys"
ask NEXT_PUBLIC_SUPABASE_URL "Paste the Project URL (https://$SUPABASE_PROJECT_REF.supabase.co):"
ask NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY "Paste the Publishable key (starts sb_publishable_):"
write_env NEXT_PUBLIC_SUPABASE_URL "$NEXT_PUBLIC_SUPABASE_URL"
write_env NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
step "In Vercel, under Environment Variables, add these three for Production:"
note "  NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL"
note "  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
note "  APP_TIMEZONE=Australia/Sydney"
warn "Do not add WT_TEST_CLOCK. It lets a cookie change the app's date and is for tests only."
warn "Do not add the Supabase secret key. The app never needs it."
step "Deploy, then copy the production URL Vercel gives you."
ask PRODUCTION_URL "Paste the production URL (https://your-app.vercel.app):"
write_env PRODUCTION_URL "$PRODUCTION_URL"

stage "Supabase: point sign-in emails at production"
open_url "https://supabase.com/dashboard/project/$SUPABASE_PROJECT_REF/auth/url-configuration"
step "Set Site URL to $PRODUCTION_URL"
step "Add this redirect URL: $PRODUCTION_URL/auth/confirm"
open_url "https://supabase.com/dashboard/project/$SUPABASE_PROJECT_REF/auth/templates"
step "Open the Magic Link template and the Confirm signup template. Replace each body with the contents of supabase/templates/magic_link.html."
note "The link in that file is {{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email. Without it, sign-in links will not work."
step "The built-in email service sends only a few emails an hour. For real use, add your own SMTP under Authentication, Emails."
pause

stage "Check production"
open_url "$PRODUCTION_URL/login"
step "Sign in with your own email. The link should land you on Set up your family."
step "Add your family, finish setup, save the check-in and build a plan."
step "Confirm the plan shows seven nights and breaks none of your food rules."
note "That is smoke test S6.5 on real production. Until you have done it, production is unverified."
pause

finish
}

run_wizard "$@"; exit
