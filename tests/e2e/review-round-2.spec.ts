import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK, pinToday } from "./support/clock";
import { addRule } from "./support/family";
import { buildPlanInBrowser } from "./support/plan";

const [MON, TUE, WED] = NEXT_WEEK;

async function mealOn(householdId: string, date: string) {
  const { data, error } = await admin
    .from("planned_meals")
    .select(
      "id, recipe_id, kind, recipes(title, recipe_ingredients(role, ingredients(id, name, allergen_tags)))",
    )
    .eq("household_id", householdId)
    .eq("date", date)
    .single();
  if (error !== null) {
    throw error;
  }
  return data;
}

test("R2-B1 a rule added mid-week can be repaired: swap the flagged dinner and lock the week again", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  const mondayBefore = await mealOn(family.householdId, MON);
  const wednesdayBefore = await mealOn(family.householdId, WED);
  const mondayIngredients = new Set(
    (mondayBefore.recipes?.recipe_ingredients ?? []).map((link) => link.ingredients.id),
  );
  const offending = (wednesdayBefore.recipes?.recipe_ingredients ?? []).find(
    (link) =>
      link.role === "primary" &&
      link.ingredients.allergen_tags.length === 0 &&
      !mondayIngredients.has(link.ingredients.id),
  );
  expect(offending).toBeDefined();

  await pinToday(page, TUE, baseURL);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food: offending?.ingredients.name ?? "" });
  const reopened = await admin
    .from("weekly_plans")
    .select("status")
    .eq("household_id", family.householdId)
    .single();
  expect(reopened.data?.status).toBe("draft");

  await page.goto("/week");
  const wednesday = page.locator(`[data-testid="week-night"][data-date="${WED}"]`);
  await expect(wednesday.getByTestId("night-conflict")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "This week's plan changed" })).toBeVisible();
  await wednesday.getByRole("button", { name: "Swap Wed's dinner" }).click();
  await expect(wednesday.getByTestId("night-conflict")).toHaveCount(0);
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);

  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week's plan changed" })).toHaveCount(0);

  const plan = await admin
    .from("weekly_plans")
    .select("status")
    .eq("household_id", family.householdId)
    .single();
  expect(plan.data?.status).toBe("locked");
  const mondayAfter = await mealOn(family.householdId, MON);
  expect(mondayAfter.recipe_id).toBe(mondayBefore.recipe_id);
  const wednesdayAfter = await mealOn(family.householdId, WED);
  expect(wednesdayAfter.recipe_id).not.toBe(wednesdayBefore.recipe_id);
  expect(wednesdayAfter.kind).toBe("cook");

  await page.goto("/shopping");
  await expect(page.getByRole("status").filter({ hasText: "The plan changed" })).toHaveCount(0);
  await page.goto("/prep");
  await expect(page.getByRole("status").filter({ hasText: "The plan changed" })).toHaveCount(0);
  await expect(
    page.getByTestId("prep-task").filter({ hasText: wednesdayBefore.recipes?.title ?? "none" }),
  ).toHaveCount(0);
});

test("R2-S1 the prep page says when the plan changed and drops prep for a replaced meal", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const prepRecipe = await admin
    .from("recipes")
    .select("id, title")
    .eq("title", "Family Butter Chicken")
    .single();
  const moved = await admin
    .from("planned_meals")
    .update({ recipe_id: prepRecipe.data?.id ?? "" })
    .eq("household_id", family.householdId)
    .eq("date", NEXT_WEEK[5]);
  expect(moved.error).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await page.goto("/prep");
  await expect(
    page.getByTestId("prep-task").filter({ hasText: "Family Butter Chicken" }).first(),
  ).toBeVisible();

  await page.goto("/plan/next");
  await page.getByRole("button", { name: "Swap Saturday" }).click();
  await expect(page.getByText("· draft")).toBeVisible();
  await page.goto("/prep");
  await expect(page.getByRole("status")).toContainText("The plan changed after this list was made");
  await expect(page.getByTestId("prep-task").filter({ hasText: "Family Butter Chicken" })).toHaveCount(0);
});

test("R2-S3 a copy of a Not again recipe shows it and can be brought back", async ({ page, baseURL }) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const original = (await mealOn(family.householdId, MON)).recipe_id ?? "";
  const marked = await admin
    .from("household_recipes")
    .insert({ household_id: family.householdId, recipe_id: original, not_again: true });
  expect(marked.error).toBeNull();
  const copy = await admin.rpc("copy_recipe", {
    source_recipe: original,
    target_household: family.householdId,
  });
  const copyId = copy.data ?? "";

  await page.goto(`/recipes/${copyId}`);
  await expect(page.getByText("Not again", { exact: true })).toBeVisible();

  await page.goto("/recipes?show=not-again");
  await expect(page.getByTestId("recipe-card")).toHaveCount(2);
  await page
    .getByRole("button", { name: /^Bring back / })
    .first()
    .click();
  await expect(page.getByTestId("recipe-card")).toHaveCount(0);
  const state = await admin
    .from("household_recipes")
    .select("not_again")
    .eq("household_id", family.householdId)
    .eq("recipe_id", original)
    .single();
  expect(state.data?.not_again).toBe(false);
});
