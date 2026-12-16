# Seed recipes from a Notion export through an importer

The plan left open where starter recipes come from. The user's Notion database "what shall we eat" was exported once to `supabase/seed/source/notion-recipes.json` (127 recipes: 80 dinners, 24 breakfasts, 23 school lunches) and is the committed seed source. Notion is not used at run time. All 127 are imported with a meal type, and the planner uses dinners only.

The export is free text, so `scripts/recipes/build-seed.ts` maps every ingredient line to one canonical catalog (`scripts/recipes/catalog/`) and writes the seed SQL. It fails on any line it cannot map, so nothing is seeded as free text. `pnpm recipes:check` fails when the committed SQL is stale.

S1.2 needs 150 recipes, so 36 original dinners were added under `supabase/seed/source/added/` in the cuisines the Notion set lacks (Italian, Mexican, Indian, Mediterranean). They carry `source = 'added'`; Notion recipes carry `source = 'notion'`.

## Derived fields

The export has one total time per recipe and no cost, equipment, main protein or prep steps. The importer derives them:

- Prep time is a third of the total, capped at 15 minutes. Cook time is the rest. Added recipes may state both.
- Cost is the sum over non-staple primary ingredients of quantity divided by pack size times pack price, for the recipe's own servings. Prices are plausible 2026 Australian supermarket prices, not shelf data.
- Equipment comes from keywords in the method, limited to a fixed list. A stovetop and basic pans are assumed.
- Main protein is the heaviest primary ingredient that has a protein, else vegetable.
- Prep steps come from the method (marinate, thaw, overnight, soak for hours) and the Make-ahead tag.

The full rules and counts are in `docs/build/recipe-import-report.md`.

## Consequences

Costs and times are estimates. Allergen tags are deliberately cautious, so some safe recipes are excluded for some families.

## Public repository

The export carried a private Notion page link for each recipe. Those links were removed from the source file and the seed before the repository was published, since nobody outside the workspace can open them. `recipes.source_url` stays in the schema and is empty for seeded recipes. Recipe ids come from the source and title, so they did not change.
