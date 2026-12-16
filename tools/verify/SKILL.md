---
name: verify
description: "Drive the Weekly Table web app (Next.js on local Supabase) in a real browser the way a family does: sign in by magic link, set up, check in, build and lock a plan, shop, prep and rate. Use it to prove a change works in the running app, not just in tests."
---

# Verify Weekly Table

Weekly Table is one Next.js app on a local Supabase stack. A user touches it only through the browser. This skill launches a production build, walks the weekly loop in Chromium with Playwright, and leaves screenshots and a trace as evidence.

Run every command from the repo root. The skill lives in `tools/verify/`. To make Claude Code load it as the project `verify` skill, copy the folder once: `mkdir -p .claude/skills && cp -r tools/verify .claude/skills/verify`. The helper script works from either place only at `tools/verify/verify.sh`, so keep calling it there.

## Launch

```bash
supabase start
./scripts/write-env.sh
supabase db reset
```

- `supabase start` brings up this project's stack only (project id `weekly-table`): API on 55421, database on 55422, mail catcher on 55424. Other Supabase stacks on the machine are separate projects. Never stop or reset them.
- `supabase db reset` applies every migration and seeds 163 shared recipes and two fixture households. It is ready when it prints `Finished supabase db reset`.
- The app itself is started by the drive step: `next build`, then `next start` on port 3213 with `WT_TEST_CLOCK=1`, which lets the browser pin "today" with a `wt-today` cookie. Ready means `http://127.0.0.1:3213/login` answers.

Ports 3210 (dev), 3211 and 3212 (smoke tests) belong to other commands. The verify server uses 3213 so it can run beside them.

## Doctor

```bash
tools/verify/verify.sh doctor
```

Read-only. It checks that this project's database container is up, the mail catcher answers, `.env.local` exists, at least 150 shared recipes are seeded, and port 3213 is free. Run it first whenever something looks off.

## Drive

```bash
tools/verify/verify.sh drive
```

This builds the app, starts it, and runs `tests/verify/weekly-loop.verify.ts`: a new user signs in through the mail catcher, completes setup as the Test family, saves the check-in with Sam out on Tuesday, builds the plan, locks Monday, swaps Wednesday, locks the plan, ticks a shopping item, opens prep, then moves the clock to the planned Monday and rates dinner.

To drive something else, write another `*.verify.ts` file in `tests/verify/` and pass its name: `tools/verify/verify.sh drive my-feature`. Build it from the helpers in `tests/e2e/support/`:

- `signIn(page, email)` signs in for real: it submits `/login`, reads the email from the mail catcher and follows the link.
- `seedTestFamily()` creates a ready household through the service role when setup is not the thing under test.
- `completeSetupInBrowser(page)` does setup through the five-step wizard on `/setup` (names, food rules, weeknights, budget and shops, then "Build my first plan"), then sets member details on `/family`. `goToStep(page, "rules")` moves between wizard steps.
- `pinToday(page, "2026-12-15", baseURL)` sets the app's date. Next week is then 21 to 27 December 2026.
- `admin` is a service-role client for checking rows.

Stable handles: form names (`Add a person`, with its `Add` button, `Add a food rule`, `Add to pantry`), labels (`Sam home on Tuesday`, `Weekly food budget (AUD)`), buttons (`Build my first plan`, `Next`, `Back`, `Skip`, `Skip the rest and build my plan`, `Build next week's plan`, `Swap Wednesday`, `Lock Monday`, `Lock plan and make shopping list`, `Save rating`), and `data-testid` values `plan-night`, `shopping-item`, `skipped-item`, `prep-task`, `week-night`, `member-card`, `rule-chip`. Each `plan-night` carries `data-date`, `data-kind` and `data-recipe`.

## Evidence

Evidence lands in `.verify/evidence/`: one full-page screenshot per step, numbered in order, and a `README.md` that lists them with the household id and the database state after the run. A Playwright trace for the run is in `.verify/playwright/` until cleanup.

Proof standards:

- Use the real path. Sign in through the mail catcher, click the real buttons. Seed with the service role only for state that is not under test.
- Capture the action and the result, not just the last screen.
- Check the side effect in the database with `admin` as well as what the screen shows.
- Nothing is mocked. The mail catcher and Supabase are the real local services.

## Cleanup

```bash
tools/verify/verify.sh cleanup
```

Playwright stops the server it started. Cleanup stops a leftover `next` process on port 3213 if a run was interrupted, and removes the trace folder. It keeps `.verify/evidence/`. It never touches Supabase. To stop this project's stack when you are done: `supabase stop`, which affects only `weekly-table`.

## Feature map

`features/README.md` indexes the user-facing features and how to drive each one.

## Keeping it honest

Run `/maintain-verification-skill` when screens, labels or routes change.
