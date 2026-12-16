import { describe, expect, it } from "vitest";
import { memberSchema, pantrySchema, recipeSchema, settingsSchema } from "@/lib/domain/schemas";

const validSettings = {
  weeklyBudget: "250",
  shopDay: "6",
  stores: ["supermarket"],
  cuisines: [],
  dinners: { mon: "30", tue: "15", wed: "30", thu: "leftovers", fri: "45", sat: "60", sun: "60" },
};

describe("member form", () => {
  it("accepts an adult with no age and unticked boxes", () => {
    expect(memberSchema.parse({ name: " Alex ", age: "", usuallyCooks: "on" })).toEqual({
      name: "Alex",
      age: undefined,
      portionFactor: undefined,
      kidsVersion: false,
      usuallyCooks: true,
    });
  });

  it("S2.2 rejects a blank name with a message for that field", () => {
    const result = memberSchema.safeParse({ name: "   ", age: "8" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path.join("."), issue.message])).toEqual([
      ["name", "Enter a name."],
    ]);
  });
});

describe("household settings form", () => {
  it("accepts the Test family's settings", () => {
    const parsed = settingsSchema.parse(validSettings);
    expect(parsed.weeklyBudget).toBe(250);
    expect(parsed.dinners.thu).toBe("leftovers");
    expect(parsed.weekendPrep).toBe(false);
  });

  it("S2.2 rejects a negative budget", () => {
    const result = settingsSchema.safeParse({ ...validSettings, weeklyBudget: "-20" });
    expect(result.error?.issues.map((issue) => [issue.path.join("."), issue.message])).toEqual([
      ["weeklyBudget", "Budget can't be negative."],
    ]);
  });

  it("rejects a missing budget", () => {
    const result = settingsSchema.safeParse({ ...validSettings, weeklyBudget: "" });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(["Enter your weekly food budget."]);
  });
});

describe("amounts that would round to zero in the database", () => {
  const recipe = {
    title: "Soup",
    cuisine: "Italian",
    mainProtein: "vegetable",
    prepMin: "5",
    cookMin: "10",
    servings: "4",
    method: "",
    equipment: [],
  };

  it("rejects a recipe ingredient amount below 0.01", () => {
    const result = recipeSchema.safeParse({
      ...recipe,
      ingredients: [{ ingredientId: "carrot", qty: "0.004" }],
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Each amount must be at least 0.01.",
    ]);
  });

  it("rejects a recipe with no ingredients", () => {
    const result = recipeSchema.safeParse({ ...recipe, ingredients: [] });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(["Add at least one ingredient."]);
  });

  it("rejects a pantry amount below 0.01", () => {
    const result = pantrySchema.safeParse({ ingredientId: "carrot", qty: "0.004" });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(["Amount must be at least 0.01."]);
  });
});
