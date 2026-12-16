import { describe, expect, it } from "vitest";
import { toPlannerInput, type PlannerRows } from "@/lib/data/planner-input";
import { explainRecipe } from "@/lib/planner";
import { day } from "@/lib/planner/testing";

const RECIPE_ID = "11111111-1111-4111-8111-111111111111";

function rowsWith(patch: Partial<PlannerRows>): PlannerRows {
  return {
    weekStart: day("2026-12-28"),
    household: { cuisines: ["Indian"], equipment: ["oven"], weekly_budget: 250 },
    dinnerSettings: [
      { weekday: 1, mode: "cook", max_minutes: 30 },
      { weekday: 4, mode: "leftovers", max_minutes: null },
    ],
    members: [{ id: "m1", name: "Alex", portion_factor: 1, usually_cooks: true }],
    rules: [
      {
        id: "r1",
        member_id: null,
        ingredient_id: null,
        tag: "pork",
        kind: "religious",
        label: "pork",
        is_hard: true,
        ingredients: null,
      },
    ],
    events: [
      { member_id: "m1", date: "2026-12-29", kind: "away", portions: null },
      { member_id: null, date: "2026-12-30", kind: "guest", portions: 2 },
      { member_id: null, date: "2026-12-30", kind: "note", portions: null },
    ],
    pantry: [{ ingredient_id: "red-lentils", use_first: true }],
    checkIn: { requests: "dal please", budget_override: 200 },
    draftMeals: [{ date: "2026-12-28", kind: "cook", recipe_id: RECIPE_ID, locked: true }],
    recipes: [
      {
        id: RECIPE_ID,
        title: "Red Lentil Dal",
        cuisine: "Indian",
        main_protein: "legume",
        prep_min: 10,
        cook_min: 20,
        servings: 4,
        cost: 12,
        equipment: [],
        tags: [],
        copied_from: null,
        recipe_ingredients: [
          {
            ingredient_id: "red-lentils",
            role: "primary",
            ingredients: { name: "Red lentils", allergen_tags: [], diet_tags: [], is_staple: false },
          },
          {
            ingredient_id: "ghee",
            role: "alternative",
            ingredients: { name: "Ghee", allergen_tags: ["dairy"], diet_tags: [], is_staple: false },
          },
        ],
      },
    ],
    recipeStates: [],
    cookedBefore: [],
    ratingsBefore: [],
    ...patch,
  };
}

describe("toPlannerInput", () => {
  it("maps saved rows to the planner's input", () => {
    const input = toPlannerInput(rowsWith({}));
    expect(input.household.dinners.mon).toEqual({ kind: "cook", maxMinutes: 30 });
    expect(input.household.dinners.thu).toEqual({ kind: "leftovers" });
    expect(input.events).toEqual([
      { kind: "away", date: "2026-12-29", memberId: "m1" },
      { kind: "guests", date: "2026-12-30", portions: 2 },
    ]);
    expect(input.rules).toEqual([
      { id: "r1", memberId: null, strength: "hard", target: { kind: "tag", tag: "pork" }, label: "pork" },
    ]);
    expect(input.checkIn).toEqual({ requests: "dal please", budget: 200 });
    expect(input.draft).toEqual({ "2026-12-28": { recipeId: RECIPE_ID, locked: true } });
    expect(input.recipes[0]?.ingredients[1]).toEqual({
      ingredientId: "ghee",
      name: "ghee",
      role: "alternative",
      tags: ["dairy"],
      isStaple: false,
    });
  });

  it("S5.3 carries saved Loved it ratings into the recipe's history so its score rises", () => {
    const scoreOf = (rows: PlannerRows): number => {
      const verdict = explainRecipe({
        input: toPlannerInput(rows),
        date: day("2026-12-28"),
        recipeId: RECIPE_ID,
      });
      if (verdict.kind !== "eligible") {
        throw new Error("expected the dal to be eligible");
      }
      return verdict.score.total;
    };
    const cooked = [{ recipe_id: RECIPE_ID, date: "2026-12-21" }];
    const before = scoreOf(rowsWith({ cookedBefore: cooked }));
    const lovedRows = rowsWith({
      cookedBefore: cooked,
      ratingsBefore: [
        { score: 3, planned_meals: { recipe_id: RECIPE_ID, date: "2026-12-21" } },
        { score: 3, planned_meals: { recipe_id: RECIPE_ID, date: "2026-12-21" } },
      ],
    });
    expect(toPlannerInput(lovedRows).recipes[0]?.history).toEqual({
      cookedOn: ["2026-12-21"],
      ratings: [
        { date: "2026-12-21", value: 3 },
        { date: "2026-12-21", value: 3 },
      ],
      inRotation: false,
      notAgain: false,
    });
    expect(scoreOf(lovedRows)).toBeGreaterThan(before);
    expect(scoreOf(lovedRows)).toBeGreaterThan(scoreOf(rowsWith({})));
  });

  it("S5.2 carries the household's Not again flag into the recipe's history", () => {
    const input = toPlannerInput(
      rowsWith({ recipeStates: [{ recipe_id: RECIPE_ID, in_rotation: false, not_again: true }] }),
    );
    expect(explainRecipe({ input, date: day("2026-12-28"), recipeId: RECIPE_ID })).toMatchObject({
      kind: "excluded",
    });
  });

  it("R2-S5 a hard allergy rule on one ingredient reaches the planner covering that ingredient's allergens", () => {
    const input = toPlannerInput(
      rowsWith({
        rules: [
          {
            id: "r2",
            member_id: "m1",
            ingredient_id: "ghee",
            tag: null,
            kind: "allergy",
            label: "ghee",
            is_hard: true,
            ingredients: { allergen_tags: ["dairy"], diet_tags: [] },
          },
        ],
      }),
    );
    expect(input.rules[0]?.target).toEqual({
      kind: "ingredient",
      ingredientId: "ghee",
      coveredTags: ["dairy"],
    });
    expect(explainRecipe({ input, date: day("2026-12-28"), recipeId: RECIPE_ID })).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "hard_rule", ruleId: "r2" }],
    });
  });

  it("R2-S3 a copy carries its original's cooking dates, ratings, rotation and Not again", () => {
    const COPY_ID = "22222222-2222-4222-8222-222222222222";
    const base = rowsWith({});
    const original = base.recipes[0];
    if (original === undefined) {
      throw new Error("fixture missing");
    }
    const rows = rowsWith({
      recipes: [original, { ...original, id: COPY_ID, title: "Our dal", copied_from: RECIPE_ID }],
      cookedBefore: [{ recipe_id: RECIPE_ID, date: "2026-12-21" }],
      ratingsBefore: [{ score: 2, planned_meals: { recipe_id: RECIPE_ID, date: "2026-12-21" } }],
      recipeStates: [{ recipe_id: RECIPE_ID, in_rotation: true, not_again: true }],
    });
    const copy = toPlannerInput(rows).recipes.find((recipe) => recipe.id === COPY_ID);
    expect(copy?.history).toEqual({
      cookedOn: ["2026-12-21"],
      ratings: [{ date: "2026-12-21", value: 2 }],
      inRotation: true,
      notAgain: true,
    });
  });
});
