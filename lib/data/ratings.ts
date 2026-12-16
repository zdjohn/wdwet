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
import { isoWeekdayNumber, toIsoDate, startOfWeek, type IsoDate } from "@/lib/dates";
import { planConflicts } from "@/lib/data/planner-rows";
import { RATING_SCORES, type RatingChoice, type RatingsInput } from "@/lib/domain/schemas";

function choiceOf(score: number): RatingChoice {
  return score === 3 ? "loved" : score === 1 ? "not_again" : "ok";
}

export type WeekNightView = {
  readonly date: IsoDate;
  readonly kind: "cook" | "leftovers" | "unfilled";
  readonly title: string | null;
  readonly minutes: number | null;
  readonly ratingSummary: string | null;
  readonly rateable: boolean;
  readonly conflict: string | null;
  readonly swappable: boolean;
  readonly ahead: boolean;
};

export type WeekView = {
  readonly weekStart: IsoDate;
  readonly needsLock: boolean;
  readonly nights: readonly WeekNightView[];
} | null;

function summarise(scores: readonly number[], memberCount: number): string | null {
  if (scores.length === 0) {
    return null;
  }
  if (scores.length >= memberCount && scores.every((score) => score === 3)) {
    return "Everyone loved it";
  }
  const loved = scores.filter((score) => score === 3).length;
  const notAgain = scores.filter((score) => score === 1).length;
  const parts = [];
  if (loved > 0) {
    parts.push(`${loved} loved it`);
  }
  if (scores.length - loved - notAgain > 0) {
    parts.push(`${scores.length - loved - notAgain} OK`);
  }
  if (notAgain > 0) {
    parts.push(`${notAgain} not again`);
  }
  return parts.join(" · ");
}

export async function getWeek(access: MemberAccess, today: IsoDate): Promise<WeekView> {
  const { db, householdId } = access;
  const weekStart = startOfWeek(today);
  const [plan, members, dinnerSettings] = await Promise.all([
    db
      .from("weekly_plans")
      .select("status, planned_meals(date, kind, recipes(title, prep_min, cook_min), meal_ratings(score))")
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .not("locked_at", "is", null)
      .maybeSingle(),
    db.from("members").select("id", { count: "exact", head: true }).eq("household_id", householdId),
    db.from("dinner_settings").select("weekday, mode").eq("household_id", householdId),
  ]);
  const settings = new Map(
    rows("load dinner settings", dinnerSettings).map((entry) => [entry.weekday, entry.mode]),
  );
  const planRow = row("load this week", plan);
  if (planRow === null) {
    return null;
  }
  const conflicts = new Map(
    (await planConflicts(access, weekStart)).map((conflict) => [conflict.date, conflict.message]),
  );
  return {
    weekStart,
    needsLock: planRow.status !== "locked",
    nights: [...planRow.planned_meals]
      .sort((left, right) => left.date.localeCompare(right.date))
      .map((meal) => ({
        date: toIsoDate(meal.date),
        kind: meal.kind,
        title: meal.recipes?.title ?? null,
        minutes: meal.recipes === null ? null : meal.recipes.prep_min + meal.recipes.cook_min,
        ratingSummary: summarise(
          meal.meal_ratings.map((rating) => rating.score),
          members.count ?? 0,
        ),
        rateable: meal.recipes !== null && meal.date <= today,
        conflict: meal.date >= today ? (conflicts.get(toIsoDate(meal.date)) ?? null) : null,
        swappable: meal.date >= today && settings.get(isoWeekdayNumber(toIsoDate(meal.date))) !== "leftovers",
        ahead: meal.date >= today,
      })),
  };
}

export type MealToRate = {
  readonly mealId: string;
  readonly date: IsoDate;
  readonly title: string;
  readonly isLeftovers: boolean;
  readonly members: readonly { id: string; name: string; choice: RatingChoice | null }[];
  readonly note: string;
  readonly inRotation: boolean;
  readonly conflict: string | null;
  readonly weekSoFar: readonly { date: IsoDate; title: string; summary: string | null }[];
};

export async function getMealToRate(
  access: MemberAccess,
  date: IsoDate,
  today: IsoDate,
): Promise<MealToRate | null> {
  const { db, householdId } = access;
  const weekStart = startOfWeek(date);
  const [meal, members, week] = await Promise.all([
    db
      .from("planned_meals")
      .select(
        "id, date, kind, recipe_id, rating_note, recipes(title, copied_from), meal_ratings(member_id, score), weekly_plans!inner(locked_at)",
      )
      .eq("household_id", householdId)
      .eq("date", date)
      .not("weekly_plans.locked_at", "is", null)
      .maybeSingle(),
    db.from("members").select("id, name").eq("household_id", householdId).order("created_at").order("name"),
    db
      .from("planned_meals")
      .select("date, recipes(title), meal_ratings(score)")
      .eq("household_id", householdId)
      .gte("date", weekStart)
      .lt("date", date)
      .order("date"),
  ]);
  const mealRow = row("load meal to rate", meal);
  if (mealRow === null || mealRow.recipes === null || mealRow.recipe_id === null) {
    return null;
  }
  const family = [
    mealRow.recipe_id,
    ...(mealRow.recipes.copied_from === null ? [] : [mealRow.recipes.copied_from]),
  ];
  const states = rows(
    "load recipe state",
    await db
      .from("household_recipes")
      .select("in_rotation")
      .eq("household_id", householdId)
      .in("recipe_id", family),
  );
  const memberRows = rows("load members", members);
  const conflict =
    date >= today
      ? ((await planConflicts(access, weekStart)).find((entry) => entry.date === date)?.message ?? null)
      : null;
  const scoreBy = new Map(mealRow.meal_ratings.map((rating) => [rating.member_id, rating.score]));
  return {
    mealId: mealRow.id,
    date,
    title: mealRow.recipes.title,
    isLeftovers: mealRow.kind === "leftovers",
    members: memberRows.map((member) => {
      const score = scoreBy.get(member.id);
      return { id: member.id, name: member.name, choice: score === undefined ? null : choiceOf(score) };
    }),
    note: mealRow.rating_note,
    inRotation: states.some((state) => state.in_rotation),
    conflict,
    weekSoFar: rows("load week so far", week).flatMap((earlier) =>
      earlier.recipes === null
        ? []
        : [
            {
              date: toIsoDate(earlier.date),
              title: earlier.recipes.title,
              summary: summarise(
                earlier.meal_ratings.map((rating) => rating.score),
                memberRows.length,
              ),
            },
          ],
    ),
  };
}

export async function saveRatings(input: RatingsInput, today: IsoDate): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const meal = row(
    "find meal",
    await db
      .from("planned_meals")
      .select("id, date, recipe_id")
      .eq("id", input.mealId)
      .eq("household_id", householdId)
      .maybeSingle(),
  );
  if (meal === null || meal.recipe_id === null) {
    return NOT_FOUND;
  }
  if (meal.date > today) {
    return { kind: "rejected", field: "ratings", message: "You can rate this dinner once you've eaten it." };
  }
  const members = rows("load members", await db.from("members").select("id").eq("household_id", householdId));
  const known = new Set(members.map((member) => member.id));
  if (input.ratings.some((rating) => !known.has(rating.memberId))) {
    return { kind: "rejected", field: "ratings", message: "Pick ratings for people in your family." };
  }

  done(
    "save ratings",
    await db.from("meal_ratings").upsert(
      input.ratings.map((rating) => ({
        planned_meal_id: meal.id,
        household_id: householdId,
        member_id: rating.memberId,
        score: RATING_SCORES[rating.choice],
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "planned_meal_id,member_id" },
    ),
  );
  done("save note", await db.from("planned_meals").update({ rating_note: input.note }).eq("id", meal.id));

  const [current, state] = await Promise.all([
    db.from("meal_ratings").select("score").eq("planned_meal_id", meal.id),
    db
      .from("household_recipes")
      .select("not_again")
      .eq("household_id", householdId)
      .eq("recipe_id", meal.recipe_id)
      .maybeSingle(),
  ]);
  const markedNow = rows("load ratings", current).some((rating) => rating.score === RATING_SCORES.not_again);
  done(
    "save recipe state",
    await db.from("household_recipes").upsert(
      {
        household_id: householdId,
        recipe_id: meal.recipe_id,
        in_rotation: input.inRotation,
        not_again: markedNow || (row("load recipe state", state)?.not_again ?? false),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "household_id,recipe_id" },
    ),
  );
  const original = row(
    "find original recipe",
    await db.from("recipes").select("copied_from").eq("id", meal.recipe_id).maybeSingle(),
  )?.copied_from;
  if (original !== null && original !== undefined) {
    done(
      "share rotation with the original",
      await db
        .from("household_recipes")
        .update({ in_rotation: input.inRotation })
        .eq("household_id", householdId)
        .eq("recipe_id", original),
    );
  }
  return OK;
}
