import "server-only";
import {
  done,
  memberAccess,
  NOT_FOUND,
  OK,
  row,
  rows,
  UNAUTHORIZED,
  type WriteResult,
} from "@/lib/data/access";
import { today } from "@/lib/clock";
import { conflictsStillAhead } from "@/lib/data/planner-rows";
import { toIsoDate, type IsoDate } from "@/lib/dates";
import { buildPrepTasks, type PrepStep } from "@/lib/prep/build";
import { buildShoppingList } from "@/lib/shopping/build";

function parsePrepSteps(value: unknown): PrepStep[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((step: unknown): PrepStep[] => {
    if (typeof step !== "object" || step === null || !("timing" in step) || !("description" in step)) {
      return [];
    }
    const { timing, description } = step;
    return (timing === "weekend" || timing === "night_before") && typeof description === "string"
      ? [{ timing, description }]
      : [];
  });
}

export async function lockPlan(weekStart: IsoDate): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const version = row(
    "read plan inputs version",
    await db.from("households").select("plan_inputs_version").eq("id", householdId).single(),
  ).plan_inputs_version;
  const plan = row(
    "load plan to lock",
    await db
      .from("weekly_plans")
      .select(
        "id, planned_meals(id, date, kind, servings, leftover_of, recipes(title, servings, prep_steps, recipe_ingredients(ingredient_id, role, qty)))",
      )
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
  );
  if (plan === null || plan.planned_meals.length === 0) {
    return NOT_FOUND;
  }
  const [problem] = await conflictsStillAhead(access, weekStart, await today());
  if (problem !== undefined) {
    return {
      kind: "rejected",
      field: "plan",
      message: `${problem.message} Rebuild or swap that night, then lock again.`,
    };
  }

  const [household, ingredients, pantry, previous] = await Promise.all([
    db.from("households").select("weekend_prep, stores").eq("id", householdId).single(),
    db.from("ingredients").select("id, unit, pack_size, store, aisle, is_staple"),
    db.from("pantry_items").select("ingredient_id, qty").eq("household_id", householdId),
    db.from("shopping_items").select("ingredient_id, bought, added_back, packs").eq("plan_id", plan.id),
  ]);

  const householdRow = row("load household", household);
  const cooked = plan.planned_meals.flatMap((meal) =>
    meal.kind === "cook" && meal.recipes !== null ? [{ ...meal, recipe: meal.recipes }] : [],
  );
  const lines = buildShoppingList({
    meals: cooked.map((meal) => ({
      date: toIsoDate(meal.date),
      baseServings: meal.recipe.servings,
      servingsToCook:
        meal.servings +
        plan.planned_meals.reduce(
          (sum, other) =>
            other.kind === "leftovers" && other.leftover_of === meal.id ? sum + other.servings : sum,
          0,
        ),
      ingredients: meal.recipe.recipe_ingredients.flatMap((link) =>
        link.role === "primary" && link.qty !== null
          ? [{ ingredientId: link.ingredient_id, qty: link.qty }]
          : [],
      ),
    })),
    ingredients: rows("load ingredients", ingredients).map((ingredient) => ({
      id: ingredient.id,
      unit: ingredient.unit,
      packSize: ingredient.pack_size,
      store: ingredient.store,
      aisle: ingredient.aisle,
      isStaple: ingredient.is_staple,
    })),
    pantry: rows("load pantry", pantry).map((item) => ({ ingredientId: item.ingredient_id, qty: item.qty })),
    previous: rows("load previous list", previous).map((line) => ({
      ingredientId: line.ingredient_id,
      bought: line.bought,
      addedBack: line.added_back,
      packs: line.packs,
    })),
    stores: householdRow.stores,
  });

  const keep = lines.map((line) => line.ingredientId);
  const stale = db.from("shopping_items").delete().eq("plan_id", plan.id);
  done(
    "drop stale items",
    await (keep.length === 0 ? stale : stale.not("ingredient_id", "in", `(${keep.join(",")})`)),
  );
  if (lines.length > 0) {
    done(
      "save shopping list",
      await db.from("shopping_items").upsert(
        lines.map((line) => ({
          plan_id: plan.id,
          household_id: householdId,
          ingredient_id: line.ingredientId,
          needed_qty: line.neededQty,
          qty: line.qty,
          unit: line.unit,
          packs: line.packs,
          store: line.store,
          aisle: line.aisle,
          for_dates: [...line.forDates],
          bought: line.bought,
          state: line.state,
          added_back: line.addedBack,
        })),
        { onConflict: "plan_id,ingredient_id" },
      ),
    );
  }

  const mealIdByDate = new Map(cooked.map((meal) => [meal.date, meal.id]));
  const tasks = buildPrepTasks({
    weekStart,
    weekendPrep: householdRow.weekend_prep,
    meals: cooked.map((meal) => ({
      date: toIsoDate(meal.date),
      title: meal.recipe.title,
      prepSteps: parsePrepSteps(meal.recipe.prep_steps),
    })),
  }).flatMap((task) => {
    const mealId = mealIdByDate.get(task.mealDate);
    return mealId === undefined ? [] : [{ ...task, mealId }];
  });
  const existing = rows(
    "load prep tasks",
    await db.from("prep_tasks").select("id, planned_meal_id, description").eq("plan_id", plan.id),
  );
  const wanted = new Set(tasks.map((task) => `${task.mealId}:${task.description}`));
  const staleTasks = existing.filter((task) => !wanted.has(`${task.planned_meal_id}:${task.description}`));
  if (staleTasks.length > 0) {
    done(
      "drop stale prep tasks",
      await db
        .from("prep_tasks")
        .delete()
        .in(
          "id",
          staleTasks.map((task) => task.id),
        ),
    );
  }
  if (tasks.length > 0) {
    done(
      "save prep tasks",
      await db.from("prep_tasks").upsert(
        tasks.map((task) => ({
          plan_id: plan.id,
          household_id: householdId,
          planned_meal_id: task.mealId,
          timing: task.timing,
          due_at: task.dueAt,
          description: task.description,
        })),
        { onConflict: "planned_meal_id,description" },
      ),
    );
  }

  const locked = row(
    "lock plan",
    await db.rpc("lock_plan", { target_plan: plan.id, expected_version: version }),
  );
  if (!locked) {
    return {
      kind: "rejected",
      field: "plan",
      message: "Your family settings changed while the plan was locking. Check the plan and lock it again.",
    };
  }
  return OK;
}
