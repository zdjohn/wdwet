import { field, isObject, Problems, unknownKeys } from "./read.ts";

export type RecipeSource = "notion" | "added";

export const CATEGORIES = ["Breakfast", "Dinner", "School Lunch"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PREP_TIMINGS = ["weekend", "night_before"] as const;
export type PrepTiming = (typeof PREP_TIMINGS)[number];

export type PrepStep = {
  readonly timing: PrepTiming;
  readonly description: string;
};

export type SourceRecipe = {
  readonly source: RecipeSource;
  readonly file: string;
  readonly title: string;
  readonly category: Category;
  readonly origins: readonly string[];
  readonly totalMinutes: number;
  readonly split: { readonly prep: number; readonly cook: number } | null;
  readonly serves: number;
  readonly tags: readonly string[];
  readonly ingredients: readonly string[];
  readonly method: string;
  readonly sourceUrl: string | null;
  readonly prepSteps: readonly PrepStep[] | null;
};

export type SourceResult =
  | { readonly kind: "ok"; readonly recipes: readonly SourceRecipe[] }
  | { readonly kind: "error"; readonly errors: readonly string[] };

const RECIPE_KEYS = new Set([
  "source_url",
  "name",
  "category",
  "origin",
  "total_minutes",
  "serves",
  "tags",
  "ingredients",
  "method",
  "calories_per_serve",
  "protein_g_per_serve",
  "nutrition_rating",
  "nutrition_notes",
  "prep_minutes",
  "cook_minutes",
  "prep_steps",
]);

function parseSplit(raw: object, where: string, problems: Problems): SourceRecipe["split"] {
  const prepValue = field(raw, "prep_minutes");
  const cookValue = field(raw, "cook_minutes");
  if (prepValue === undefined && cookValue === undefined) {
    return null;
  }
  if (prepValue === undefined || cookValue === undefined) {
    problems.add(`${where}: "prep_minutes" and "cook_minutes" must be given together`);
    return null;
  }
  const isMinutes = (value: number) => Number.isInteger(value) && value >= 0;
  return {
    prep: problems.number(raw, "prep_minutes", where, isMinutes, "that is a whole number of at least 0"),
    cook: problems.number(raw, "cook_minutes", where, isMinutes, "that is a whole number of at least 0"),
  };
}

function parsePrepSteps(raw: object, where: string, problems: Problems): PrepStep[] | null {
  const value = field(raw, "prep_steps");
  if (value === undefined) {
    return null;
  }
  if (!Array.isArray(value)) {
    problems.add(`${where}: "prep_steps" must be an array`);
    return null;
  }
  const steps: PrepStep[] = [];
  value.forEach((item: unknown, index) => {
    const label = `${where} prep_steps[${index}]`;
    if (!isObject(item)) {
      problems.add(`${label}: must be an object`);
      return;
    }
    const timing = problems.member(item, "timing", label, PREP_TIMINGS);
    const description = problems.string(item, "description", label);
    if (timing !== null && description.length > 0) {
      steps.push({ timing, description: description.trim() });
    }
  });
  return steps;
}

function parseRecipe(
  raw: unknown,
  source: RecipeSource,
  file: string,
  index: number,
  problems: Problems,
): SourceRecipe | null {
  const where = `${file}[${index}]`;
  if (!isObject(raw)) {
    problems.add(`${where}: recipe must be an object`);
    return null;
  }
  const before = problems.list.length;
  for (const key of unknownKeys(raw, RECIPE_KEYS)) {
    problems.add(`${where}: unknown field "${key}"`);
  }
  const title = problems.string(raw, "name", where).trim();
  const label = `${where} "${title}"`;
  if (title.length > 120) {
    problems.add(`${label}: title is longer than 120 characters`);
  }
  const category = problems.member(raw, "category", label, CATEGORIES);
  const origins = problems.stringArray(raw, "origin", label).map((origin) => origin.trim());
  if (origins.length === 0) {
    problems.add(`${label}: "origin" needs at least one cuisine`);
  }
  if ((origins[0] ?? "").length > 40) {
    problems.add(`${label}: first origin is longer than 40 characters`);
  }
  const totalMinutes = problems.number(
    raw,
    "total_minutes",
    label,
    (value) => Number.isInteger(value) && value > 0,
    "that is a whole number above 0",
  );
  const serves = problems.number(raw, "serves", label, (value) => value > 0 && value < 1000, "above 0");
  const tags = problems.stringArray(raw, "tags", label);
  for (const tag of tags) {
    if (!/[A-Za-z0-9]/.test(tag)) {
      problems.add(`${label}: tag "${tag}" has no letters or digits`);
    }
  }
  const ingredients = problems.stringArray(raw, "ingredients", label);
  if (ingredients.length === 0) {
    problems.add(`${label}: "ingredients" is empty`);
  }
  const method = problems.string(raw, "method", label);
  const sourceUrl = problems.optionalString(raw, "source_url", label);
  const split = parseSplit(raw, label, problems);
  const prepSteps = parsePrepSteps(raw, label, problems);
  if (source === "added") {
    if (category !== null && category !== "Dinner") {
      problems.add(`${label}: added recipes must have category "Dinner"`);
    }
    if (sourceUrl !== null) {
      problems.add(`${label}: added recipes have no "source_url"`);
    }
  } else if (split !== null || prepSteps !== null) {
    problems.add(`${label}: Notion recipes do not carry prep_minutes, cook_minutes or prep_steps`);
  }
  if (category === null || problems.list.length > before) {
    return null;
  }
  return {
    source,
    file,
    title,
    category,
    origins,
    totalMinutes,
    split,
    serves,
    tags,
    ingredients,
    method,
    sourceUrl,
    prepSteps,
  };
}

export function parseSourceFile(raw: unknown, source: RecipeSource, file: string): SourceResult {
  if (!Array.isArray(raw)) {
    return { kind: "error", errors: [`${file}: must contain a JSON array of recipes`] };
  }
  const problems = new Problems();
  const recipes: SourceRecipe[] = [];
  raw.forEach((item: unknown, index) => {
    const recipe = parseRecipe(item, source, file, index, problems);
    if (recipe !== null) {
      recipes.push(recipe);
    }
  });
  return problems.list.length > 0 ? { kind: "error", errors: problems.list } : { kind: "ok", recipes };
}
