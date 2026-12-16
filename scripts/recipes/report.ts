import {
  ALLERGEN_TAGS,
  DEFAULT_EQUIPMENT,
  DIET_TAGS,
  type AllergenTag,
  type DietTag,
} from "../../lib/domain/food-tags.ts";
import type { CatalogEntry } from "./catalog/types.ts";
import { EQUIPMENT_KEYWORDS, PREP_CAP_MINUTES } from "./derive.ts";
import {
  IGNORED_INGREDIENTS,
  type ImportStats,
  type SeedRecipe,
  type SeedRecipeIngredient,
} from "./import.ts";

export type ReportInput = {
  readonly catalog: readonly CatalogEntry[];
  readonly seeded: readonly CatalogEntry[];
  readonly recipes: readonly SeedRecipe[];
  readonly rows: readonly SeedRecipeIngredient[];
  readonly stats: ImportStats;
};

export const PLANNABILITY_LIMITS = [15, 30, 45, 60] as const;

export const TEST_FAMILY_EXCLUDES: readonly (AllergenTag | DietTag)[] = ["pork", "peanut"];

type SourceTagRule = {
  readonly tag: string;
  readonly roles: "primary" | "any";
  readonly conflicts: readonly (AllergenTag | DietTag)[];
};

const SOURCE_TAG_RULES: readonly SourceTagRule[] = [
  { tag: "vegetarian", roles: "primary", conflicts: ["meat", "fish", "shellfish"] },
  { tag: "nut-free", roles: "any", conflicts: ["peanut", "tree_nut"] },
  { tag: "gluten-free", roles: "primary", conflicts: ["gluten"] },
  { tag: "dairy-free", roles: "primary", conflicts: ["dairy"] },
];

function visibleWidth(cell: string): number {
  return [...cell].length;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const cells = [header, ...rows].map((row) =>
    header.map((_, column) => (row[column] ?? "").replace(/\|/g, "\\|")),
  );
  const widths = header.map((_, column) =>
    Math.max(3, ...cells.map((row) => visibleWidth(row[column] ?? ""))),
  );
  const render = (row: readonly string[]) =>
    `| ${row.map((cell, column) => cell + " ".repeat((widths[column] ?? 0) - visibleWidth(cell))).join(" | ")} |`;
  const divider = `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`;
  const [head = [], ...body] = cells;
  return [render(head), divider, ...body.map(render)].join("\n");
}

function countBy<T>(items: readonly T[], key: (item: T) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

function tagsOf(entry: CatalogEntry): readonly (AllergenTag | DietTag)[] {
  return [...entry.allergens, ...entry.diet];
}

export function eligibleDinners(input: Pick<ReportInput, "catalog" | "recipes" | "rows">): SeedRecipe[] {
  const byId = new Map(input.catalog.map((entry) => [entry.id, entry]));
  const blocked = new Set<string>();
  for (const row of input.rows) {
    const entry = byId.get(row.ingredientId);
    if (entry === undefined || tagsOf(entry).some((tag) => TEST_FAMILY_EXCLUDES.includes(tag))) {
      blocked.add(row.recipeId);
    }
  }
  return input.recipes.filter(
    (recipe) =>
      recipe.mealType === "dinner" &&
      !blocked.has(recipe.id) &&
      recipe.equipment.every((equipment) => DEFAULT_EQUIPMENT.includes(equipment)),
  );
}

function plannability(input: ReportInput): string {
  const eligible = eligibleDinners(input);
  const rows = PLANNABILITY_LIMITS.map((limit) => {
    const fits = eligible.filter((recipe) => recipe.prepMin + recipe.cookMin <= limit);
    return [`${limit}`, String(fits.length), String(new Set(fits.map((recipe) => recipe.cuisine)).size)];
  });
  return table(["Max minutes (prep + cook)", "Eligible dinners", "Distinct cuisines"], rows);
}

function sourceTagConflicts(input: ReportInput): string[] {
  const byId = new Map(input.catalog.map((entry) => [entry.id, entry]));
  const lines: string[] = [];
  for (const recipe of input.recipes) {
    for (const rule of SOURCE_TAG_RULES) {
      if (!recipe.tags.includes(rule.tag)) {
        continue;
      }
      const hits = input.rows
        .filter((row) => row.recipeId === recipe.id && (rule.roles === "any" || row.role === "primary"))
        .flatMap((row) => {
          const entry = byId.get(row.ingredientId);
          const tags = entry === undefined ? [] : tagsOf(entry).filter((tag) => rule.conflicts.includes(tag));
          return tags.length === 0 ? [] : [`${row.ingredientId} (${tags.join(", ")})`];
        });
      if (hits.length > 0) {
        lines.push(`- ${recipe.title}: source says "${rule.tag}" but has ${hits.join("; ")}`);
      }
    }
  }
  return lines;
}

export function renderReport(input: ReportInput): string {
  const primaries = input.rows.filter((row) => row.role === "primary").length;
  const alternatives = input.rows.length - primaries;
  const dinners = input.recipes.filter((recipe) => recipe.mealType === "dinner");
  const sourceMeal = countBy(input.recipes, (recipe) => `${recipe.source} | ${recipe.mealType}`)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([key, count]) => [...key.split(" | "), String(count)]);
  const cuisines = countBy(dinners, (recipe) => recipe.cuisine).map(([cuisine, count]) => [
    cuisine,
    String(count),
  ]);
  const ignored = input.stats.ignored.map((part) => [part.recipe, part.line, part.text, part.reason]);
  const byTitle = [...input.recipes].sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  const conflicts = sourceTagConflicts({ ...input, recipes: byTitle });
  const proteins = countBy(input.recipes, (recipe) => recipe.mainProtein).map(([protein, count]) => [
    protein,
    String(count),
  ]);
  const equipment = byTitle
    .filter((recipe) => recipe.equipment.length > 0)
    .map((recipe) => [recipe.title, recipe.equipment.join(", ")]);
  const prep = byTitle.flatMap((recipe) =>
    recipe.prepSteps.map((step) => [recipe.title, step.timing, step.description]),
  );
  const catalogRows = input.catalog.map((entry) => [
    entry.id,
    ALLERGEN_TAGS.filter((tag) => entry.allergens.includes(tag)).join(", "),
    DIET_TAGS.filter((tag) => entry.diet.includes(tag)).join(", "),
    entry.protein ?? "",
    entry.staple === true ? "staple" : "",
  ]);
  return [
    "# Recipe import report",
    "",
    "Generated by `node scripts/recipes/build-seed.ts`. Rerun it after changing the catalog or a source file; `--check` fails when this report or the seed SQL is stale.",
    "",
    "## Counts",
    "",
    `- Recipes: ${input.recipes.length}`,
    `- Ingredient lines parsed: ${input.stats.linesParsed}, split into ${input.stats.partsParsed} parts`,
    `- Ingredients seeded: ${input.seeded.length} of ${input.catalog.length} catalog entries`,
    `- recipe_ingredients rows: ${input.rows.length} (${primaries} primary, ${alternatives} alternative)`,
    `- Alternatives recorded: ${alternatives}`,
    `- Parts ignored: ${input.stats.ignored.length}`,
    "- Free-text fallbacks: 0 (the importer has no free-text path; an unmapped part fails the run)",
    "",
    table(["Source", "Meal type", "Recipes"], sourceMeal),
    "",
    "### Dinners per cuisine",
    "",
    table(["Cuisine", "Dinners"], cuisines),
    "",
    "### Main protein",
    "",
    table(["Main protein", "Recipes"], proteins),
    "",
    "## Plannability for the Test family",
    "",
    "Dinners with no ingredient row, primary or alternative, tagged `pork` or `peanut`, needing only the default equipment.",
    "",
    plannability(input),
    "",
    "## Parts ignored",
    "",
    `Ignore list: ${[...IGNORED_INGREDIENTS.entries()].map(([name, reason]) => `\`${name}\` (${reason})`).join(", ")}.`,
    "",
    table(["Recipe", "Line", "Part", "Reason"], ignored),
    "",
    "## Derived fields",
    "",
    "- `meal_type` maps Breakfast, Dinner and School Lunch to `breakfast`, `dinner` and `school_lunch`. `cuisine` is the first `origin`.",
    `- \`prep_min\` is a third of \`total_minutes\`, rounded and capped at ${PREP_CAP_MINUTES}; \`cook_min\` is the rest, so prep plus cook always equals the source total. Added recipes that give both values keep them.`,
    `- \`equipment\` comes from method keywords (${EQUIPMENT_KEYWORDS.map((keyword) => keyword.equipment).join(", ")}). A keyword offered as one of two choices ("pan-fry or grill", "pot or microwave") or inside brackets ("(blitz briefly for extra smooth)") does not count, \`pan-grill\` is a pan, and \`steamer\` needs a sentence that starts with "Steam" or names a steamer; "cover and steam" in a pan does not count.`,
    "- `main_protein` is the `protein` of the heaviest primary ingredient, weighing `each` rows by `gramsEach`; ties go to the earlier line; no protein gives `vegetable`.",
    "- `cost` sums `qty / packSize * unitCost` over primary, non-staple rows for the recipe's own servings.",
    "- `prep_steps`: a method sentence that marinates, thaws, defrosts or says overnight gives a `night_before` step; a soak counts only with overnight or hours, since a 3-minute noodle soak is part of cooking. The `Make-ahead` tag gives a `weekend` step.",
    "- `tags` are the source tags in kebab-case. `id` is a UUID v5-style SHA-1 of `recipe:<source>:<title>`; row ids hash the recipe id and ingredient id.",
    "- Ranges such as `1–2 eggs` use the upper bound, so the shopping list covers the recipe.",
    "",
    table(["Recipe", "Equipment"], equipment),
    "",
    table(["Recipe", "Timing", "Prep step"], prep),
    "",
    "## Source tag conflicts",
    "",
    "Source tags the ingredient tags contradict. These are not errors; the ingredient tags drive the filter.",
    "",
    conflicts.length === 0 ? "None." : conflicts.join("\n"),
    "",
    "## Catalog review",
    "",
    "Every catalog entry with its tags, for one-read human review.",
    "",
    table(["id", "allergens", "diet", "protein", "staple"], catalogRows),
    "",
  ].join("\n");
}
