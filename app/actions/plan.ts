"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { today } from "@/lib/clock";
import { addEvent, addPantryItem, removeEvent, removePantryItem, saveCheckIn } from "@/lib/data/check-in";
import { lockPlan } from "@/lib/data/lock";
import { buildPlan, clearNight, setMealLock, swapMeal } from "@/lib/data/plans";
import { addDays, isIsoDate, nextWeekStart, startOfWeek, type IsoDate } from "@/lib/dates";
import { checkInSchema, eventSchema, memberIdSchema, pantrySchema } from "@/lib/domain/schemas";
import { invalidFromZod, stateFromWrite, type FormState } from "@/lib/forms";

function refreshAll(): void {
  revalidatePath("/", "layout");
}

const weekSchema = z.object({ week: z.iso.date() });
const nightSchema = z.object({ date: z.iso.date() });

const STALE_WEEK: FormState = {
  status: "not_found",
  message: "This page is for a week that has already started. Reload to plan the coming week.",
};
const NO_SUCH_NIGHT: FormState = { status: "not_found", message: "That night is not in next week's plan." };

async function weekOnPage(
  formData: FormData,
  allowed: "next_week" | "this_or_next_week",
): Promise<IsoDate | null> {
  const parsed = weekSchema.safeParse({ week: formData.get("week") });
  const currentDay = await today();
  const next = nextWeekStart(currentDay);
  const current = startOfWeek(currentDay);
  if (!parsed.success) {
    return null;
  }
  if (parsed.data.week === next) {
    return next;
  }
  return allowed === "this_or_next_week" && parsed.data.week === current ? current : null;
}

function nightIn(weekStart: IsoDate, formData: FormData): IsoDate | null {
  const parsed = nightSchema.safeParse({ date: formData.get("date") });
  if (!parsed.success || !isIsoDate(parsed.data.date)) {
    return null;
  }
  const date = parsed.data.date;
  return date >= weekStart && date <= addDays(weekStart, 6) ? date : null;
}

export async function saveCheckInAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = checkInSchema.safeParse({
    shown: formData.getAll("shown"),
    home: formData.getAll("home"),
    useFirst: formData.getAll("useFirst"),
    budget: formData.get("budget") ?? undefined,
    requests: formData.get("requests") ?? "",
  });
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const weekStart = await weekOnPage(formData, "next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const saved = await saveCheckIn(weekStart, parsed.data);
  if (saved.kind !== "ok") {
    return stateFromWrite(saved, "Saved.");
  }
  const built = await buildPlan(weekStart);
  refreshAll();
  if (built.kind !== "ok") {
    return stateFromWrite(built, "Saved.");
  }
  redirect("/plan/next");
}

export async function addEventAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await addEvent(parsed.data);
  refreshAll();
  return stateFromWrite(result, "Added.");
}

export async function removeEventAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = memberIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) {
    return invalidFromZod(id.error);
  }
  const result = await removeEvent(id.data.id);
  refreshAll();
  return stateFromWrite(result, "Removed.");
}

export async function addPantryItemAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = pantrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await addPantryItem(parsed.data);
  refreshAll();
  return stateFromWrite(result, "Added to your pantry.");
}

export async function removePantryItemAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = memberIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) {
    return invalidFromZod(id.error);
  }
  const result = await removePantryItem(id.data.id);
  refreshAll();
  return stateFromWrite(result, "Removed.");
}

export async function rebuildPlanAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const weekStart = await weekOnPage(formData, "next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const result = await buildPlan(weekStart);
  refreshAll();
  return stateFromWrite(result, "Plan rebuilt. Locked meals stayed put.");
}

export async function swapMealAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const weekStart = await weekOnPage(formData, "this_or_next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const date = nightIn(weekStart, formData);
  if (date === null) {
    return NO_SUCH_NIGHT;
  }
  const result = await swapMeal(weekStart, date);
  refreshAll();
  if (result.kind === "unchanged") {
    return { status: "invalid", message: result.message, fieldErrors: { date: result.message } };
  }
  return stateFromWrite(result, "Swapped.");
}

export async function clearNightAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const weekStart = await weekOnPage(formData, "this_or_next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const date = nightIn(weekStart, formData);
  if (date === null) {
    return NO_SUCH_NIGHT;
  }
  const result = await clearNight(weekStart, date);
  refreshAll();
  return stateFromWrite(result, "Left open.");
}

export async function toggleMealLockAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const weekStart = await weekOnPage(formData, "next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const date = nightIn(weekStart, formData);
  if (date === null) {
    return NO_SUCH_NIGHT;
  }
  const locked = formData.get("locked") === "true";
  const result = await setMealLock(weekStart, date, locked);
  refreshAll();
  return stateFromWrite(result, locked ? "Locked." : "Unlocked.");
}

export async function lockPlanAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const weekStart = await weekOnPage(formData, "this_or_next_week");
  if (weekStart === null) {
    return STALE_WEEK;
  }
  const result = await lockPlan(weekStart);
  refreshAll();
  if (result.kind !== "ok") {
    return stateFromWrite(result, "Locked.");
  }
  if (formData.get("stay") === "1") {
    return { status: "ok", message: "Locked. Shopping and prep are up to date." };
  }
  redirect("/shopping");
}
