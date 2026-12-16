import { toIsoDate, weekdayFromNumber, type IsoDate, type Weekday } from "@/lib/dates";
import { ruleCoverage } from "@/lib/domain/rules";
import { DEFAULT_DINNERS, type DinnerSetting } from "@/lib/domain/dinner";
import type {
  Draft,
  DraftMeal,
  PlannerInput,
  PlannerRecipe,
  RatingValue,
  RecipeHistory,
  WeekEvent,
} from "@/lib/planner/types";

export type PlannerRows = {
  readonly weekStart: IsoDate;
  readonly household: { cuisines: string[]; equipment: string[]; weekly_budget: number | null };
  readonly dinnerSettings: readonly {
    weekday: number;
    mode: "cook" | "leftovers";
    max_minutes: number | null;
  }[];
  readonly members: readonly { id: string; name: string; portion_factor: number; usually_cooks: boolean }[];
  readonly rules: readonly {
    id: string;
    member_id: string | null;
    ingredient_id: string | null;
    tag: string | null;
    label: string;
    kind: string;
    is_hard: boolean;
    ingredients: { allergen_tags: string[]; diet_tags: string[] } | null;
  }[];
  readonly events: readonly {
    member_id: string | null;
    date: string;
    kind: string;
    portions: number | null;
  }[];
  readonly pantry: readonly { ingredient_id: string; use_first: boolean }[];
  readonly checkIn: { requests: string; budget_override: number | null } | null;
  readonly draftMeals: readonly { date: string; kind: string; recipe_id: string | null; locked: boolean }[];
  readonly recipes: readonly {
    id: string;
    title: string;
    cuisine: string;
    main_protein: string;
    prep_min: number;
    cook_min: number;
    servings: number;
    cost: number;
    equipment: string[];
    tags: string[];
    copied_from: string | null;
    recipe_ingredients: readonly {
      ingredient_id: string;
      role: "primary" | "alternative";
      ingredients: { name: string; allergen_tags: string[]; diet_tags: string[]; is_staple: boolean };
    }[];
  }[];
  readonly recipeStates: readonly { recipe_id: string; in_rotation: boolean; not_again: boolean }[];
  readonly cookedBefore: readonly { recipe_id: string | null; date: string }[];
  readonly ratingsBefore: readonly {
    score: number;
    planned_meals: { recipe_id: string | null; date: string };
  }[];
};

function ratingValue(score: number): RatingValue {
  if (score === 1 || score === 2 || score === 3) {
    return score;
  }
  throw new RangeError(`rating out of range: ${score}`);
}

export function toPlannerInput(rows: PlannerRows): PlannerInput {
  const dinners: Record<Weekday, DinnerSetting> = { ...DEFAULT_DINNERS };
  for (const setting of rows.dinnerSettings) {
    dinners[weekdayFromNumber(setting.weekday)] =
      setting.mode === "cook" && setting.max_minutes !== null
        ? { kind: "cook", maxMinutes: setting.max_minutes }
        : { kind: "leftovers" };
  }

  const cookedOn = new Map<string, IsoDate[]>();
  for (const meal of rows.cookedBefore) {
    if (meal.recipe_id !== null) {
      cookedOn.set(meal.recipe_id, [...(cookedOn.get(meal.recipe_id) ?? []), toIsoDate(meal.date)]);
    }
  }
  const ratings = new Map<string, { date: IsoDate; value: RatingValue }[]>();
  for (const rating of rows.ratingsBefore) {
    const recipeId = rating.planned_meals.recipe_id;
    if (recipeId !== null) {
      ratings.set(recipeId, [
        ...(ratings.get(recipeId) ?? []),
        { date: toIsoDate(rating.planned_meals.date), value: ratingValue(rating.score) },
      ]);
    }
  }
  const states = new Map(rows.recipeStates.map((state) => [state.recipe_id, state]));

  const familyMembers = new Map<string, string[]>();
  for (const recipe of rows.recipes) {
    const root = recipe.copied_from ?? recipe.id;
    familyMembers.set(root, [...(familyMembers.get(root) ?? [root]), recipe.id]);
  }
  const historyFor = (recipe: { id: string; copied_from: string | null }): RecipeHistory => {
    const ids = [...new Set(familyMembers.get(recipe.copied_from ?? recipe.id) ?? [recipe.id])];
    return {
      cookedOn: ids.flatMap((id) => cookedOn.get(id) ?? []).sort(),
      ratings: ids.flatMap((id) => ratings.get(id) ?? []),
      inRotation: ids.some((id) => states.get(id)?.in_rotation ?? false),
      notAgain: ids.some((id) => states.get(id)?.not_again ?? false),
    };
  };

  const recipes: PlannerRecipe[] = rows.recipes.map((recipe) => ({
    id: recipe.id,
    title: recipe.title,
    cuisine: recipe.cuisine,
    mainProtein: recipe.main_protein,
    prepMinutes: recipe.prep_min,
    cookMinutes: recipe.cook_min,
    baseServings: recipe.servings,
    baseCost: recipe.cost,
    equipment: recipe.equipment,
    tags: recipe.tags,
    copiedFrom: recipe.copied_from,
    ingredients: recipe.recipe_ingredients.map((link) => ({
      ingredientId: link.ingredient_id,
      name: link.ingredients.name.toLowerCase(),
      role: link.role,
      tags: [...link.ingredients.allergen_tags, ...link.ingredients.diet_tags],
      isStaple: link.ingredients.is_staple,
    })),
    history: historyFor(recipe),
  }));

  const events: WeekEvent[] = rows.events.flatMap((event): WeekEvent[] => {
    if (event.kind === "away" && event.member_id !== null) {
      return [{ kind: "away", date: toIsoDate(event.date), memberId: event.member_id }];
    }
    if (event.kind === "guest" && event.portions !== null) {
      return [{ kind: "guests", date: toIsoDate(event.date), portions: event.portions }];
    }
    return [];
  });

  const draft: Partial<Record<IsoDate, DraftMeal>> = {};
  for (const meal of rows.draftMeals) {
    if (meal.kind === "cook" && meal.recipe_id !== null) {
      draft[toIsoDate(meal.date)] = { recipeId: meal.recipe_id, locked: meal.locked };
    }
  }
  const frozenDraft: Draft = draft;

  return {
    weekOf: rows.weekStart,
    household: {
      cuisines: rows.household.cuisines,
      equipment: rows.household.equipment,
      weeklyBudget: rows.household.weekly_budget,
      dinners,
    },
    members: rows.members.map((member) => ({
      id: member.id,
      name: member.name,
      portionFactor: member.portion_factor,
      usuallyCooks: member.usually_cooks,
    })),
    rules: rows.rules.flatMap((rule) => {
      const target =
        rule.tag !== null
          ? ({ kind: "tag", tag: rule.tag } as const)
          : rule.ingredient_id !== null
            ? ({
                kind: "ingredient",
                ingredientId: rule.ingredient_id,
                coveredTags: ruleCoverage(rule),
              } as const)
            : null;
      return target === null
        ? []
        : [
            {
              id: rule.id,
              memberId: rule.member_id,
              strength: rule.is_hard ? ("hard" as const) : ("soft" as const),
              target,
              label: rule.label,
            },
          ];
    }),
    events,
    recipes,
    pantry: rows.pantry.map((item) => ({ ingredientId: item.ingredient_id, useFirst: item.use_first })),
    checkIn: { requests: rows.checkIn?.requests ?? "", budget: rows.checkIn?.budget_override ?? null },
    draft: frozenDraft,
    leftOpen: rows.draftMeals.flatMap((meal) =>
      meal.kind === "unfilled" && meal.locked ? [toIsoDate(meal.date)] : [],
    ),
  };
}
