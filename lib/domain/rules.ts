import { FOOD_TAG_SYNONYMS, FOOD_TAGS, type FoodTag } from "@/lib/domain/food-tags";

export type RuleTarget =
  | { readonly kind: "tag"; readonly tag: FoodTag }
  | { readonly kind: "ingredient"; readonly ingredientId: string };

export type ResolvedTarget = { readonly target: RuleTarget; readonly label: string };

export type RuleTargetLookup =
  | { readonly kind: "found"; readonly targets: readonly [ResolvedTarget, ...ResolvedTarget[]] }
  | { readonly kind: "unknown" };

export type NamedIngredient = { readonly id: string; readonly name: string };

export type TaggedIngredient = {
  readonly allergen_tags: readonly string[];
  readonly diet_tags: readonly string[];
};

const BROAD_WORDS: Readonly<Record<string, readonly [FoodTag, ...FoodTag[]]>> = {
  nut: ["peanut", "tree_nut"],
};

const UMBRELLA_TAG = "meat";

function normalise(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function singular(text: string): string {
  return text.endsWith("s") && !text.endsWith("ss") ? text.slice(0, -1) : text;
}

function tagTarget(tag: FoodTag): ResolvedTarget {
  return { target: { kind: "tag", tag }, label: tag.replace("_", " ") };
}

export function resolveRuleTargets(text: string, ingredients: readonly NamedIngredient[]): RuleTargetLookup {
  const wanted = normalise(text);
  if (wanted === "") {
    return { kind: "unknown" };
  }
  const forms = new Set([wanted, singular(wanted)]);

  for (const [word, tags] of Object.entries(BROAD_WORDS)) {
    if (forms.has(word)) {
      const [first, ...rest] = tags;
      return { kind: "found", targets: [tagTarget(first), ...rest.map(tagTarget)] };
    }
  }

  for (const tag of FOOD_TAGS) {
    if (FOOD_TAG_SYNONYMS[tag].some((synonym) => forms.has(synonym))) {
      return { kind: "found", targets: [tagTarget(tag)] };
    }
  }

  const match = ingredients.find((ingredient) => {
    const name = normalise(ingredient.name);
    return forms.has(name) || forms.has(singular(name)) || forms.has(ingredient.id.replace(/-/g, " "));
  });
  if (match !== undefined) {
    return {
      kind: "found",
      targets: [{ target: { kind: "ingredient", ingredientId: match.id }, label: match.name.toLowerCase() }],
    };
  }
  return { kind: "unknown" };
}

export function coveredTags(kind: string, ingredient: TaggedIngredient): string[] {
  if (kind === "allergy" || kind === "medical") {
    return [...ingredient.allergen_tags];
  }
  if (kind === "religious") {
    const specific = ingredient.diet_tags.filter((tag) => tag !== UMBRELLA_TAG);
    return specific.length > 0 ? specific : [...ingredient.diet_tags];
  }
  return [];
}

export function ruleCoverage(rule: {
  readonly kind: string;
  readonly is_hard: boolean;
  readonly ingredients: TaggedIngredient | null;
}): string[] {
  return rule.is_hard && rule.ingredients !== null ? coveredTags(rule.kind, rule.ingredients) : [];
}

export function uncoveredTags(kind: string, ingredient: TaggedIngredient): string[] {
  if (kind !== "allergy" && kind !== "medical") {
    return [];
  }
  return ingredient.diet_tags.filter((tag) => tag !== UMBRELLA_TAG);
}

export function widenedTargets(
  newKind: string,
  existingKind: string,
  ingredient: TaggedIngredient,
): ResolvedTarget[] {
  const already = new Set(coveredTags(existingKind, ingredient));
  const wanted = new Set(coveredTags(newKind, ingredient));
  return FOOD_TAGS.filter((tag) => wanted.has(tag) && !already.has(tag)).map(tagTarget);
}

export function defaultPortionFactor(age: number | undefined): number {
  if (age === undefined || age >= 13) {
    return 1;
  }
  return age < 6 ? 0.5 : 0.75;
}
