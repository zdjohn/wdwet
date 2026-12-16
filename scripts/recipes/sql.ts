import { ALLERGEN_TAGS, DIET_TAGS } from "../../lib/domain/food-tags.ts";
import type { CatalogEntry } from "./catalog/types.ts";
import type { SeedRecipe, SeedRecipeIngredient } from "./import.ts";

export function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function sqlNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function sqlArray(values: readonly string[]): string {
  return `'{${values.join(",")}}'`;
}

function ordered<T extends string>(values: readonly T[], vocabulary: readonly T[]): T[] {
  return vocabulary.filter((item) => values.includes(item));
}

function insert(table: string, columns: readonly string[], rows: readonly (readonly string[])[]): string {
  const values = rows.map((row) => `  (${row.join(", ")})`).join(",\n");
  return `insert into ${table} (${columns.join(", ")}) values\n${values};\n`;
}

export function ingredientsSql(entries: readonly CatalogEntry[]): string {
  return insert(
    "public.ingredients",
    [
      "id",
      "name",
      "aisle",
      "store",
      "unit",
      "pack_size",
      "pack_label",
      "unit_cost",
      "allergen_tags",
      "diet_tags",
      "is_staple",
    ],
    entries.map((entry) => [
      sqlText(entry.id),
      sqlText(entry.name),
      sqlText(entry.aisle),
      sqlText(entry.store),
      sqlText(entry.unit),
      sqlNumber(entry.packSize),
      sqlText(entry.packLabel),
      sqlNumber(entry.unitCost),
      sqlArray(ordered(entry.allergens, ALLERGEN_TAGS)),
      sqlArray(ordered(entry.diet, DIET_TAGS)),
      entry.staple === true ? "true" : "false",
    ]),
  );
}

export function recipesSql(recipes: readonly SeedRecipe[], rows: readonly SeedRecipeIngredient[]): string {
  const recipeInsert = insert(
    "public.recipes",
    [
      "id",
      "title",
      "meal_type",
      "cuisine",
      "main_protein",
      "prep_min",
      "cook_min",
      "servings",
      "cost",
      "equipment",
      "tags",
      "method",
      "prep_steps",
      "source",
      "source_url",
    ],
    recipes.map((recipe) => [
      sqlText(recipe.id),
      sqlText(recipe.title),
      sqlText(recipe.mealType),
      sqlText(recipe.cuisine),
      sqlText(recipe.mainProtein),
      sqlNumber(recipe.prepMin),
      sqlNumber(recipe.cookMin),
      sqlNumber(recipe.servings),
      sqlNumber(recipe.cost),
      sqlArray(recipe.equipment),
      sqlArray(recipe.tags),
      sqlText(recipe.method),
      `${sqlText(JSON.stringify(recipe.prepSteps))}::jsonb`,
      sqlText(recipe.source),
      recipe.sourceUrl === null ? "null" : sqlText(recipe.sourceUrl),
    ]),
  );
  const rowInsert = insert(
    "public.recipe_ingredients",
    ["id", "recipe_id", "ingredient_id", "role", "qty", "unit", "display", "position"],
    rows.map((row) => [
      sqlText(row.id),
      sqlText(row.recipeId),
      sqlText(row.ingredientId),
      sqlText(row.role),
      row.role === "primary" ? sqlNumber(row.qty) : "null",
      row.role === "primary" ? sqlText(row.unit) : "null",
      sqlText(row.display),
      sqlNumber(row.position),
    ]),
  );
  return `${recipeInsert}\n${rowInsert}`;
}
