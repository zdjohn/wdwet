import { describe, expect, it } from "vitest";
import { day } from "@/lib/planner/testing";
import { buildPrepTasks } from "@/lib/prep/build";

const MEALS = [
  {
    date: day("2026-12-21"),
    title: "Dal and rice",
    prepSteps: [{ timing: "night_before" as const, description: "Soak the lentils" }],
  },
  {
    date: day("2026-12-23"),
    title: "Honey soy chicken",
    prepSteps: [
      { timing: "night_before" as const, description: "Marinate the chicken" },
      { timing: "weekend" as const, description: "Batch-cook the sauce" },
    ],
  },
  { date: day("2026-12-25"), title: "Fried rice", prepSteps: [] },
];

describe("buildPrepTasks", () => {
  it("S4.4 gives every meal that needs prep its tasks, due on the weekend or the night before", () => {
    const tasks = buildPrepTasks({ weekStart: day("2026-12-21"), weekendPrep: true, meals: MEALS });
    expect(tasks).toEqual([
      {
        mealDate: "2026-12-21",
        timing: "night_before",
        dueAt: "2026-12-20",
        description: "Soak the lentils",
      },
      { mealDate: "2026-12-23", timing: "weekend", dueAt: "2026-12-20", description: "Batch-cook the sauce" },
      {
        mealDate: "2026-12-23",
        timing: "night_before",
        dueAt: "2026-12-22",
        description: "Marinate the chicken",
      },
    ]);
    expect(tasks.map((task) => task.mealDate)).not.toContain("2026-12-25");
  });

  it("moves weekend batch steps to the night before when the family can't prep on weekends", () => {
    const tasks = buildPrepTasks({ weekStart: day("2026-12-21"), weekendPrep: false, meals: MEALS });
    expect(tasks.find((task) => task.description === "Batch-cook the sauce")).toEqual({
      mealDate: "2026-12-23",
      timing: "night_before",
      dueAt: "2026-12-22",
      description: "Batch-cook the sauce",
    });
  });
});
