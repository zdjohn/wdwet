import "server-only";
import { today } from "@/lib/clock";
import {
  memberAccess,
  NOT_FOUND,
  OK,
  row,
  rows,
  UNAUTHORIZED,
  type MemberAccess,
  type WriteResult,
} from "@/lib/data/access";
import { toIsoDate, startOfWeek, WEEKDAY_LABELS, weekdayOf, type IsoDate } from "@/lib/dates";
import { AISLES, STORE_LABELS, STORES } from "@/lib/domain/food-tags";

export type ShoppingItemView = {
  readonly id: string;
  readonly name: string;
  readonly amount: string;
  readonly forDays: string;
  readonly bought: boolean;
};

export type ShoppingListView = {
  readonly weekStart: IsoDate;
  readonly planChanged: boolean;
  readonly fixAt: "/week" | "/plan/next";
  readonly shopDay: number;
  readonly stores: readonly {
    readonly store: string;
    readonly label: string;
    readonly count: number;
    readonly aisles: readonly { readonly aisle: string; readonly items: readonly ShoppingItemView[] }[];
  }[];
  readonly skipped: readonly {
    readonly id: string;
    readonly name: string;
    readonly reason: "in_pantry" | "staple";
  }[];
};

function rank(order: readonly string[], value: string): number {
  const index = order.indexOf(value);
  return index === -1 ? order.length : index;
}

function storeLabel(store: string): string {
  const known = STORES.find((candidate) => candidate === store);
  return known === undefined ? store : STORE_LABELS[known];
}

export async function shoppingPlan(
  access: MemberAccess,
): Promise<{ id: string; weekStart: IsoDate; status: string } | null> {
  const plan = row(
    "find shopping plan",
    await access.db
      .from("weekly_plans")
      .select("id, week_start, status")
      .eq("household_id", access.householdId)
      .not("locked_at", "is", null)
      .gte("week_start", startOfWeek(await today()))
      .order("week_start", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  return plan === null ? null : { id: plan.id, weekStart: toIsoDate(plan.week_start), status: plan.status };
}

export async function getShoppingList(access: MemberAccess): Promise<ShoppingListView | null> {
  const plan = await shoppingPlan(access);
  if (plan === null) {
    return null;
  }
  const { db, householdId } = access;
  const [items, household] = await Promise.all([
    db
      .from("shopping_items")
      .select("id, qty, unit, packs, store, aisle, for_dates, bought, state, ingredients(name, pack_label)")
      .eq("plan_id", plan.id),
    db.from("households").select("shop_day").eq("id", householdId).single(),
  ]);
  const all = rows("load shopping list", items).sort((left, right) =>
    left.ingredients.name.localeCompare(right.ingredients.name),
  );
  const needed = all.filter((item) => item.state === "needed");
  const storeNames = [...new Set(needed.map((item) => item.store))].sort(
    (left, right) => rank(STORES, left) - rank(STORES, right) || left.localeCompare(right),
  );

  return {
    weekStart: plan.weekStart,
    planChanged: plan.status !== "locked",
    fixAt: plan.weekStart <= (await today()) ? "/week" : "/plan/next",
    shopDay: row("load household", household).shop_day,
    stores: storeNames.map((store) => {
      const inStore = needed.filter((item) => item.store === store);
      const aisles = [...new Set(inStore.map((item) => item.aisle))].sort(
        (left, right) => rank(AISLES, left) - rank(AISLES, right) || left.localeCompare(right),
      );
      return {
        store,
        label: storeLabel(store),
        count: inStore.length,
        aisles: aisles.map((aisle) => ({
          aisle,
          items: inStore
            .filter((item) => item.aisle === aisle)
            .map((item) => ({
              id: item.id,
              name: item.ingredients.name,
              amount: `${item.packs} × ${item.ingredients.pack_label}`,
              forDays: item.for_dates.map((date) => WEEKDAY_LABELS[weekdayOf(toIsoDate(date))]).join(", "),
              bought: item.bought,
            })),
        })),
      };
    }),
    skipped: all.flatMap((item) =>
      item.state === "needed" ? [] : [{ id: item.id, name: item.ingredients.name, reason: item.state }],
    ),
  };
}

export async function setItemBought(id: string, bought: boolean): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const updated = rows(
    "tick item",
    await access.db
      .from("shopping_items")
      .update({ bought })
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}

export async function addBackItem(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const updated = rows(
    "add item back",
    await access.db
      .from("shopping_items")
      .update({ state: "needed", added_back: true })
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}

export type PrepTaskView = {
  readonly id: string;
  readonly description: string;
  readonly done: boolean;
  readonly mealTitle: string;
  readonly mealDay: string;
};

export type PrepView = {
  readonly weekStart: IsoDate;
  readonly planChanged: boolean;
  readonly fixAt: "/week" | "/plan/next";
  readonly groups: readonly {
    readonly dueAt: IsoDate;
    readonly timing: "weekend" | "night_before";
    readonly tasks: readonly PrepTaskView[];
  }[];
  readonly mealsWithoutPrep: readonly string[];
};

export async function getPrep(access: MemberAccess): Promise<PrepView | null> {
  const latest = await shoppingPlan(access);
  if (latest === null) {
    return null;
  }
  const { db, householdId } = access;
  const currentDay = await today();
  const plans = rows(
    "find prep plans",
    await db
      .from("weekly_plans")
      .select("id")
      .eq("household_id", householdId)
      .not("locked_at", "is", null)
      .gte("week_start", startOfWeek(currentDay)),
  ).map((plan) => plan.id);
  const [tasks, meals] = await Promise.all([
    db
      .from("prep_tasks")
      .select("id, plan_id, timing, due_at, description, done, planned_meals(date, recipes(title))")
      .in("plan_id", plans)
      .order("due_at")
      .order("description"),
    db
      .from("planned_meals")
      .select("id, date, recipes(title), prep_tasks(id)")
      .eq("plan_id", latest.id)
      .eq("kind", "cook")
      .order("date"),
  ]);
  const taskRows = rows("load prep tasks", tasks).filter(
    (task) => task.plan_id === latest.id || task.due_at >= currentDay,
  );
  const keys = [...new Set(taskRows.map((task) => `${task.due_at}|${task.timing}`))];
  return {
    weekStart: latest.weekStart,
    planChanged: latest.status !== "locked",
    fixAt: latest.weekStart <= currentDay ? "/week" : "/plan/next",
    groups: keys.map((key) => {
      const [dueAt = "", timing] = key.split("|");
      return {
        dueAt: toIsoDate(dueAt),
        timing: timing === "weekend" ? ("weekend" as const) : ("night_before" as const),
        tasks: taskRows
          .filter((task) => `${task.due_at}|${task.timing}` === key)
          .map((task) => ({
            id: task.id,
            description: task.description,
            done: task.done,
            mealTitle: task.planned_meals.recipes?.title ?? "Dinner",
            mealDay: WEEKDAY_LABELS[weekdayOf(toIsoDate(task.planned_meals.date))],
          })),
      };
    }),
    mealsWithoutPrep: rows("load meals", meals).flatMap((meal) =>
      meal.prep_tasks.length === 0 && meal.recipes !== null ? [meal.recipes.title] : [],
    ),
  };
}

export async function setTaskDone(id: string, isDone: boolean): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const updated = rows(
    "tick task",
    await access.db
      .from("prep_tasks")
      .update({ done: isDone })
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}
