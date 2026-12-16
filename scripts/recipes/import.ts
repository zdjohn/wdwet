import { createHash } from "node:crypto";
import type { BaseUnit, Equipment, MainProtein } from "../../lib/domain/food-tags.ts";
import type { Catalog } from "./catalog/index.ts";
import type { CatalogEntry, Measure } from "./catalog/types.ts";
import {
  deriveEquipment,
  derivePrepSteps,
  deriveTimes,
  kebabTag,
  MEAL_TYPES,
  type MealType,
} from "./derive.ts";
import {
  extractParens,
  nameKey,
  nameVariants,
  parseQuantity,
  splitConjunctions,
  splitLine,
  splitOptions,
  strippedKeys,
  stripServingPhrase,
  type Quantity,
} from "./parse-line.ts";
import type { PrepStep, RecipeSource, SourceRecipe } from "./source.ts";

export const IGNORED_INGREDIENTS: ReadonlyMap<string, string> = new Map([
  ["water", "water is not bought"],
  ["ice", "ice is not bought"],
  ["leftover curry", "leftovers are not bought"],
  ["skip", "marks the ingredient as optional"],
]);

export type SeedRecipe = {
  readonly id: string;
  readonly title: string;
  readonly mealType: MealType;
  readonly cuisine: string;
  readonly mainProtein: MainProtein;
  readonly prepMin: number;
  readonly cookMin: number;
  readonly servings: number;
  readonly cost: number;
  readonly equipment: readonly Equipment[];
  readonly tags: readonly string[];
  readonly sourceTags: readonly string[];
  readonly method: string;
  readonly prepSteps: readonly PrepStep[];
  readonly source: RecipeSource;
  readonly sourceUrl: string | null;
};

type RowBase = {
  readonly id: string;
  readonly recipeId: string;
  readonly ingredientId: string;
  readonly display: string;
  readonly position: number;
};

export type SeedRecipeIngredient =
  | (RowBase & { readonly role: "primary"; readonly qty: number; readonly unit: BaseUnit })
  | (RowBase & { readonly role: "alternative" });

export type IgnoredPart = {
  readonly recipe: string;
  readonly line: string;
  readonly text: string;
  readonly reason: string;
};

export type ImportError = {
  readonly recipe: string;
  readonly line: string;
  readonly message: string;
};

export type ImportStats = {
  readonly linesParsed: number;
  readonly partsParsed: number;
  readonly ignored: readonly IgnoredPart[];
};

export type ImportResult =
  | {
      readonly kind: "ok";
      readonly ingredients: readonly CatalogEntry[];
      readonly recipes: readonly SeedRecipe[];
      readonly recipeIngredients: readonly SeedRecipeIngredient[];
      readonly stats: ImportStats;
    }
  | { readonly kind: "error"; readonly errors: readonly ImportError[] };

type Resolution =
  | {
      readonly kind: "entry";
      readonly entry: CatalogEntry;
      readonly key: string;
      readonly impliedMeasure: Measure | null;
    }
  | { readonly kind: "ignored"; readonly reason: string; readonly key: string }
  | { readonly kind: "unknown" };

type Mention =
  | { readonly kind: "primary"; readonly entry: CatalogEntry; readonly qty: number; readonly display: string }
  | { readonly kind: "alternative"; readonly entry: CatalogEntry; readonly display: string };

type PartOutcome = {
  readonly mentions: readonly Mention[];
  readonly ignored: readonly { readonly text: string; readonly reason: string }[];
  readonly errors: readonly string[];
};

type Conversion =
  { readonly kind: "ok"; readonly qty: number } | { readonly kind: "error"; readonly message: string };

const UNKNOWN: Resolution = { kind: "unknown" };

const DEFAULT_FACTORS: Partial<Record<Measure, { readonly unit: BaseUnit; readonly factor: number }>> = {
  g: { unit: "g", factor: 1 },
  kg: { unit: "g", factor: 1000 },
  ml: { unit: "ml", factor: 1 },
  l: { unit: "ml", factor: 1000 },
  tsp: { unit: "ml", factor: 5 },
  tbsp: { unit: "ml", factor: 15 },
  cup: { unit: "ml", factor: 250 },
  each: { unit: "each", factor: 1 },
};

export function stableUuid(name: string): string {
  const hex = createHash("sha1").update(name).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

export function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

function exact(catalog: Catalog, key: string, impliedMeasure: Measure | null): Resolution {
  const reason = IGNORED_INGREDIENTS.get(key);
  if (reason !== undefined) {
    return { kind: "ignored", reason, key };
  }
  const entry = catalog.byKey.get(key);
  return entry === undefined ? UNKNOWN : { kind: "entry", entry, key, impliedMeasure };
}

function byVariants(catalog: Catalog, name: string): Resolution {
  for (const variant of nameVariants(name)) {
    const found = exact(catalog, variant.key, variant.impliedMeasure);
    if (found.kind !== "unknown") {
      return found;
    }
  }
  return UNKNOWN;
}

function suffixCandidates(name: string, next: string): string[] {
  const nextWords = nameKey(next).split(" ");
  const candidates: string[] = [];
  for (const own of strippedKeys(name)) {
    for (let start = 1; start < nextWords.length; start += 1) {
      candidates.push(`${own} ${nextWords.slice(start).join(" ")}`);
    }
  }
  return candidates;
}

function borrowedCandidates(name: string, siblingKey: string): string[] {
  const siblingWords = siblingKey.split(" ");
  const candidates: string[] = [];
  for (const own of strippedKeys(name)) {
    const ownWords = own.split(" ");
    for (let start = 0; start < siblingWords.length; start += 1) {
      for (let end = siblingWords.length; end > start; end -= 1) {
        const borrowed = siblingWords.slice(start, end).join(" ");
        candidates.push(`${borrowed} ${own}`, `${own} ${borrowed}`);
        if (ownWords.length > 1) {
          candidates.push(`${ownWords.slice(0, -1).join(" ")} ${borrowed} ${ownWords.at(-1) ?? ""}`);
        }
      }
    }
  }
  return candidates;
}

function resolveName(
  catalog: Catalog,
  name: string,
  next: string | null,
  siblingKeys: readonly string[],
): Resolution {
  if (next !== null) {
    for (const candidate of suffixCandidates(name, next)) {
      const found = exact(catalog, candidate, null);
      if (found.kind !== "unknown") {
        return found;
      }
    }
  }
  const direct = byVariants(catalog, name);
  if (direct.kind !== "unknown") {
    return direct;
  }
  for (const siblingKey of siblingKeys) {
    for (const candidate of borrowedCandidates(name, siblingKey)) {
      const found = byVariants(catalog, candidate);
      if (found.kind !== "unknown") {
        return found;
      }
    }
  }
  return UNKNOWN;
}

function convert(
  entry: CatalogEntry,
  quantity: Quantity | null,
  impliedMeasure: Measure | null,
  servings: number,
): Conversion {
  if (quantity === null) {
    if (entry.unquantified === undefined) {
      return { kind: "error", message: `has no quantity and "${entry.id}" has no unquantified default` };
    }
    const qty = entry.unquantified.qty * (entry.unquantified.per === "serve" ? servings : 1);
    return { kind: "ok", qty };
  }
  const measure = quantity.measure ?? impliedMeasure ?? "each";
  const own = entry.measures?.[measure];
  const fallback = DEFAULT_FACTORS[measure];
  const factor =
    own ?? (fallback !== undefined && fallback.unit === entry.unit ? fallback.factor : undefined);
  if (factor === undefined) {
    return {
      kind: "error",
      message: `"${entry.id}" (base unit ${entry.unit}) has no conversion for "${measure}"`,
    };
  }
  return { kind: "ok", qty: quantity.amount * factor };
}

function resolvePart(
  catalog: Catalog,
  body: string,
  display: string,
  next: string | null,
  servings: number,
): PartOutcome {
  const parens = extractParens(body);
  const text = stripServingPhrase(parens.text);
  const parsed = parseQuantity(text);
  const whole = byVariants(catalog, parsed.rest);
  const pieces = whole.kind === "unknown" ? splitConjunctions(parsed.rest) : [parsed.rest];
  if (pieces.length > 1) {
    if (parens.alternatives.length > 0 || parens.weight !== null) {
      return {
        mentions: [],
        ignored: [],
        errors: [`"${display}" mixes "and" with a bracketed alternative or weight`],
      };
    }
    const quantityText = text.slice(0, text.length - parsed.rest.length);
    const outcomes = pieces.map((piece, index) => {
      const pieceBody = index === 0 ? `${quantityText}${piece}` : piece;
      return resolvePart(catalog, pieceBody, pieceBody, null, servings);
    });
    return {
      mentions: outcomes.flatMap((outcome) => outcome.mentions),
      ignored: outcomes.flatMap((outcome) => outcome.ignored),
      errors: outcomes.flatMap((outcome) => outcome.errors),
    };
  }
  const options = whole.kind === "unknown" ? splitOptions(parsed.rest) : [parsed.rest];
  const alternatives = [
    ...options.slice(1).map((option) => parseQuantity(option).rest),
    ...parens.alternatives.map((option) => parseQuantity(option).rest),
  ];
  const names = [options[0] ?? "", ...alternatives];
  const mentions: Mention[] = [];
  const ignored: { text: string; reason: string }[] = [];
  const errors: string[] = [];
  const resolvedKeys: string[] = [];
  names.forEach((name, index) => {
    const following =
      index === 0 ? (names[1] ?? next) : index < options.length - 1 ? (names[index + 1] ?? null) : null;
    const resolution = resolveName(catalog, name, following, resolvedKeys);
    if (resolution.kind === "unknown") {
      errors.push(`no catalog entry matches "${name}"`);
      return;
    }
    resolvedKeys.push(resolution.key);
    if (resolution.kind === "ignored") {
      ignored.push({ text: name, reason: resolution.reason });
      return;
    }
    if (index > 0) {
      mentions.push({ kind: "alternative", entry: resolution.entry, display: name });
      return;
    }
    const primary = resolvePrimary(catalog, resolution, name, parsed.quantity, parens.weight, servings);
    if (primary.kind === "error") {
      errors.push(`"${display}" ${primary.message}`);
    } else {
      mentions.push({ kind: "primary", entry: primary.entry, qty: primary.qty, display });
    }
  });
  return { mentions, ignored, errors };
}

function resolvePrimary(
  catalog: Catalog,
  resolution: Extract<Resolution, { kind: "entry" }>,
  name: string,
  quantity: Quantity | null,
  weight: Quantity | null,
  servings: number,
):
  | { readonly kind: "ok"; readonly entry: CatalogEntry; readonly qty: number }
  | { readonly kind: "error"; readonly message: string } {
  if (weight !== null) {
    const byWeight = convert(resolution.entry, weight, null, servings);
    if (byWeight.kind === "ok") {
      return { kind: "ok", entry: resolution.entry, qty: byWeight.qty };
    }
  }
  const direct = convert(resolution.entry, quantity, resolution.impliedMeasure, servings);
  if (direct.kind === "ok") {
    return { kind: "ok", entry: resolution.entry, qty: direct.qty };
  }
  if (quantity !== null && quantity.measure !== null) {
    const container = exact(catalog, nameKey(`${quantity.measure} ${name}`), null);
    if (container.kind === "entry") {
      const counted = convert(
        container.entry,
        { amount: quantity.amount, measure: null },
        container.impliedMeasure,
        servings,
      );
      if (counted.kind === "ok") {
        return { kind: "ok", entry: container.entry, qty: counted.qty };
      }
    }
  }
  return direct;
}

type Accumulator = {
  entry: CatalogEntry;
  role: "primary" | "alternative";
  qty: number;
  displays: string[];
  position: number;
};

function mainProtein(rows: readonly Accumulator[]): MainProtein {
  let best: { protein: MainProtein; grams: number } | null = null;
  for (const row of rows) {
    const protein = row.entry.protein;
    if (row.role !== "primary" || protein === undefined) {
      continue;
    }
    const grams = row.entry.unit === "each" ? row.qty * (row.entry.gramsEach ?? 0) : row.qty;
    if (best === null || grams > best.grams) {
      best = { protein, grams };
    }
  }
  return best?.protein ?? "vegetable";
}

function recipeCost(rows: readonly Accumulator[]): number {
  let total = 0;
  for (const row of rows) {
    if (row.role === "primary" && row.entry.staple !== true) {
      total += (row.qty / row.entry.packSize) * row.entry.unitCost;
    }
  }
  return roundTo2(total);
}

function escapeForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type MethodFoodDecision = { readonly contains: boolean; readonly why: string };
export type MethodFoods = Readonly<Record<string, Readonly<Record<string, MethodFoodDecision>>>>;

export type MethodFood = { readonly entry: CatalogEntry; readonly listedUnderShorterName: boolean };

function singularWords(text: string): string[] {
  return text
    .split(/[^a-z]+/)
    .filter((word) => word !== "")
    .map((word) => word.replace(/(es|s|e)$/, ""));
}

export function methodOnlyFoods(
  catalog: Catalog,
  method: string,
  rows: readonly { readonly entry: CatalogEntry }[],
): MethodFood[] {
  const covered = new Set(rows.flatMap((row) => [...row.entry.allergens, ...row.entry.diet]));
  const rowIds = new Set(rows.map((row) => row.entry.id));
  const rowNames = [...catalog.byKey]
    .filter(([, entry]) => rowIds.has(entry.id))
    .map(([key]) => singularWords(key));
  const found = new Map<string, MethodFood>();
  let text = method.toLowerCase();
  const longestFirst = [...catalog.byKey].sort(
    ([left], [right]) => right.length - left.length || (left < right ? -1 : 1),
  );
  for (const [key, entry] of longestFirst) {
    const pattern = new RegExp(`(^|[^a-z])${escapeForPattern(key)}(es|s|ed)?(?![a-z])`, "g");
    if (!pattern.test(text)) {
      continue;
    }
    text = text.replace(pattern, "$1#");
    const tags = [...entry.allergens, ...entry.diet];
    const unseen = tags.length === 0 ? !rowIds.has(entry.id) : tags.some((tag) => !covered.has(tag));
    if (!unseen || found.has(entry.id)) {
      continue;
    }
    const wanted = singularWords(key);
    const listedUnderShorterName = rowNames.some(
      (name) =>
        name.length >= wanted.length &&
        wanted.every((word, index) => name.at(index - wanted.length) === word),
    );
    found.set(entry.id, { entry, listedUnderShorterName });
  }
  return [...found.values()].sort((left, right) => (left.entry.id < right.entry.id ? -1 : 1));
}

export function importRecipes(
  sources: readonly SourceRecipe[],
  catalog: Catalog,
  methodFoods: MethodFoods = {},
): ImportResult {
  const errors: ImportError[] = [];
  const ignored: IgnoredPart[] = [];
  const recipes: SeedRecipe[] = [];
  const rows: SeedRecipeIngredient[] = [];
  const used = new Set<string>();
  const titles = new Set<string>();
  let linesParsed = 0;
  let partsParsed = 0;
  for (const key of IGNORED_INGREDIENTS.keys()) {
    const clash = catalog.byKey.get(key);
    if (clash !== undefined) {
      errors.push({
        recipe: "(catalog)",
        line: key,
        message: `ignored name "${key}" is also an alias of ${clash.id}`,
      });
    }
  }
  for (const source of sources) {
    const titleKey = source.title.toLowerCase();
    if (titles.has(titleKey)) {
      errors.push({
        recipe: source.title,
        line: "",
        message: `duplicate recipe title (from ${source.file})`,
      });
      continue;
    }
    titles.add(titleKey);
    const recipeId = stableUuid(`recipe:${source.source}:${source.title}`);
    const accumulated = new Map<string, Accumulator>();
    for (const line of source.ingredients) {
      linesParsed += 1;
      const parts = splitLine(line).parts;
      if (parts.length === 0) {
        errors.push({ recipe: source.title, line, message: "line has no ingredient" });
      }
      parts.forEach((part, index) => {
        partsParsed += 1;
        const nextPart = parts[index + 1];
        const next =
          nextPart !== undefined && nextPart.joiner === "+"
            ? parseQuantity(extractParens(nextPart.body).text).rest
            : null;
        const outcome = resolvePart(catalog, part.body, part.display, next, source.serves);
        for (const message of outcome.errors) {
          errors.push({ recipe: source.title, line, message });
        }
        for (const skip of outcome.ignored) {
          ignored.push({ recipe: source.title, line, text: skip.text, reason: skip.reason });
        }
        for (const mention of outcome.mentions) {
          const existing = accumulated.get(mention.entry.id);
          if (existing === undefined) {
            accumulated.set(mention.entry.id, {
              entry: mention.entry,
              role: mention.kind,
              qty: mention.kind === "primary" ? mention.qty : 0,
              displays: [mention.display],
              position: accumulated.size,
            });
          } else if (mention.kind === "primary") {
            if (existing.role === "alternative") {
              existing.role = "primary";
              existing.qty = mention.qty;
              existing.displays = [mention.display];
            } else {
              existing.qty += mention.qty;
              existing.displays.push(mention.display);
            }
          } else if (existing.role === "alternative" && !existing.displays.includes(mention.display)) {
            existing.displays.push(mention.display);
          }
        }
      });
    }
    const decisions = methodFoods[source.title] ?? {};
    const named = methodOnlyFoods(catalog, source.method, [...accumulated.values()]);
    for (const { entry, listedUnderShorterName } of named) {
      const decision = decisions[entry.id];
      const untagged = entry.allergens.length + entry.diet.length === 0;
      const contains = decision?.contains ?? (untagged && !listedUnderShorterName);
      if (decision === undefined && !untagged && !listedUnderShorterName) {
        errors.push({
          recipe: source.title,
          line: "(method)",
          message: `the method names "${entry.id}", which no ingredient line covers; record a decision in scripts/recipes/method-foods.ts`,
        });
      } else if (contains) {
        accumulated.set(entry.id, {
          entry,
          role: "alternative",
          qty: 0,
          displays: [`${entry.name.toLowerCase()} (named in the method)`],
          position: accumulated.size,
        });
      }
    }
    for (const id of Object.keys(decisions)) {
      if (!named.some(({ entry }) => entry.id === id)) {
        errors.push({
          recipe: source.title,
          line: "(method)",
          message: `scripts/recipes/method-foods.ts lists "${id}", but the method no longer names it`,
        });
      }
    }
    const recipeRows = [...accumulated.values()];
    if (!recipeRows.some((row) => row.role === "primary")) {
      errors.push({ recipe: source.title, line: "", message: "recipe has no primary ingredient" });
      continue;
    }
    for (const row of recipeRows) {
      used.add(row.entry.id);
      const base = {
        id: stableUuid(`recipe-ingredient:${recipeId}:${row.entry.id}`),
        recipeId,
        ingredientId: row.entry.id,
        display: row.displays.join("; "),
        position: row.position,
      };
      if (row.role === "primary") {
        const qty = roundTo2(row.qty);
        if (qty <= 0) {
          errors.push({
            recipe: source.title,
            line: base.display,
            message: `quantity of "${row.entry.id}" rounds to 0`,
          });
        }
        rows.push({ ...base, role: "primary", qty, unit: row.entry.unit });
      } else {
        rows.push({ ...base, role: "alternative" });
      }
    }
    const times = deriveTimes(source);
    recipes.push({
      id: recipeId,
      title: source.title,
      mealType: MEAL_TYPES[source.category],
      cuisine: source.origins[0] ?? "",
      mainProtein: mainProtein(recipeRows),
      prepMin: times.prepMin,
      cookMin: times.cookMin,
      servings: source.serves,
      cost: recipeCost(recipeRows),
      equipment: deriveEquipment(source.method),
      tags: source.tags.map(kebabTag),
      sourceTags: source.tags,
      method: source.method,
      prepSteps: derivePrepSteps(source),
      source: source.source,
      sourceUrl: source.sourceUrl,
    });
  }
  if (errors.length > 0) {
    return { kind: "error", errors };
  }
  const byId = (a: { readonly id: string }, b: { readonly id: string }) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  return {
    kind: "ok",
    ingredients: catalog.entries.filter((entry) => used.has(entry.id) || entry.keep === true),
    recipes: [...recipes].sort(byId),
    recipeIngredients: [...rows].sort(byId),
    stats: { linesParsed, partsParsed, ignored },
  };
}
