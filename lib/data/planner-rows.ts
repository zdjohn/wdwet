import "server-only";
import { row, rows, type MemberAccess } from "@/lib/data/access";
import { toPlannerInput, type PlannerRows } from "@/lib/data/planner-input";
import { addDays, toIsoDate, type IsoDate } from "@/lib/dates";
import { findRuleConflicts, type PlannerInput, type RuleConflict, type SavedMeal } from "@/lib/planner";

const HISTORY_DAYS = 56;

async function loadPlannerRows(
  access: MemberAccess,
  weekStart: IsoDate,
): Promise<PlannerRows & { planId: string | null }> {
  const { db, householdId } = access;
  const weekEnd = addDays(weekStart, 6);
  const historyStart = addDays(weekStart, -HISTORY_DAYS);
  const [
    household,
    dinnerSettings,
    members,
    rules,
    events,
    pantry,
    plan,
    recipes,
    recipeStates,
    cookedBefore,
    ratingsBefore,
  ] = await Promise.all([
    db.from("households").select("cuisines, equipment, weekly_budget").eq("id", householdId).single(),
    db.from("dinner_settings").select("weekday, mode, max_minutes").eq("household_id", householdId),
    db.from("members").select("id, name, portion_factor, usually_cooks").eq("household_id", householdId),
    db
      .from("dietary_rules")
      .select(
        "id, member_id, ingredient_id, tag, label, kind, is_hard, ingredients(allergen_tags, diet_tags)",
      )
      .eq("household_id", householdId),
    db
      .from("calendar_events")
      .select("member_id, date, kind, portions")
      .eq("household_id", householdId)
      .gte("date", weekStart)
      .lte("date", weekEnd),
    db.from("pantry_items").select("ingredient_id, use_first").eq("household_id", householdId),
    db
      .from("weekly_plans")
      .select("id, requests, budget_override, planned_meals(date, kind, recipe_id, locked)")
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
    db
      .from("recipes")
      .select(
        "id, title, cuisine, main_protein, prep_min, cook_min, servings, cost, equipment, tags, copied_from, recipe_ingredients(ingredient_id, role, ingredients(name, allergen_tags, diet_tags, is_staple))",
      )
      .eq("meal_type", "dinner")
      .order("id"),
    db.from("household_recipes").select("recipe_id, in_rotation, not_again").eq("household_id", householdId),
    db
      .from("planned_meals")
      .select("recipe_id, date, weekly_plans!inner(status)")
      .eq("household_id", householdId)
      .eq("kind", "cook")
      .not("weekly_plans.locked_at", "is", null)
      .gte("date", historyStart)
      .lt("date", weekStart),
    db
      .from("meal_ratings")
      .select("score, planned_meals!inner(recipe_id, date)")
      .eq("household_id", householdId)
      .gte("planned_meals.date", historyStart)
      .lt("planned_meals.date", weekStart),
  ]);
  const planRow = row("load plan", plan);
  return {
    weekStart,
    household: row("load household", household),
    dinnerSettings: rows("load dinner settings", dinnerSettings),
    members: rows("load members", members),
    rules: rows("load rules", rules),
    events: rows("load events", events),
    pantry: rows("load pantry", pantry),
    checkIn: planRow,
    draftMeals: planRow?.planned_meals ?? [],
    recipes: rows("load recipes", recipes),
    recipeStates: rows("load recipe states", recipeStates),
    cookedBefore: rows("load history", cookedBefore),
    ratingsBefore: rows("load ratings", ratingsBefore),
    planId: planRow?.id ?? null,
  };
}

export type LoadedPlan = {
  readonly planId: string | null;
  readonly input: PlannerInput;
  readonly savedMeals: readonly SavedMeal[];
};

export async function loadPlan(access: MemberAccess, weekStart: IsoDate): Promise<LoadedPlan> {
  const loaded = await loadPlannerRows(access, weekStart);
  return {
    planId: loaded.planId,
    input: toPlannerInput(loaded),
    savedMeals: loaded.draftMeals.flatMap((meal): SavedMeal[] => {
      const date = toIsoDate(meal.date);
      if (meal.kind === "unfilled" || meal.recipe_id === null) {
        return [{ date, kind: "unfilled", recipeId: null }];
      }
      return [{ date, kind: meal.kind === "leftovers" ? "leftovers" : "cook", recipeId: meal.recipe_id }];
    }),
  };
}

export async function planConflicts(access: MemberAccess, weekStart: IsoDate): Promise<RuleConflict[]> {
  const loaded = await loadPlan(access, weekStart);
  return findRuleConflicts({ input: loaded.input, meals: loaded.savedMeals });
}

export async function conflictsStillAhead(
  access: MemberAccess,
  weekStart: IsoDate,
  today: IsoDate,
): Promise<RuleConflict[]> {
  return (await planConflicts(access, weekStart)).filter((conflict) => conflict.date >= today);
}
