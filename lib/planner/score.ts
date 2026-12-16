import { addDays, daysBetween, startOfWeek, type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/planner/slots";
import {
  SCORE_TERMS,
  type CookSlot,
  type PlannerInput,
  type PlannerRecipe,
  type ScoreBreakdown,
  type ScoreTerm,
  type TermScore,
} from "@/lib/planner/types";

export const WEIGHTS: Readonly<Record<ScoreTerm, number>> = {
  cuisine: 1,
  rating: 1,
  pantry: 1,
  request: 1,
  recency: 1,
  cost: 1,
};

const SIGN: Readonly<Record<ScoreTerm, 1 | -1>> = {
  cuisine: 1,
  rating: 1,
  pantry: 1,
  request: 1,
  recency: -1,
  cost: -1,
};

const RATING_WINDOW_DAYS = 56;
const RECENCY_WINDOW_DAYS = 28;
const FAVOURITE_WINDOW_DAYS = 14;
const FAVOURITE_MAX_PENALTY = 0.45;
const LOVED_AVERAGE = 2.5;

const REQUEST_STOPWORDS = new Set([
  "and",
  "the",
  "for",
  "asked",
  "ask",
  "wants",
  "want",
  "would",
  "like",
  "likes",
  "please",
  "some",
  "with",
  "this",
  "that",
  "week",
  "night",
  "dinner",
  "more",
  "something",
  "can",
  "have",
  "has",
  "our",
  "any",
]);

function stem(word: string): string {
  if (word.endsWith("es") && word.length > 4) {
    return word.slice(0, -2);
  }
  return word.endsWith("s") && word.length > 3 ? word.slice(0, -1) : word;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 3);
}

const NEGATORS = new Set([
  "no",
  "not",
  "without",
  "avoid",
  "never",
  "skip",
  "except",
  "dont",
  "doesnt",
  "cant",
  "cannot",
  "wont",
  "isnt",
  "hate",
  "hates",
  "dislike",
  "dislikes",
  "allergic",
  "allergy",
]);

const NO_BOOST_WORDS = new Set(["allergy", "allergies", "allergic", "intolerant", "intolerance"]);

function wantedText(requests: string): string {
  return requests
    .toLowerCase()
    .replace(/['\u2019]s\b/g, "")
    .replace(/['\u2019]/g, "")
    .split(/[.;!?]+|\bbut\b/)
    .map((sentence) => {
      const tokens = sentence.split(/[^a-z]+/).filter((token) => token !== "");
      if (tokens.some((token) => NO_BOOST_WORDS.has(token))) {
        return "";
      }
      const stop = tokens.findIndex((token) => NEGATORS.has(token));
      return (stop === -1 ? tokens : tokens.slice(0, stop)).join(" ");
    })
    .join(" ");
}

export function requestWords(input: PlannerInput): string[] {
  const names = new Set(input.members.flatMap((member) => words(member.name)));
  return [...new Set(words(wantedText(input.checkIn.requests)))]
    .filter((word) => !REQUEST_STOPWORDS.has(word) && !names.has(word))
    .sort();
}

export function matchedRequestWord(input: PlannerInput, recipe: PlannerRecipe): string | null {
  const haystack = new Set(
    [recipe.title, recipe.cuisine, recipe.mainProtein, ...recipe.tags].flatMap((text) =>
      words(text).map(stem),
    ),
  );
  return requestWords(input).find((word) => haystack.has(stem(word))) ?? null;
}

export function recentAverageRating(recipe: PlannerRecipe, weekStart: IsoDate): number | null {
  const earliest = addDays(weekStart, -RATING_WINDOW_DAYS);
  const recent = recipe.history.ratings.filter(
    (rating) => rating.date >= earliest && rating.date < weekStart,
  );
  if (recent.length === 0) {
    return null;
  }
  return recent.reduce((sum, rating) => sum + rating.value, 0) / recent.length;
}

export function isFavourite(recipe: PlannerRecipe, weekStart: IsoDate): boolean {
  const average = recentAverageRating(recipe, weekStart);
  return recipe.history.inRotation || (average !== null && average >= LOVED_AVERAGE);
}

export function pantryMatches(
  input: PlannerInput,
  recipe: PlannerRecipe,
): {
  readonly useFirst: PlannerRecipe["ingredients"];
  readonly other: PlannerRecipe["ingredients"];
  readonly total: number;
} {
  const stock = new Map(input.pantry.map((item) => [item.ingredientId, item.useFirst]));
  const shoppable = recipe.ingredients.filter(
    (ingredient) => ingredient.role === "primary" && !ingredient.isStaple,
  );
  return {
    useFirst: shoppable.filter((ingredient) => stock.get(ingredient.ingredientId) === true),
    other: shoppable.filter((ingredient) => stock.get(ingredient.ingredientId) === false),
    total: shoppable.length,
  };
}

export function costToCook(recipe: PlannerRecipe, slot: CookSlot): number {
  return round2((recipe.baseCost / recipe.baseServings) * slot.servingsToCook);
}

function recencyValue(recipe: PlannerRecipe, slot: CookSlot, weekStart: IsoDate): number {
  const earlier = recipe.history.cookedOn.filter((date) => date < slot.date).sort();
  const last = earlier[earlier.length - 1];
  if (last === undefined) {
    return 0;
  }
  const days = daysBetween(last, slot.date);
  if (isFavourite(recipe, weekStart)) {
    return FAVOURITE_MAX_PENALTY * Math.max(0, 1 - days / FAVOURITE_WINDOW_DAYS);
  }
  return Math.max(0, 1 - days / RECENCY_WINDOW_DAYS);
}

function termValues(
  input: PlannerInput,
  slot: CookSlot,
  recipe: PlannerRecipe,
  totalServingsToCook: number,
): Record<ScoreTerm, number> {
  const weekStart = startOfWeek(input.weekOf);
  const average = recentAverageRating(recipe, weekStart);
  const pantry = pantryMatches(input, recipe);
  const budget = input.checkIn.budget ?? input.household.weeklyBudget;
  const share =
    budget !== null && totalServingsToCook > 0 ? budget * (slot.servingsToCook / totalServingsToCook) : 0;

  return {
    cuisine:
      input.household.cuisines.length === 0 ? 0.5 : input.household.cuisines.includes(recipe.cuisine) ? 1 : 0,
    rating: average === null ? 0.5 : (average - 1) / 2,
    pantry:
      pantry.total === 0 ? 0 : Math.min(1, (pantry.useFirst.length * 2 + pantry.other.length) / pantry.total),
    request: matchedRequestWord(input, recipe) === null ? 0 : 1,
    recency: recencyValue(recipe, slot, weekStart),
    cost: share <= 0 ? 0 : Math.min(1, costToCook(recipe, slot) / share),
  };
}

export function scoreRecipe(
  input: PlannerInput,
  slot: CookSlot,
  recipe: PlannerRecipe,
  totalServingsToCook: number,
): ScoreBreakdown {
  const values = termValues(input, slot, recipe, totalServingsToCook);
  const term = (name: ScoreTerm): TermScore => {
    const value = Math.round(values[name] * 10000) / 10000;
    return {
      value,
      weight: WEIGHTS[name],
      contribution: Math.round(SIGN[name] * WEIGHTS[name] * value * 10000) / 10000,
    };
  };
  const terms = {
    cuisine: term("cuisine"),
    rating: term("rating"),
    pantry: term("pantry"),
    request: term("request"),
    recency: term("recency"),
    cost: term("cost"),
  };
  const total =
    Math.round(SCORE_TERMS.reduce((sum, name) => sum + terms[name].contribution, 0) * 10000) / 10000;
  return { total, terms };
}
