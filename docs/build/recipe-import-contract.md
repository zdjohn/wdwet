# Recipe import contract

The importer turns recipe source files into seed SQL. It is the only path by which shared recipes reach the database.

## Inputs

- `supabase/seed/source/notion-recipes.json`. 127 recipes exported from the family's Notion database. The importer never edits it. The private Notion page links were removed once, before the repository was made public.
- `supabase/seed/source/added/*.json`. Original dinners added to reach 150 recipes. Same shape as the Notion file, with `category` always `Dinner`, no `source_url`, and three optional fields the Notion file lacks: `prep_minutes`, `cook_minutes` (both, or neither) and `prep_steps` (`[{ "timing": "weekend" | "night_before", "description": string }]`).
- `scripts/recipes/catalog/*.ts`. The canonical ingredient catalog, one array of entries per file.
- `lib/domain/food-tags.ts`. The closed vocabularies for allergen tags, diet tags, aisles, stores, base units, main proteins and equipment. The importer imports these and rejects any value outside them.

## Outputs

- `supabase/seed/10_ingredients.sql`. One row per catalog entry that is used by at least one recipe or marked `keep: true`.
- `supabase/seed/20_recipes.sql`. Recipes and their `recipe_ingredients` rows.
- `docs/build/recipe-import-report.md`. Counts and the derived-field summary described below.

Both SQL files are deterministic: same inputs, byte-identical output, rows sorted by id. They contain no SQL comments. Target tables are defined in `supabase/migrations/20261215000100_schema.sql`.

## Commands

- `node scripts/recipes/build-seed.ts` writes the three outputs and exits non-zero on any error.
- `node scripts/recipes/build-seed.ts --check` regenerates in memory and exits non-zero if the committed SQL differs.

The scripts use Node 24 built-ins only, with no npm dependencies, and relative imports that end in `.ts`.

## Catalog entry

```ts
type CatalogEntry = {
  id: string;
  name: string;
  aliases: readonly string[];
  aisle: Aisle;
  store: Store;
  unit: BaseUnit;
  packSize: number;
  packLabel: string;
  unitCost: number;
  allergens: readonly AllergenTag[];
  diet: readonly DietTag[];
  protein?: MainProtein;
  staple?: boolean;
  measures?: Partial<Record<Measure, number>>;
  unquantified?: { qty: number; per: "serve" | "recipe" };
  keep?: boolean;
};
```

- `id` is a kebab-case slug and the primary key in `public.ingredients`.
- `unit` is the base unit every quantity of this ingredient is stored in. `packSize` is the size of one buyable pack in that unit, `packLabel` names the pack ("1 kg bag", "bunch", "each"), and `unitCost` is the price of one pack in AUD, a plausible 2026 Australian supermarket price.
- `measures` converts a recipe measure into the base unit: for example `{ tbsp: 15, cup: 250 }` for a liquid in ml, `{ each: 150 }` for an onion stored in grams, `{ clove: 5 }` for garlic. Global defaults exist for g, kg, ml, l, tsp (5 ml), tbsp (15 ml), cup (250 ml) when the base unit matches the measure's dimension. A line whose measure has no conversion for its ingredient is an error.
- `unquantified` supplies the amount for a line with no quantity ("jasmine rice", "coriander"). A line with no quantity for an ingredient that lacks it is an error.
- `staple` marks things a kitchen is assumed to hold (salt, pepper, cooking oil, sugar, plain flour). Staples are still seeded and linked.
- `allergens` and `diet` are conservative. Tag an ingredient when the allergen is commonly present in the product as sold in Australia: oyster sauce is `shellfish`, fish sauce is `fish`, soy sauce is `soy` and `gluten`, Thai curry paste is `shellfish`, chilli crisp is `peanut` and `soy`, lard is `pork` and `meat`. Every pork, beef, lamb and poultry product also carries `meat`.

## Line rules

Each free-text line becomes one or more `recipe_ingredients` rows. No line is ever stored as free text only.

- Compound lines split into parts: `Sauce: 3 tbsp oyster sauce, 1 tbsp soy`, `150 g beef mince + 1 tbsp soy + 1 tsp sugar`, `tomato and cucumber`.
- Alternatives (`a or b`, `a/b`, `a (or b)`): the first option is the `primary` row with a quantity. Every other option becomes an `alternative` row with no quantity. The planner filters on both, so a recipe that offers pork as an alternative is treated as containing pork.
- A recipe uses each ingredient once. Repeated mentions add their quantities. A primary mention beats an alternative mention.
- Quantities are converted to the ingredient's base unit at import. `display` keeps the original wording of the part.
- A small explicit ignore list covers things that are not bought (water, ice). Every ignored part is listed in the report.
- Any part that maps to no catalog entry, has no usable quantity, or carries a tag outside the vocabulary fails the run with the recipe title and the line.

## Derived recipe fields

The Notion source has one total time and no cost, equipment, main protein or prep steps. The importer derives them and the report states the rule used.

- `meal_type` from `category`. `cuisine` from the first `origin`.
- `prep_min` and `cook_min` from `total_minutes`, unless the source gives both.
- `equipment` from keywords in the method, limited to the equipment vocabulary. A stovetop and basic pans are assumed and never listed.
- `main_protein` from the primary ingredient with a `protein` that weighs the most, else `vegetable`.
- `cost` is the sum over primary, non-staple ingredients of `qty / packSize * unitCost`, for the recipe's own servings.
- `prep_steps` from the source when given, else from the method text (marinate, soak, thaw, overnight give a `night_before` step) and the `Make-ahead` tag (a `weekend` step).
- `tags` are the source tags in kebab-case.
- `source` is `notion` for the Notion file and `added` for files under `added/`. `id` is a UUID derived from the source and title, so re-running never changes it.

## Report

`docs/build/recipe-import-report.md` gives: recipes per source and meal type, dinners per cuisine, ingredient count, lines parsed, parts ignored with reasons, alternatives recorded, and a plannability table for the seeded Test family (no `pork` tag, no `peanut` tag): the number of eligible dinners at 15, 30, 45 and 60 minutes, and the number of distinct cuisines among the 15-minute and 30-minute ones.
