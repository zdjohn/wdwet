import { startOfWeek, WEEKDAY_NAMES, weekdayOf } from "@/lib/dates";
import { isFavourite, matchedRequestWord, pantryMatches, recentAverageRating } from "@/lib/planner/score";
import type {
  CookSlot,
  ExclusionCounts,
  NonEmpty,
  PlannerInput,
  PlannerRecipe,
  Reason,
} from "@/lib/planner/types";

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function reasonsFor(
  input: PlannerInput,
  slot: CookSlot,
  recipe: PlannerRecipe,
  locked: boolean,
): NonEmpty<Reason> {
  const weekStart = startOfWeek(input.weekOf);
  const lead: Reason[] = [];
  if (locked) {
    lead.push({ kind: "locked", text: "Locked by you" });
  }
  const requested = matchedRequestWord(input, recipe);
  if (requested !== null) {
    lead.push({ kind: "request", text: `Matches your request for ${requested}` });
  }
  const pantry = pantryMatches(input, recipe);
  for (const ingredient of pantry.useFirst) {
    lead.push({ kind: "use_first", text: `Uses up the ${ingredient.name}` });
  }
  if (pantry.other.length > 0) {
    lead.push({
      kind: "pantry",
      text: `Uses ${joinNames(pantry.other.map((ingredient) => ingredient.name))} from your pantry`,
    });
  }

  const minutes = recipe.prepMinutes + recipe.cookMinutes;
  const time: Reason = {
    kind: "time",
    text: `${minutes} min, fits ${WEEKDAY_NAMES[slot.weekday]}'s ${slot.maxMinutes} min`,
  };

  const tail: Reason[] = [];
  if (isFavourite(recipe, weekStart)) {
    const average = recentAverageRating(recipe, weekStart);
    tail.push(
      average !== null && average >= 2.5
        ? { kind: "loved", text: "The family loved it last time" }
        : { kind: "rotation", text: "In your regular rotation" },
    );
  }
  if (input.household.cuisines.includes(recipe.cuisine)) {
    tail.push({ kind: "cuisine", text: `One of your cuisines: ${recipe.cuisine}` });
  }
  if (slot.feeds.length > 0) {
    const nights = joinNames(slot.feeds.map((date) => `${WEEKDAY_NAMES[weekdayOf(date)]}'s`));
    tail.push({ kind: "cook_double", text: `Cook extra for ${nights} leftovers` });
  }

  const [first, ...rest] = lead;
  return first === undefined ? [time, ...tail] : [first, ...rest, time, ...tail];
}

export function allExcludedMessage(slot: CookSlot, counts: ExclusionCounts): string {
  const weekday = WEEKDAY_NAMES[slot.weekday];
  const parts: string[] = [];
  if (counts.hard_rule > 0) {
    parts.push(`${counts.hard_rule} break a food rule`);
  }
  if (counts.too_slow > 0) {
    parts.push(`${counts.too_slow} take longer than ${slot.maxMinutes} min`);
  }
  if (counts.equipment > 0) {
    parts.push(`${counts.equipment} need equipment you don't have`);
  }
  if (counts.not_again > 0) {
    parts.push(`${counts.not_again} are marked Not again`);
  }
  const detail = parts.length === 0 ? "" : ` Of the recipes we checked, ${joinNames(parts)}.`;
  return `No recipe fits ${weekday}.${detail} Loosen a rule or allow more time on ${weekday}.`;
}
