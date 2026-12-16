import { addDays, type IsoDate } from "@/lib/dates";

export type PrepTiming = "weekend" | "night_before";

export type PrepStep = { readonly timing: PrepTiming; readonly description: string };

export type PrepMeal = {
  readonly date: IsoDate;
  readonly title: string;
  readonly prepSteps: readonly PrepStep[];
};

export type PrepTask = {
  readonly mealDate: IsoDate;
  readonly timing: PrepTiming;
  readonly dueAt: IsoDate;
  readonly description: string;
};

export function buildPrepTasks(args: {
  readonly weekStart: IsoDate;
  readonly weekendPrep: boolean;
  readonly meals: readonly PrepMeal[];
}): PrepTask[] {
  const weekendDay = addDays(args.weekStart, -1);
  const tasks = new Map<string, PrepTask>();
  for (const meal of args.meals) {
    for (const step of meal.prepSteps) {
      const timing: PrepTiming = step.timing === "weekend" && args.weekendPrep ? "weekend" : "night_before";
      tasks.set(`${meal.date}:${step.description}`, {
        mealDate: meal.date,
        timing,
        dueAt: timing === "weekend" ? weekendDay : addDays(meal.date, -1),
        description: step.description,
      });
    }
  }
  return [...tasks.values()].sort(
    (left, right) =>
      left.dueAt.localeCompare(right.dueAt) ||
      left.mealDate.localeCompare(right.mealDate) ||
      left.description.localeCompare(right.description),
  );
}
