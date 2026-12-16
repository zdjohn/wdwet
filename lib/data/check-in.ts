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
import { addDays, toIsoDate, weekDates, type IsoDate } from "@/lib/dates";
import type { CheckInInput, EventInput, PantryInput } from "@/lib/domain/schemas";

export type CheckInView = {
  readonly weekStart: IsoDate;
  readonly members: readonly { id: string; name: string }[];
  readonly away: readonly string[];
  readonly events: readonly {
    id: string;
    date: IsoDate;
    kind: "guest" | "note";
    label: string;
    portions: number | null;
  }[];
  readonly pantry: readonly { id: string; name: string; qty: number; unit: string; useFirst: boolean }[];
  readonly ingredients: readonly { id: string; name: string; unit: string }[];
  readonly budget: number | null;
  readonly householdBudget: number | null;
  readonly requests: string;
  readonly hasPlan: boolean;
};

export async function getCheckIn(access: MemberAccess, weekStart: IsoDate): Promise<CheckInView> {
  const { db, householdId } = access;
  const weekEnd = addDays(weekStart, 6);
  const [members, events, pantry, ingredients, household, plan] = await Promise.all([
    db.from("members").select("id, name").eq("household_id", householdId).order("created_at").order("name"),
    db
      .from("calendar_events")
      .select("id, member_id, date, kind, label, portions")
      .eq("household_id", householdId)
      .gte("date", weekStart)
      .lte("date", weekEnd)
      .order("date")
      .order("created_at"),
    db
      .from("pantry_items")
      .select("id, qty, unit, use_first, ingredients(name)")
      .eq("household_id", householdId)
      .order("created_at"),
    db.from("ingredients").select("id, name, unit").order("name"),
    db.from("households").select("weekly_budget").eq("id", householdId).single(),
    db
      .from("weekly_plans")
      .select("requests, budget_override, built_at")
      .eq("household_id", householdId)
      .eq("week_start", weekStart)
      .maybeSingle(),
  ]);
  const eventRows = rows("load events", events);
  const planRow = row("load check-in", plan);
  return {
    weekStart,
    members: rows("load members", members),
    away: eventRows.flatMap((event) =>
      event.kind === "away" && event.member_id !== null ? [`${event.member_id}:${event.date}`] : [],
    ),
    events: eventRows.flatMap((event) =>
      event.kind === "away"
        ? []
        : [
            {
              id: event.id,
              date: toIsoDate(event.date),
              kind: event.kind,
              label: event.label,
              portions: event.portions,
            },
          ],
    ),
    pantry: rows("load pantry", pantry).map((item) => ({
      id: item.id,
      name: item.ingredients.name,
      qty: item.qty,
      unit: item.unit,
      useFirst: item.use_first,
    })),
    ingredients: rows("load ingredients", ingredients),
    budget: planRow?.budget_override ?? null,
    householdBudget: row("load household", household).weekly_budget,
    requests: planRow?.requests ?? "",
    hasPlan: planRow?.built_at != null,
  };
}

export async function saveCheckIn(weekStart: IsoDate, input: CheckInInput): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const dates = weekDates(weekStart);
  const members = rows("load members", await db.from("members").select("id").eq("household_id", householdId));
  const shown = new Set(input.shown);
  const home = new Set(input.home);
  const kept = rows(
    "load attendance",
    await db
      .from("calendar_events")
      .select("member_id, date")
      .eq("household_id", householdId)
      .eq("kind", "away")
      .gte("date", weekStart)
      .lte("date", addDays(weekStart, 6)),
  ).flatMap((event) =>
    event.member_id !== null && !shown.has(event.member_id)
      ? [{ memberId: event.member_id, date: toIsoDate(event.date) }]
      : [],
  );
  const away = [
    ...kept,
    ...members
      .filter((member) => shown.has(member.id))
      .flatMap((member) =>
        dates
          .filter((date) => !home.has(`${member.id}:${date}`))
          .map((date) => ({ memberId: member.id, date })),
      ),
  ];

  done(
    "save check-in",
    await db.from("weekly_plans").upsert(
      {
        household_id: householdId,
        week_start: weekStart,
        requests: input.requests,
        budget_override: input.budget ?? null,
      },
      { onConflict: "household_id,week_start" },
    ),
  );
  done(
    "save attendance and use-first",
    await db.rpc("save_check_in_state", {
      target_household: householdId,
      week_start: weekStart,
      away: away.map((entry) => ({ member_id: entry.memberId, date: entry.date })),
      first_ids: input.useFirst,
    }),
  );
  return OK;
}

export async function addEvent(input: EventInput): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  if (input.kind === "guest" && input.portions === undefined) {
    return { kind: "rejected", field: "portions", message: "Enter how many extra people are eating." };
  }
  done(
    "add event",
    await access.db.from("calendar_events").insert({
      household_id: access.householdId,
      date: input.date,
      kind: input.kind,
      label: input.label,
      portions: input.kind === "guest" ? (input.portions ?? null) : null,
    }),
  );
  return OK;
}

export async function removeEvent(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const removed = rows(
    "remove event",
    await access.db
      .from("calendar_events")
      .delete()
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return removed.length === 0 ? NOT_FOUND : OK;
}

export async function addPantryItem(input: PantryInput): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const ingredient = row(
    "find ingredient",
    await db.from("ingredients").select("id, unit").eq("id", input.ingredientId).maybeSingle(),
  );
  if (ingredient === null) {
    return { kind: "rejected", field: "ingredientId", message: "Pick an ingredient from the list." };
  }
  done(
    "add pantry item",
    await db.from("pantry_items").upsert(
      {
        household_id: householdId,
        ingredient_id: ingredient.id,
        qty: input.qty,
        unit: ingredient.unit,
        use_first: input.useFirst,
      },
      { onConflict: "household_id,ingredient_id" },
    ),
  );
  return OK;
}

export async function removePantryItem(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const removed = rows(
    "remove pantry item",
    await access.db
      .from("pantry_items")
      .delete()
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return removed.length === 0 ? NOT_FOUND : OK;
}
