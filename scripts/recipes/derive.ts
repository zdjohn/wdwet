import type { Equipment } from "../../lib/domain/food-tags.ts";
import type { Category, PrepStep, SourceRecipe } from "./source.ts";

export type MealType = "dinner" | "breakfast" | "school_lunch";

export const MEAL_TYPES: Record<Category, MealType> = {
  Breakfast: "breakfast",
  Dinner: "dinner",
  "School Lunch": "school_lunch",
};

const PREP_SHARE = 1 / 3;
export const PREP_CAP_MINUTES = 15;

export const EQUIPMENT_KEYWORDS: readonly { readonly equipment: Equipment; readonly pattern: RegExp }[] = [
  { equipment: "oven", pattern: /\b(?:oven|bake|baked|roast in)\b/gi },
  { equipment: "microwave", pattern: /\bmicrowave\b/gi },
  { equipment: "rice_cooker", pattern: /\brice cooker\b/gi },
  { equipment: "blender", pattern: /\b(?:blend|blender|blitz|food processor)\b/gi },
  { equipment: "wok", pattern: /\bwok\b/gi },
  { equipment: "steamer", pattern: /(?:^steam\b|\bsteamer\b)/gim },
  { equipment: "slow_cooker", pattern: /\bslow[ -]cook(?:er)?\b/gi },
  { equipment: "pressure_cooker", pattern: /\bpressure[ -]cook(?:er)?\b/gi },
  { equipment: "air_fryer", pattern: /\bair[ -]fr(?:yer|y)\b/gi },
  { equipment: "grill", pattern: /(?<!pan-)\bgrill\b/gi },
];

const NIGHT_BEFORE_PATTERN = /\b(?:marinat\w*|thaw\w*|defrost\w*|overnight)\b/i;
const LONG_SOAK_PATTERN = /\bsoak\w*\b.*\b(?:overnight|hours?)\b/i;

export function kebabTag(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function deriveTimes(recipe: SourceRecipe): { readonly prepMin: number; readonly cookMin: number } {
  if (recipe.split !== null) {
    return { prepMin: recipe.split.prep, cookMin: recipe.split.cook };
  }
  const prepMin = Math.min(PREP_CAP_MINUTES, Math.round(recipe.totalMinutes * PREP_SHARE));
  return { prepMin, cookMin: recipe.totalMinutes - prepMin };
}

export function methodSentences(method: string): string[] {
  return method
    .split(/\n+/)
    .flatMap((line) => line.replace(/^\s*\d+[.)]\s*/, "").split(/(?<=[.!?])\s+(?=[A-Z])/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function isOffered(sentence: string, index: number, length: number): boolean {
  const before = sentence.slice(0, index);
  const after = sentence.slice(index + length);
  return /\bor\s+(?:an?\s+|the\s+)?$/i.test(before) || /^\s+or\b/i.test(after);
}

export function deriveEquipment(method: string): Equipment[] {
  const found = new Set<Equipment>();
  for (const raw of methodSentences(method)) {
    const sentence = raw.replace(/\([^)]*\)/g, " ");
    for (const { equipment, pattern } of EQUIPMENT_KEYWORDS) {
      for (const match of sentence.matchAll(pattern)) {
        if (!isOffered(sentence, match.index, match[0].length)) {
          found.add(equipment);
        }
      }
    }
  }
  return EQUIPMENT_KEYWORDS.map((keyword) => keyword.equipment).filter((equipment) => found.has(equipment));
}

export function derivePrepSteps(recipe: SourceRecipe): PrepStep[] {
  if (recipe.prepSteps !== null) {
    return [...recipe.prepSteps];
  }
  const steps: PrepStep[] = [];
  for (const sentence of methodSentences(recipe.method)) {
    if (NIGHT_BEFORE_PATTERN.test(sentence) || LONG_SOAK_PATTERN.test(sentence)) {
      steps.push({ timing: "night_before", description: sentence });
    }
  }
  if (recipe.tags.some((tag) => kebabTag(tag) === "make-ahead")) {
    steps.push({ timing: "weekend", description: `Cook ${recipe.title} ahead and refrigerate` });
  }
  return steps;
}
