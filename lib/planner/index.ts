import { addDays, WEEKDAY_NAMES, weekdayOf, type IsoDate, type Seven } from "@/lib/dates";
import { countExclusions, findExclusions, hardRulesFor, ruleExclusions } from "@/lib/planner/exclusions";
import { allExcludedMessage, reasonsFor } from "@/lib/planner/reasons";
import { costToCook, scoreRecipe } from "@/lib/planner/score";
import { buildSlots, round2 } from "@/lib/planner/slots";
import type {
  CookSlot,
  Exclusion,
  Night,
  PairedLeftoversSlot,
  PlannerInput,
  PlannerRecipe,
  RecipeVerdict,
  ScoreBreakdown,
  Slot,
  SwapResult,
  UnfilledCause,
  WeekPlan,
} from "@/lib/planner/types";

export type * from "@/lib/planner/types";

type Directive =
  | { readonly kind: "keep"; readonly recipeId: string; readonly locked: boolean }
  | { readonly kind: "fill" }
  | { readonly kind: "swap"; readonly currentRecipeId: string | null };

type Choice = { readonly recipe: PlannerRecipe; readonly locked: boolean };
type Gap = { readonly cause: UnfilledCause; readonly message: string };
type Ranked = { readonly recipe: PlannerRecipe; readonly score: ScoreBreakdown };

function byScoreThenId(left: Ranked, right: Ranked): number {
  return right.score.total - left.score.total || left.recipe.id.localeCompare(right.recipe.id);
}

function familyOf(recipe: PlannerRecipe): string {
  return recipe.copiedFrom ?? recipe.id;
}

function isCookSlot(slot: Slot): slot is CookSlot {
  return slot.kind === "cook";
}

function nonEmptyExclusions(exclusions: readonly Exclusion[]): readonly [Exclusion, ...Exclusion[]] | null {
  const [first, ...rest] = exclusions;
  return first === undefined ? null : [first, ...rest];
}

const LEFT_OPEN_MESSAGE = "Left open. Swap in a dinner, or sort this night out yourselves.";

function fillWeek(
  input: PlannerInput,
  directiveFor: (slot: CookSlot) => Directive,
  options: { readonly keepOpenNights: boolean },
): WeekPlan {
  const keptOpen = new Set<IsoDate>(options.keepOpenNights ? input.leftOpen : []);
  const slots = buildSlots(input);
  const recipes = [...input.recipes].sort((left, right) => left.id.localeCompare(right.id));
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const replacedByCopy = new Set(
    recipes.flatMap((recipe) => (recipe.copiedFrom === null ? [] : [recipe.copiedFrom])),
  );
  const slotByDate = new Map<IsoDate, Slot>(slots.map((slot) => [slot.date, slot]));
  const cookSlots = slots.filter(isCookSlot);
  const totalServingsToCook = cookSlots.reduce((sum, slot) => sum + slot.servingsToCook, 0);

  const chosen = new Map<IsoDate, Choice>();
  const gaps = new Map<IsoDate, Gap>();
  const toFill: { slot: CookSlot; directive: Exclude<Directive, { kind: "keep" }> }[] = [];

  for (const slot of cookSlots) {
    const weekday = WEEKDAY_NAMES[slot.weekday];
    if (slot.servings === 0) {
      gaps.set(slot.date, {
        cause: { kind: "nobody_home" },
        message: `Nobody is home for dinner on ${weekday}.`,
      });
      continue;
    }
    const directive = directiveFor(slot);
    if (directive.kind === "fill" && keptOpen.has(slot.date)) {
      gaps.set(slot.date, { cause: { kind: "left_open" }, message: LEFT_OPEN_MESSAGE });
      continue;
    }
    if (directive.kind !== "keep") {
      toFill.push({ slot, directive });
      continue;
    }
    const recipe = recipeById.get(directive.recipeId);
    if (recipe === undefined) {
      gaps.set(slot.date, {
        cause: { kind: "kept_recipe_missing", recipeId: directive.recipeId },
        message: `The recipe planned for ${weekday} is no longer available. Swap in another one.`,
      });
      continue;
    }
    const exclusions = nonEmptyExclusions(findExclusions(input, slot, recipe));
    if (exclusions !== null) {
      gaps.set(slot.date, {
        cause: { kind: "kept_meal_excluded", recipeId: recipe.id, exclusions },
        message: `${recipe.title} no longer fits ${weekday}: ${exclusions[0].text}. Swap in another recipe.`,
      });
      continue;
    }
    chosen.set(slot.date, { recipe, locked: directive.locked });
  }

  const eatenOn = (date: IsoDate): PlannerRecipe | undefined => {
    const slot = slotByDate.get(date);
    if (slot === undefined) {
      return undefined;
    }
    const cookDate = slot.kind === "cook" ? slot.date : slot.sourceDate;
    return cookDate === null ? undefined : chosen.get(cookDate)?.recipe;
  };

  const neighboursOf = (slot: CookSlot): PlannerRecipe[] => {
    const eating = new Set<IsoDate>([slot.date, ...slot.feeds]);
    const neighbours: PlannerRecipe[] = [];
    for (const date of eating) {
      for (const adjacent of [addDays(date, -1), addDays(date, 1)]) {
        const recipe = eating.has(adjacent) ? undefined : eatenOn(adjacent);
        if (recipe !== undefined) {
          neighbours.push(recipe);
        }
      }
    }
    return neighbours;
  };

  toFill.sort(
    (left, right) =>
      left.slot.maxMinutes - right.slot.maxMinutes ||
      hardRulesFor(input, right.slot).length - hardRulesFor(input, left.slot).length ||
      left.slot.date.localeCompare(right.slot.date),
  );

  for (const { slot, directive } of toFill) {
    const usedElsewhere = new Set([...chosen.values()].map((choice) => familyOf(choice.recipe)));
    const currentId = directive.kind === "swap" ? directive.currentRecipeId : null;
    const open = recipes.filter(
      (recipe) =>
        !usedElsewhere.has(familyOf(recipe)) && recipe.id !== currentId && !replacedByCopy.has(recipe.id),
    );
    const exclusionLists = open.map((recipe) => findExclusions(input, slot, recipe));
    const eligible: Ranked[] = open
      .filter((_, index) => exclusionLists[index]?.length === 0)
      .map((recipe) => ({ recipe, score: scoreRecipe(input, slot, recipe, totalServingsToCook) }))
      .sort(byScoreThenId);

    if (eligible.length === 0) {
      const counts = countExclusions(exclusionLists);
      gaps.set(slot.date, {
        cause: { kind: "all_excluded", recipes: open.length, counts },
        message: allExcludedMessage(slot, counts),
      });
      continue;
    }

    const neighbours = neighboursOf(slot);
    const freshCuisine = (entry: Ranked) =>
      neighbours.every((other) => other.cuisine !== entry.recipe.cuisine);
    const freshProtein = (entry: Ranked) =>
      neighbours.every((other) => other.mainProtein !== entry.recipe.mainProtein);
    const fedSlots = slot.feeds.flatMap((date) => slotByDate.get(date) ?? []);
    const safeForLeftovers = (entry: Ranked) =>
      fedSlots.every((fed) => ruleExclusions(input, fed, entry.recipe).length === 0);

    const tiers = [
      eligible.filter((entry) => safeForLeftovers(entry) && freshCuisine(entry) && freshProtein(entry)),
      eligible.filter((entry) => safeForLeftovers(entry) && freshCuisine(entry)),
      eligible.filter((entry) => freshCuisine(entry) && freshProtein(entry)),
      eligible.filter(freshCuisine),
    ];
    const tier = tiers.find((candidates) => candidates.length > 0);
    if (tier === undefined) {
      gaps.set(slot.date, {
        cause: { kind: "only_repeats", eligible: eligible.length },
        message: `Every recipe that fits ${WEEKDAY_NAMES[slot.weekday]} repeats the cuisine of the night before or after. Swap a neighbouring night first.`,
      });
      continue;
    }

    const current = currentId === null ? undefined : recipeById.get(currentId);
    const currentRank: Ranked | undefined =
      current === undefined
        ? undefined
        : { recipe: current, score: scoreRecipe(input, slot, current, totalServingsToCook) };
    const next =
      currentRank === undefined ? undefined : tier.find((entry) => byScoreThenId(currentRank, entry) < 0);
    const pick = next ?? tier[0];
    if (pick !== undefined) {
      chosen.set(slot.date, { recipe: pick.recipe, locked: false });
    }
  }

  const nightFor = (slot: Slot): Night => {
    const weekday = WEEKDAY_NAMES[slot.weekday];
    if (slot.kind === "cook") {
      const choice = chosen.get(slot.date);
      const gap = gaps.get(slot.date);
      if (choice === undefined) {
        return {
          kind: "unfilled",
          slot,
          cause: gap?.cause ?? { kind: "only_repeats", eligible: 0 },
          message: gap?.message ?? `Nothing is planned for ${weekday}.`,
        };
      }
      return {
        kind: "cooked",
        slot,
        recipeId: choice.recipe.id,
        locked: choice.locked,
        cost: costToCook(choice.recipe, slot),
        score: scoreRecipe(input, slot, choice.recipe, totalServingsToCook),
        reasons: reasonsFor(input, slot, choice.recipe, choice.locked),
      };
    }

    if (slot.servings === 0) {
      return {
        kind: "unfilled",
        slot,
        cause: { kind: "nobody_home" },
        message: `Nobody is home for dinner on ${weekday}.`,
      };
    }
    if (keptOpen.has(slot.date)) {
      return { kind: "unfilled", slot, cause: { kind: "left_open" }, message: LEFT_OPEN_MESSAGE };
    }
    const sourceDate = slot.sourceDate;
    if (sourceDate === null) {
      return {
        kind: "unfilled",
        slot,
        cause: { kind: "no_leftovers_source" },
        message: `Nothing is cooked earlier in the week to have as leftovers on ${weekday}. Use up what's in the fridge.`,
      };
    }
    const source = chosen.get(sourceDate);
    const sourceDay = WEEKDAY_NAMES[weekdayOf(sourceDate)];
    if (source === undefined) {
      const sourceBroken = gaps.get(sourceDate)?.cause.kind === "kept_meal_excluded";
      return {
        kind: "unfilled",
        slot,
        cause: { kind: "source_unfilled", sourceDate },
        message: sourceBroken
          ? `${sourceDay}'s dinner can't be cooked as planned, so there are no leftovers for ${weekday}.`
          : `${weekday} is a leftovers night, but nothing is planned for ${sourceDay} yet.`,
      };
    }
    const exclusions = nonEmptyExclusions(ruleExclusions(input, slot, source.recipe));
    if (exclusions !== null) {
      return {
        kind: "unfilled",
        slot,
        cause: { kind: "source_breaks_rule", sourceDate, exclusions },
        message: `${sourceDay}'s ${source.recipe.title} can't be ${weekday}'s leftovers: ${exclusions[0].text}.`,
      };
    }
    const paired: PairedLeftoversSlot = { ...slot, sourceDate };
    return {
      kind: "leftovers",
      slot: paired,
      recipeId: source.recipe.id,
      reasons: [{ kind: "leftovers", text: `Leftovers from ${sourceDay}'s ${source.recipe.title}` }],
    };
  };

  const [mon, tue, wed, thu, fri, sat, sun] = slots;
  const nights: Seven<Night> = [
    nightFor(mon),
    nightFor(tue),
    nightFor(wed),
    nightFor(thu),
    nightFor(fri),
    nightFor(sat),
    nightFor(sun),
  ];
  return {
    weekStart: mon.date,
    nights,
    estimatedCost: round2(
      nights.reduce((sum, night) => (night.kind === "cooked" ? sum + night.cost : sum), 0),
    ),
  };
}

export function planWeek(input: PlannerInput): WeekPlan {
  return fillWeek(
    input,
    (slot) => {
      const kept = input.draft[slot.date];
      return kept?.locked === true
        ? { kind: "keep", recipeId: kept.recipeId, locked: true }
        : { kind: "fill" };
    },
    { keepOpenNights: false },
  );
}

export function swapNight(args: { readonly input: PlannerInput; readonly date: IsoDate }): SwapResult {
  const { input, date } = args;
  const target = buildSlots(input).find((slot) => slot.date === date);
  if (target === undefined) {
    return { kind: "unchanged", cause: "outside_week", message: "That night is not in this week." };
  }
  const weekday = WEEKDAY_NAMES[target.weekday];
  if (target.kind === "leftovers") {
    return {
      kind: "unchanged",
      cause: "leftovers_night",
      message: `${weekday} is a leftovers night. Swap the night it comes from instead.`,
    };
  }
  if (input.draft[date]?.locked === true) {
    return { kind: "unchanged", cause: "night_locked", message: `${weekday} is locked. Unlock it to swap.` };
  }

  const plan = fillWeek(
    input,
    (slot) => {
      const kept = input.draft[slot.date];
      if (slot.date === date) {
        return { kind: "swap", currentRecipeId: kept?.recipeId ?? null };
      }
      return kept === undefined
        ? { kind: "fill" }
        : { kind: "keep", recipeId: kept.recipeId, locked: kept.locked };
    },
    { keepOpenNights: true },
  );
  const swapped = plan.nights.find((night) => night.slot.date === date);
  if (swapped === undefined || swapped.kind !== "cooked") {
    return {
      kind: "unchanged",
      cause: "no_alternative",
      message: `No other recipe fits ${weekday} right now.`,
    };
  }
  return { kind: "swapped", plan };
}

export function explainRecipe(args: {
  readonly input: PlannerInput;
  readonly date: IsoDate;
  readonly recipeId: string;
}): RecipeVerdict {
  const { input, date, recipeId } = args;
  const slots = buildSlots(input);
  const slot = slots.find((candidate) => candidate.date === date);
  if (slot === undefined) {
    return { kind: "not_scorable", cause: "outside_week", message: "That night is not in this week." };
  }
  if (slot.kind === "leftovers") {
    return { kind: "not_scorable", cause: "leftovers_night", message: "Leftovers nights are not scored." };
  }
  const recipe = input.recipes.find((candidate) => candidate.id === recipeId);
  if (recipe === undefined) {
    return {
      kind: "not_scorable",
      cause: "unknown_recipe",
      message: "That recipe is not a dinner we can plan.",
    };
  }
  const exclusions = nonEmptyExclusions(findExclusions(input, slot, recipe));
  if (exclusions !== null) {
    return { kind: "excluded", slot, exclusions };
  }
  const totalServingsToCook = slots.filter(isCookSlot).reduce((sum, cook) => sum + cook.servingsToCook, 0);
  return {
    kind: "eligible",
    slot,
    score: scoreRecipe(input, slot, recipe, totalServingsToCook),
    reasons: reasonsFor(input, slot, recipe, false),
  };
}

export type SavedMeal =
  | { readonly date: IsoDate; readonly kind: "cook" | "leftovers"; readonly recipeId: string }
  | { readonly date: IsoDate; readonly kind: "unfilled"; readonly recipeId: null };

export type RuleConflict = {
  readonly date: IsoDate;
  readonly kind: "settings_changed" | "unknown_recipe" | "no_ingredients" | "rule";
  readonly message: string;
};

export function findRuleConflicts(args: {
  readonly input: PlannerInput;
  readonly meals: readonly SavedMeal[];
}): RuleConflict[] {
  const { input, meals } = args;
  const slots = buildSlots(input);
  const recipeById = new Map(input.recipes.map((recipe) => [recipe.id, recipe]));
  return [...meals]
    .sort((left, right) => left.date.localeCompare(right.date))
    .flatMap((meal): RuleConflict[] => {
      const slot = slots.find((candidate) => candidate.date === meal.date);
      if (slot === undefined || meal.kind === "unfilled") {
        return [];
      }
      const weekday = WEEKDAY_NAMES[slot.weekday];
      if (meal.kind !== slot.kind) {
        return [
          {
            date: meal.date,
            kind: "settings_changed",
            message: `Your dinner settings for ${weekday} changed after this plan was built.`,
          },
        ];
      }
      const recipe = recipeById.get(meal.recipeId);
      if (recipe === undefined) {
        return [
          {
            date: meal.date,
            kind: "unknown_recipe",
            message: `The recipe planned for ${weekday} is no longer one we can check against your food rules.`,
          },
        ];
      }
      if (!recipe.ingredients.some((ingredient) => ingredient.role === "primary")) {
        return [
          {
            date: meal.date,
            kind: "no_ingredients",
            message: `${recipe.title} has no ingredients listed, so it can't be checked against your food rules.`,
          },
        ];
      }
      const [first] = ruleExclusions(input, slot, recipe);
      return first === undefined
        ? []
        : [
            {
              date: meal.date,
              kind: "rule",
              message: `${recipe.title} no longer fits ${weekday}: ${first.text}.`,
            },
          ];
    });
}
