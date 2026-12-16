import "server-only";
import {
  done,
  memberAccess,
  NOT_FOUND,
  OK,
  row,
  rows,
  UNAUTHORIZED,
  type MemberAccess,
  type WriteResult,
} from "@/lib/data/access";
import { today } from "@/lib/clock";
import { loadPlan, planConflicts } from "@/lib/data/planner-rows";
import { toIsoDate, type IsoDate } from "@/lib/dates";
import { planWeek, swapNight, type Night, type WeekPlan } from "@/lib/planner";

async function ensurePlanRow(access: MemberAccess, weekStart: IsoDate): Promise<string> {
  const { db, householdId } = access;
  const plan = row(
    "ensure plan",
    await db
      .from("weekly_plans")
      .upsert(
        { household_id: householdId, week_start: weekStart },
        { onConflict: "household_id,week_start", ignoreDuplicates: false },
      )
      .select("id")
      .single(),
  );
  return plan.id;
}

function mealRow(planId: string, householdId: string, night: Night) {
  const base = {
    plan_id: planId,
    household_id: householdId,
    date: night.slot.date,
    slot: "dinner",
    servings: night.slot.servings,
    leftover_of: null,
  };
  switch (night.kind) {
    case "cooked":
      return {
        ...base,
        kind: "cook" as const,
        recipe_id: night.recipeId,
        cook_member_id: night.slot.cookMemberId,
        locked: night.locked,
        score_reasons: night.reasons.map((reason) => ({ kind: reason.kind, text: reason.text })),
        message: null,
      };
    case "leftovers":
      return {
        ...base,
        kind: "leftovers" as const,
        recipe_id: night.recipeId,
        cook_member_id: null,
        locked: false,
        score_reasons: night.reasons.map((reason) => ({ kind: reason.kind, text: reason.text })),
        message: null,
      };
    case "unfilled":
      return {
        ...base,
        kind: "unfilled" as const,
        recipe_id: null,
        cook_member_id: null,
        locked: night.cause.kind === "left_open",
        score_reasons: [],
        message: night.message,
      };
    default: {
      const _exhaustive: never = night;
      return _exhaustive;
    }
  }
}

async function savePlan(access: MemberAccess, plan: WeekPlan, from: IsoDate | null): Promise<void> {
  const { db, householdId } = access;
  const planId = await ensurePlanRow(access, plan.weekStart);
  const nights = plan.nights.filter((night) => from === null || night.slot.date >= from);
  const before = rows(
    "load meals before saving",
    await db.from("planned_meals").select("id, date, recipe_id").eq("plan_id", planId),
  );
  done(
    "save meals",
    await db.from("planned_meals").upsert(
      nights.map((night) => mealRow(planId, householdId, night)),
      { onConflict: "plan_id,date,slot" },
    ),
  );
  const after = rows(
    "load meals after saving",
    await db.from("planned_meals").select("id, date, recipe_id").eq("plan_id", planId),
  );
  const idByDate = new Map(after.map((meal) => [meal.date, meal.id]));
  for (const night of nights) {
    if (night.kind === "leftovers") {
      done(
        "link leftovers",
        await db
          .from("planned_meals")
          .update({ leftover_of: idByDate.get(night.slot.sourceDate) ?? null })
          .eq("plan_id", planId)
          .eq("date", night.slot.date),
      );
    }
  }
  const recipeBefore = new Map(before.map((meal) => [meal.id, meal.recipe_id]));
  const changed = after.filter(
    (meal) => recipeBefore.has(meal.id) && recipeBefore.get(meal.id) !== meal.recipe_id,
  );
  if (changed.length > 0) {
    done(
      "drop prep for replaced meals",
      await db
        .from("prep_tasks")
        .delete()
        .in(
          "planned_meal_id",
          changed.map((meal) => meal.id),
        ),
    );
  }
  done(
    "save plan",
    await db
      .from("weekly_plans")
      .update({ est_cost: plan.estimatedCost, built_at: new Date().toISOString(), status: "draft" })
      .eq("id", planId),
  );
}

function startedOn(weekStart: IsoDate, currentDay: IsoDate): IsoDate | null {
  return weekStart <= currentDay ? currentDay : null;
}

export type PlanChange = WriteResult | { readonly kind: "unchanged"; readonly message: string };

export async function buildPlan(weekStart: IsoDate): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { input } = await loadPlan(access, weekStart);
  await savePlan(access, planWeek(input), null);
  return OK;
}

export async function swapMeal(weekStart: IsoDate, date: IsoDate): Promise<PlanChange> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const from = startedOn(weekStart, await today());
  if (from !== null && date < from) {
    return { kind: "unchanged", message: "That dinner has already been eaten, so it can't be swapped." };
  }
  const loaded = await loadPlan(access, weekStart);
  if (loaded.planId === null) {
    return NOT_FOUND;
  }
  const pinned = loaded.input.draft[date];
  const input =
    from !== null && pinned !== undefined
      ? { ...loaded.input, draft: { ...loaded.input.draft, [date]: { ...pinned, locked: false } } }
      : loaded.input;
  const result = swapNight({ input, date });
  if (result.kind === "unchanged") {
    return { kind: "unchanged", message: result.message };
  }
  await savePlan(access, result.plan, from);
  return OK;
}

export async function clearNight(weekStart: IsoDate, date: IsoDate): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  if (date < (await today())) {
    return { kind: "rejected", field: "date", message: "That dinner has already been eaten." };
  }
  const { db, householdId } = access;
  const plan = row(
    "find plan",
    await db
      .from("weekly_plans")
      .select("id")
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
  );
  if (plan === null) {
    return NOT_FOUND;
  }
  const cleared = rows(
    "clear night",
    await db
      .from("planned_meals")
      .update({
        kind: "unfilled",
        recipe_id: null,
        leftover_of: null,
        cook_member_id: null,
        locked: true,
        score_reasons: [],
        message: "Left open. Swap in a dinner, or sort this night out yourselves.",
      })
      .eq("plan_id", plan.id)
      .eq("date", date)
      .select("id"),
  );
  const [night] = cleared;
  if (night === undefined) {
    return NOT_FOUND;
  }
  done("drop prep for cleared night", await db.from("prep_tasks").delete().eq("planned_meal_id", night.id));
  done(
    "open the leftovers nights that depended on it",
    await db
      .from("planned_meals")
      .update({
        kind: "unfilled",
        recipe_id: null,
        leftover_of: null,
        locked: false,
        score_reasons: [],
        message: "No leftovers, because the dinner they came from was left open.",
      })
      .eq("plan_id", plan.id)
      .eq("leftover_of", night.id)
      .gte("date", date),
  );
  done("reopen plan", await db.from("weekly_plans").update({ status: "draft" }).eq("id", plan.id));
  return OK;
}

export async function setMealLock(weekStart: IsoDate, date: IsoDate, locked: boolean): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const plan = row(
    "find plan",
    await db
      .from("weekly_plans")
      .select("id")
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
  );
  if (plan === null) {
    return NOT_FOUND;
  }
  if (locked) {
    const conflict = (await planConflicts(access, weekStart)).find((candidate) => candidate.date === date);
    if (conflict !== undefined) {
      return {
        kind: "rejected",
        field: "date",
        message: `${conflict.message} Swap it instead of locking it.`,
      };
    }
  }
  const updated = rows(
    "lock meal",
    await db
      .from("planned_meals")
      .update({ locked })
      .eq("plan_id", plan.id)
      .eq("date", date)
      .eq("kind", "cook")
      .select("id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}

export type PlanNightView = {
  readonly date: IsoDate;
  readonly kind: "cook" | "leftovers" | "unfilled";
  readonly title: string | null;
  readonly recipeId: string | null;
  readonly minutes: number | null;
  readonly cookName: string | null;
  readonly servings: number;
  readonly reasons: readonly string[];
  readonly locked: boolean;
  readonly message: string | null;
  readonly conflict: string | null;
};

export type PlanView = {
  readonly weekStart: IsoDate;
  readonly status: "draft" | "locked";
  readonly estCost: number;
  readonly budget: number | null;
  readonly hardRules: readonly string[];
  readonly nights: readonly PlanNightView[];
};

function reasonTexts(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((reason: unknown) =>
    typeof reason === "object" && reason !== null && "text" in reason && typeof reason.text === "string"
      ? [reason.text]
      : [],
  );
}

export async function getPlanView(access: MemberAccess, weekStart: IsoDate): Promise<PlanView | null> {
  const { db, householdId } = access;
  const [plan, household, rules] = await Promise.all([
    db
      .from("weekly_plans")
      .select(
        "status, est_cost, budget_override, built_at, planned_meals(date, kind, recipe_id, servings, locked, score_reasons, message, recipes(title, prep_min, cook_min), members(name))",
      )
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
    db.from("households").select("weekly_budget").eq("id", householdId).single(),
    db
      .from("dietary_rules")
      .select("label")
      .eq("household_id", householdId)
      .eq("is_hard", true)
      .order("label"),
  ]);
  const planRow = row("load plan view", plan);
  if (planRow === null || planRow.built_at === null) {
    return null;
  }
  const conflicts = new Map(
    (await planConflicts(access, weekStart)).map((conflict) => [conflict.date, conflict.message]),
  );
  return {
    weekStart,
    status: planRow.status,
    estCost: planRow.est_cost,
    budget: planRow.budget_override ?? row("load household", household).weekly_budget,
    hardRules: [...new Set(rows("load rules", rules).map((rule) => rule.label))],
    nights: [...planRow.planned_meals]
      .sort((left, right) => left.date.localeCompare(right.date))
      .map((meal) => ({
        date: toIsoDate(meal.date),
        kind: meal.kind,
        title: meal.recipes?.title ?? null,
        recipeId: meal.recipe_id,
        minutes: meal.recipes === null ? null : meal.recipes.prep_min + meal.recipes.cook_min,
        cookName: meal.members?.name ?? null,
        servings: meal.servings,
        reasons: reasonTexts(meal.score_reasons),
        locked: meal.locked,
        message: meal.message,
        conflict: conflicts.get(toIsoDate(meal.date)) ?? null,
      })),
  };
}
