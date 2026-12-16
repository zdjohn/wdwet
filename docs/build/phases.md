# Build phases

How the Weekly Table MVP is built. Written before any feature code. The decision trail is in `decisions.tsv` next to this file.

## Exit predicate

On a fresh `supabase db reset`, all of these hold:

1. `pnpm check` exits 0: format, lint, type check, no-comments check, database types up to date, recipe seed up to date, unit tests.
2. `pnpm smoke` exits 0, and its coverage step finds at least one test for every ID from S1.1 to S6.5.
3. The git hooks pass with no skipped checks.
4. The project `verify` skill walks setup, check-in, plan, lock, shopping, prep and rating in a real browser.

A smoke test's expected result is never changed to make it pass.

## Rigor

High for three things, because a miss there hurts a real family or leaks data: the allergen and food-rule filter, row-level security, and the recipe import. Each gets a gate that was seen failing on a planted error before it is trusted. Normal for the screens.

## Test seams

| Seam                       | Tool                    | Catches                                                               | Misses                                 |
| -------------------------- | ----------------------- | --------------------------------------------------------------------- | -------------------------------------- |
| Planner public functions   | Vitest                  | Rule breaks, time limits, servings, repeats, determinism, ratings     | Wrong data loaded from the database    |
| Shopping and prep builders | Vitest                  | Scaling, rounding to packs, pantry deduction, duplicates, prep timing | Wrong rows saved                       |
| Recipe importer            | Vitest plus its own CLI | Unmapped lines, bad conversions, missing tags                         | A wrong tag that is consistently wrong |
| Database policies          | pgTAP                   | Missing row-level security, cross-household reads, seed counts        | App-level authorization                |
| Browser                    | Playwright              | The real user path end to end, mobile width, accessibility            | Rare data combinations                 |
| Direct POST                | Playwright request      | A server action called with no session (S2.4)                         |                                        |

## Phases

| #   | Phase                  | Done when                                                                                                                                                                       |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Research and design    | Stack facts confirmed from primary sources. Schema, import contract and planner shape written.                                                                                  |
| 1   | Foundations            | Repo, hooks, `pnpm check`, local Supabase on its own ports, every table with row-level security, seeded recipes and fixture households, magic-link sign-in. S1.1 to S1.5 green. |
| 2   | Setup, family, recipes | `/setup`, `/family`, `/recipes`. S2.1 to S2.4 green.                                                                                                                            |
| 3   | Check-in and planner   | `/plan/next/check-in`, `lib/planner`, `/plan/next` with swap and lock. S3.1 to S3.10 green.                                                                                     |
| 4   | Shopping and prep      | Built on lock. `/shopping`, `/prep`. S4.1 to S4.5 green.                                                                                                                        |
| 5   | Ratings                | `/week`, `/tonight`, rating terms in the score. S5.1 to S5.3 green.                                                                                                             |
| 6   | Local release          | Weekly loop in one run, 390 px, accessibility scan, bundle secret scan, production build against local Supabase, verify skill, deploy wizard. S6.1 to S6.5 green.               |

Each phase ends with its smoke tests green, a deslop pass, and a local commit.

## What runs in parallel

Only work with a clean seam and its own files: stack research, the recipe importer, the planner design arena, and the added recipes (one file per worker, the importer as the gate). Database work stays serial on one branch.

## Ports

Supabase API 55421, database 55422, shadow database 55420, mail catcher 55424. App: 3210 for `next dev`, 3211 for the production build the smoke tests drive, 3212 for the production build with no test clock (S6.5).
