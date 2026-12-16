import type { IsoDate, Seven, Weekday } from "@/lib/dates";
import type { DinnerSetting } from "@/lib/domain/dinner";

export type NonEmpty<T> = readonly [T, ...T[]];

export type PlannerMember = {
  readonly id: string;
  readonly name: string;
  readonly portionFactor: number;
  readonly usuallyCooks: boolean;
};

export type RuleTarget =
  | { readonly kind: "tag"; readonly tag: string }
  | { readonly kind: "ingredient"; readonly ingredientId: string; readonly coveredTags: readonly string[] };

export type PlannerRule = {
  readonly id: string;
  readonly memberId: string | null;
  readonly strength: "hard" | "soft";
  readonly target: RuleTarget;
  readonly label: string;
};

export type WeekEvent =
  | { readonly kind: "away"; readonly date: IsoDate; readonly memberId: string }
  | { readonly kind: "guests"; readonly date: IsoDate; readonly portions: number };

export type RecipeIngredient = {
  readonly ingredientId: string;
  readonly name: string;
  readonly role: "primary" | "alternative";
  readonly tags: readonly string[];
  readonly isStaple: boolean;
};

export type RatingValue = 1 | 2 | 3;

export type RecipeHistory = {
  readonly cookedOn: readonly IsoDate[];
  readonly ratings: readonly { readonly date: IsoDate; readonly value: RatingValue }[];
  readonly inRotation: boolean;
  readonly notAgain: boolean;
};

export type PlannerRecipe = {
  readonly id: string;
  readonly title: string;
  readonly cuisine: string;
  readonly mainProtein: string;
  readonly prepMinutes: number;
  readonly cookMinutes: number;
  readonly baseServings: number;
  readonly baseCost: number;
  readonly equipment: readonly string[];
  readonly tags: readonly string[];
  readonly copiedFrom: string | null;
  readonly ingredients: readonly RecipeIngredient[];
  readonly history: RecipeHistory;
};

export type PantryStock = {
  readonly ingredientId: string;
  readonly useFirst: boolean;
};

export type DraftMeal = { readonly recipeId: string; readonly locked: boolean };
export type Draft = Readonly<Partial<Record<IsoDate, DraftMeal>>>;

export type PlannerInput = {
  readonly weekOf: IsoDate;
  readonly household: {
    readonly cuisines: readonly string[];
    readonly equipment: readonly string[];
    readonly weeklyBudget: number | null;
    readonly dinners: Readonly<Record<Weekday, DinnerSetting>>;
  };
  readonly members: readonly PlannerMember[];
  readonly rules: readonly PlannerRule[];
  readonly events: readonly WeekEvent[];
  readonly recipes: readonly PlannerRecipe[];
  readonly pantry: readonly PantryStock[];
  readonly checkIn: { readonly requests: string; readonly budget: number | null };
  readonly draft: Draft;
  readonly leftOpen: readonly IsoDate[];
};

type SlotBase = {
  readonly date: IsoDate;
  readonly weekday: Weekday;
  readonly attendees: readonly string[];
  readonly guestPortions: number;
  readonly servings: number;
};

export type CookSlot = SlotBase & {
  readonly kind: "cook";
  readonly maxMinutes: number;
  readonly feeds: readonly IsoDate[];
  readonly servingsToCook: number;
  readonly cookMemberId: string | null;
};

export type LeftoversSlot = SlotBase & {
  readonly kind: "leftovers";
  readonly sourceDate: IsoDate | null;
};

export type PairedLeftoversSlot = LeftoversSlot & { readonly sourceDate: IsoDate };

export type Slot = CookSlot | LeftoversSlot;

export const SCORE_TERMS = ["cuisine", "rating", "pantry", "request", "recency", "cost"] as const;
export type ScoreTerm = (typeof SCORE_TERMS)[number];

export type TermScore = { readonly value: number; readonly weight: number; readonly contribution: number };

export type ScoreBreakdown = {
  readonly total: number;
  readonly terms: Readonly<Record<ScoreTerm, TermScore>>;
};

export type ReasonKind =
  | "locked"
  | "request"
  | "use_first"
  | "pantry"
  | "time"
  | "loved"
  | "rotation"
  | "cuisine"
  | "cook_double"
  | "leftovers";

export type Reason = { readonly kind: ReasonKind; readonly text: string };

export type Exclusion =
  | {
      readonly kind: "hard_rule";
      readonly text: string;
      readonly ruleId: string;
      readonly ingredientId: string;
      readonly date: IsoDate;
    }
  | { readonly kind: "equipment"; readonly text: string; readonly missing: NonEmpty<string> }
  | {
      readonly kind: "too_slow";
      readonly text: string;
      readonly minutes: number;
      readonly maxMinutes: number;
    }
  | { readonly kind: "not_again"; readonly text: string }
  | { readonly kind: "no_ingredients"; readonly text: string };

export type ExclusionCounts = Readonly<Record<Exclusion["kind"], number>>;

export type UnfilledCause =
  | { readonly kind: "all_excluded"; readonly recipes: number; readonly counts: ExclusionCounts }
  | { readonly kind: "only_repeats"; readonly eligible: number }
  | {
      readonly kind: "kept_meal_excluded";
      readonly recipeId: string;
      readonly exclusions: NonEmpty<Exclusion>;
    }
  | { readonly kind: "kept_recipe_missing"; readonly recipeId: string }
  | { readonly kind: "nobody_home" }
  | { readonly kind: "left_open" }
  | { readonly kind: "no_leftovers_source" }
  | { readonly kind: "source_unfilled"; readonly sourceDate: IsoDate }
  | {
      readonly kind: "source_breaks_rule";
      readonly sourceDate: IsoDate;
      readonly exclusions: NonEmpty<Exclusion>;
    };

export type Night =
  | {
      readonly kind: "cooked";
      readonly slot: CookSlot;
      readonly recipeId: string;
      readonly locked: boolean;
      readonly cost: number;
      readonly score: ScoreBreakdown;
      readonly reasons: NonEmpty<Reason>;
    }
  | {
      readonly kind: "leftovers";
      readonly slot: PairedLeftoversSlot;
      readonly recipeId: string;
      readonly reasons: NonEmpty<Reason>;
    }
  | {
      readonly kind: "unfilled";
      readonly slot: Slot;
      readonly cause: UnfilledCause;
      readonly message: string;
    };

export type WeekPlan = {
  readonly weekStart: IsoDate;
  readonly nights: Seven<Night>;
  readonly estimatedCost: number;
};

export type SwapResult =
  | { readonly kind: "swapped"; readonly plan: WeekPlan }
  | {
      readonly kind: "unchanged";
      readonly cause: "night_locked" | "leftovers_night" | "outside_week" | "no_alternative";
      readonly message: string;
    };

export type RecipeVerdict =
  | {
      readonly kind: "eligible";
      readonly slot: CookSlot;
      readonly score: ScoreBreakdown;
      readonly reasons: NonEmpty<Reason>;
    }
  | { readonly kind: "excluded"; readonly slot: CookSlot; readonly exclusions: NonEmpty<Exclusion> }
  | {
      readonly kind: "not_scorable";
      readonly cause: "unknown_recipe" | "outside_week" | "leftovers_night";
      readonly message: string;
    };
