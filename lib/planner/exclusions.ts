import { WEEKDAY_NAMES } from "@/lib/dates";
import type {
  CookSlot,
  Exclusion,
  ExclusionCounts,
  PlannerInput,
  PlannerMember,
  PlannerRecipe,
  PlannerRule,
  Slot,
} from "@/lib/planner/types";

function ruleMatchesIngredient(rule: PlannerRule, ingredient: PlannerRecipe["ingredients"][number]): boolean {
  if (rule.target.kind === "tag") {
    return ingredient.tags.includes(rule.target.tag);
  }
  return (
    ingredient.ingredientId === rule.target.ingredientId ||
    rule.target.coveredTags.some((tag) => ingredient.tags.includes(tag))
  );
}

function ruleOwner(rule: PlannerRule, members: readonly PlannerMember[]): string {
  if (rule.memberId === null) {
    return "everyone";
  }
  return members.find((member) => member.id === rule.memberId)?.name ?? "someone";
}

export function hardRulesFor(input: PlannerInput, slot: Slot): PlannerRule[] {
  return input.rules
    .filter(
      (rule) =>
        rule.strength === "hard" && (rule.memberId === null || slot.attendees.includes(rule.memberId)),
    )
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function ruleExclusions(input: PlannerInput, slot: Slot, recipe: PlannerRecipe): Exclusion[] {
  const exclusions: Exclusion[] = [];
  for (const rule of hardRulesFor(input, slot)) {
    const ingredient = recipe.ingredients.find((candidate) => ruleMatchesIngredient(rule, candidate));
    if (ingredient !== undefined) {
      const owner = ruleOwner(rule, input.members);
      const alternative = ingredient.role === "alternative" ? " as an alternative" : "";
      exclusions.push({
        kind: "hard_rule",
        ruleId: rule.id,
        ingredientId: ingredient.ingredientId,
        date: slot.date,
        text: `Contains ${ingredient.name}${alternative}, and ${owner === "everyone" ? "nobody" : owner} ${
          owner === "everyone" ? "eats" : "can't have"
        } ${rule.label}`,
      });
    }
  }
  return exclusions;
}

export function findExclusions(input: PlannerInput, slot: CookSlot, recipe: PlannerRecipe): Exclusion[] {
  const exclusions: Exclusion[] = ruleExclusions(input, slot, recipe);

  const [firstMissing, ...otherMissing] = recipe.equipment
    .filter((item) => !input.household.equipment.includes(item))
    .sort();
  if (firstMissing !== undefined) {
    exclusions.push({
      kind: "equipment",
      missing: [firstMissing, ...otherMissing],
      text: `Needs ${[firstMissing, ...otherMissing].join(", ").replaceAll("_", " ")}`,
    });
  }

  const minutes = recipe.prepMinutes + recipe.cookMinutes;
  if (minutes > slot.maxMinutes) {
    exclusions.push({
      kind: "too_slow",
      minutes,
      maxMinutes: slot.maxMinutes,
      text: `Takes ${minutes} min, and ${WEEKDAY_NAMES[slot.weekday]} allows ${slot.maxMinutes}`,
    });
  }

  if (!recipe.ingredients.some((ingredient) => ingredient.role === "primary")) {
    exclusions.push({ kind: "no_ingredients", text: "Has no ingredients listed, so it can't be checked" });
  }

  if (recipe.history.notAgain) {
    exclusions.push({ kind: "not_again", text: "Marked Not again" });
  }
  return exclusions;
}

export function countExclusions(lists: readonly (readonly Exclusion[])[]): ExclusionCounts {
  const counts = { hard_rule: 0, equipment: 0, too_slow: 0, not_again: 0, no_ingredients: 0 };
  for (const list of lists) {
    for (const kind of new Set(list.map((exclusion) => exclusion.kind))) {
      counts[kind] += 1;
    }
  }
  return counts;
}
