# Weekly Table

A family meal planner. Set up your household once, then each week: check in, get a dinner plan that respects your food rules and weeknight time, lock it, shop from the list, prep on the weekend, and rate each dinner so next week's plan gets better.

One Next.js app on Supabase. This build runs on a local stack only. See [ADR 0001](docs/adr/0001-local-release-only.md).

## Run it

You need Node 22.12 or later (24 is pinned in `.nvmrc`), pnpm 11, Docker, and the Supabase CLI 3.

```bash
pnpm install
supabase start
./scripts/write-env.sh
supabase db reset
pnpm dev
```

Open http://127.0.0.1:3210 and sign in with any email. The sign-in link arrives in the local mail catcher at http://127.0.0.1:55424.

Two households are seeded for testing: `test-family@weeklytable.test` (Alex, Sam, Mia and Leo) and `other-family@weeklytable.test`.

## Ports

| What                                            | Port  |
| ----------------------------------------------- | ----- |
| App, `pnpm dev`                                 | 3210  |
| App, production build used by the smoke tests   | 3211  |
| App, production build with no test clock (S6.5) | 3212  |
| App, production build used by the verify skill  | 3213  |
| Supabase API                                    | 55421 |
| Postgres                                        | 55422 |
| Shadow database                                 | 55420 |
| Mail catcher                                    | 55424 |

The Supabase project id is `weekly-table`, so `supabase stop` here touches only this project's containers.

## Check it

```bash
pnpm check
pnpm smoke
```

- `pnpm check` runs format, lint, type check, the no-comments check, the recipe seed check, the database types check and the unit tests. It needs the local Supabase stack running.
- `pnpm smoke` resets the database, checks a clean clone of the last commit, runs the database tests, the unit tests, a production build, the bundle secret scan and the browser tests, then fails unless every smoke test from S1.1 to S6.5 in the build plan has a passing automated test. The table is written to `.smoke/coverage.md`.
- `tools/verify/verify.sh drive` walks the whole weekly loop in a real browser and saves screenshots to `.verify/evidence/`. See [tools/verify/SKILL.md](tools/verify/SKILL.md).

The browser tests use Playwright 1.64.1 with its matching Chromium. If that browser is not cached on your machine, run `pnpm exec playwright install chromium` once.

## Git hooks

Hooks are not installed. The checks they would run are scripts:

```bash
pnpm hooks:pre-commit
pnpm hooks:pre-push
```

To install them as real hooks, once:

```bash
pnpm exec husky
printf 'pnpm hooks:pre-commit\n' > .husky/pre-commit
printf 'pnpm hooks:pre-push\n' > .husky/pre-push
```

## Deploy

Not done by this build. `scripts/deploy-wizard.sh` walks you through GitHub, hosted Supabase and Vercel step by step and saves what you enter to `.env.production.local`.

```bash
./scripts/deploy-wizard.sh
```

## Where things are

| Path                                           | What                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `app/`                                         | Routes, layouts and server actions                                               |
| `components/`                                  | Screens' building blocks. `components/ui/` holds the shadcn components           |
| `lib/planner/`                                 | The planner: pure functions, no database, no clock                               |
| `lib/shopping/`, `lib/prep/`                   | Pure builders for the shopping list and prep tasks                               |
| `lib/data/`                                    | The only code that queries Supabase. It checks who is asking on every call       |
| `lib/domain/`                                  | Vocabularies and form schemas                                                    |
| `supabase/migrations/`                         | Schema and row-level security                                                    |
| `supabase/seed/`                               | Generated recipe seed and fixture households. `source/` holds the recipe sources |
| `scripts/recipes/`                             | The recipe importer and the ingredient catalog                                   |
| `tests/e2e/`, `tests/unit/`, `supabase/tests/` | Browser, unit and database tests                                                 |
| `GLOSSARY.md`                                  | The words the app and the code use                                               |
| `docs/adr/`                                    | Every decision that departs from the build plan                                  |
| `docs/build/`                                  | How the build was run: phases, decision trail, recipe import report              |

## Recipes

Shared recipes come from `supabase/seed/source/`. After changing a source file or the catalog in `scripts/recipes/catalog/`:

```bash
pnpm recipes:build
supabase db reset
```

The importer fails on any ingredient line it cannot map to the catalog. See [ADR 0002](docs/adr/0002-recipes-from-notion-export.md).

## Food safety

The allergen tags on ingredients were assigned by the importer and have not been checked by a person. Do not rely on a food rule in this app to keep someone with an allergy safe. Read the labels.

## License

[MIT](LICENSE). The seed recipes in `supabase/seed/` are part of the repository and are covered by the same license.
