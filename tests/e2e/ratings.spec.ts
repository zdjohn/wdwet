import { expect, test, type Page } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK, pinToday } from "./support/clock";
import { buildPlanInBrowser, recipeIdsOnPage } from "./support/plan";
import type { SeededFamily } from "./support/family";

const MONDAY = NEXT_WEEK[0];

async function lockAndOpenTonight(page: Page, baseURL: string | undefined): Promise<SeededFamily> {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await pinToday(page, MONDAY, baseURL);
  await page.goto("/tonight");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("How was the");
  return family;
}

async function rate(page: Page, member: string, choice: string): Promise<void> {
  await page
    .getByRole("group", { name: `Rating from ${member}` })
    .getByLabel(choice)
    .check();
}

async function ratingsFor(householdId: string) {
  const { data, error } = await admin
    .from("meal_ratings")
    .select("score, members(name), planned_meals(date, recipe_id)")
    .eq("household_id", householdId);
  if (error !== null) {
    throw error;
  }
  return data.map((rating) => ({
    name: rating.members.name,
    score: rating.score,
    date: rating.planned_meals.date,
  }));
}

test(
  "S5.1 rating tonight's dinner twice keeps one rating per member, and the second replaces the first",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await lockAndOpenTonight(page, baseURL);
    for (const member of ["Alex", "Sam", "Mia"]) {
      await rate(page, member, "Loved it");
    }
    await rate(page, "Leo", "It was OK");
    await page.getByLabel("Anything to remember? (optional)").fill("Leo left the greens");
    await page.getByRole("button", { name: "Save rating" }).click();
    await expect(page.getByRole("status")).toContainText("Rating saved");

    const first = await ratingsFor(family.householdId);
    expect(first.sort((left, right) => left.name.localeCompare(right.name))).toEqual([
      { name: "Alex", score: 3, date: MONDAY },
      { name: "Leo", score: 2, date: MONDAY },
      { name: "Mia", score: 3, date: MONDAY },
      { name: "Sam", score: 3, date: MONDAY },
    ]);

    await page.reload();
    await expect(page.getByRole("group", { name: "Rating from Leo" }).getByLabel("It was OK")).toBeChecked();
    await rate(page, "Leo", "Loved it");
    await rate(page, "Sam", "It was OK");
    await page.getByRole("button", { name: "Save rating" }).click();
    await expect(page.getByRole("status")).toContainText("Rating saved");

    const second = await ratingsFor(family.householdId);
    expect(second.sort((left, right) => left.name.localeCompare(right.name))).toEqual([
      { name: "Alex", score: 3, date: MONDAY },
      { name: "Leo", score: 3, date: MONDAY },
      { name: "Mia", score: 3, date: MONDAY },
      { name: "Sam", score: 2, date: MONDAY },
    ]);

    await page.goto("/week");
    await expect(page.locator(`[data-testid="week-night"][data-date="${MONDAY}"]`)).toContainText(
      "3 loved it · 1 OK",
    );
  },
);

test(
  "S5.2 a recipe marked Not again does not appear when next week is built",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await lockAndOpenTonight(page, baseURL);
    const monday = await admin
      .from("planned_meals")
      .select("recipe_id")
      .eq("household_id", family.householdId)
      .eq("date", MONDAY)
      .single();
    const banned = monday.data?.recipe_id ?? "";
    expect(banned).not.toBe("");

    await rate(page, "Mia", "Not again");
    await rate(page, "Alex", "It was OK");
    await page.getByRole("button", { name: "Save rating" }).click();
    await expect(page.getByRole("status")).toContainText("Rating saved");
    const state = await admin
      .from("household_recipes")
      .select("not_again")
      .eq("household_id", family.householdId)
      .eq("recipe_id", banned)
      .single();
    expect(state.data?.not_again).toBe(true);

    const bannedTitle =
      (await admin.from("recipes").select("title").eq("id", banned).single()).data?.title ?? "";
    expect(bannedTitle).not.toBe("");
    await page.goto("/plan/next/check-in");
    await expect(page.getByText("Mon 28 Dec – Sun 3 Jan")).toBeVisible();
    await page.getByRole("textbox", { name: "Requests" }).fill(bannedTitle);
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    const planned = await recipeIdsOnPage(page);
    expect(planned.filter((id) => id !== "").length).toBeGreaterThanOrEqual(6);
    expect(planned).not.toContain(banned);

    await page.goto("/recipes?show=not-again");
    await expect(page.getByTestId("recipe-card").filter({ hasText: "Not again" })).toHaveCount(1);
  },
);

test("rating a leftovers night OK does not undo a Not again given to the same recipe", async ({
  page,
  baseURL,
}) => {
  const family = await lockAndOpenTonight(page, baseURL);
  const [, , wednesday, thursday] = NEXT_WEEK;
  await pinToday(page, thursday, baseURL);
  const cooked = await admin
    .from("planned_meals")
    .select("recipe_id")
    .eq("household_id", family.householdId)
    .eq("date", wednesday)
    .single();
  const recipeId = cooked.data?.recipe_id ?? "";

  await page.goto(`/tonight?date=${wednesday}`);
  await rate(page, "Leo", "Not again");
  await page.getByRole("button", { name: "Save rating" }).click();
  await expect(page.getByRole("status")).toContainText("Rating saved");

  await page.goto(`/tonight?date=${thursday}`);
  await expect(page.getByText("· leftovers")).toBeVisible();
  for (const member of ["Alex", "Sam", "Mia", "Leo"]) {
    await rate(page, member, "It was OK");
  }
  await page.getByRole("button", { name: "Save rating" }).click();
  await expect(page.getByRole("status")).toContainText("Rating saved");

  const state = await admin
    .from("household_recipes")
    .select("not_again")
    .eq("household_id", family.householdId)
    .eq("recipe_id", recipeId)
    .single();
  expect(state.data?.not_again).toBe(true);
});

test("a food rule added after the plan was locked is flagged on this week's screen", async ({
  page,
  baseURL,
}) => {
  const family = await lockAndOpenTonight(page, baseURL);
  const [, , wednesday] = NEXT_WEEK;
  const meal = await admin
    .from("planned_meals")
    .select("recipes(recipe_ingredients(ingredient_id))")
    .eq("household_id", family.householdId)
    .eq("date", wednesday)
    .single();
  const ingredientId = meal.data?.recipes?.recipe_ingredients[0]?.ingredient_id ?? "";
  const added = await admin.from("dietary_rules").insert({
    household_id: family.householdId,
    member_id: family.memberIds.Leo,
    kind: "allergy",
    ingredient_id: ingredientId,
    label: "a new allergen",
    is_hard: true,
  });
  expect(added.error).toBeNull();

  await page.goto("/week");
  const flagged = page.getByTestId("night-conflict");
  await expect(flagged.first()).toContainText("Leo can't have a new allergen");
  await expect(
    page.locator(`[data-testid="week-night"][data-date="${wednesday}"]`).getByTestId("night-conflict"),
  ).toBeVisible();
});

test(
  "S5.3 a recipe everyone loved is picked again with the loved reason when it is requested",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await lockAndOpenTonight(page, baseURL);
    const monday = await admin
      .from("planned_meals")
      .select("recipe_id, recipes(title)")
      .eq("household_id", family.householdId)
      .eq("date", MONDAY)
      .single();
    const lovedId = monday.data?.recipe_id ?? "";
    const lovedTitle = monday.data?.recipes?.title ?? "";

    for (const member of ["Alex", "Sam", "Mia", "Leo"]) {
      await rate(page, member, "Loved it");
    }
    await page.getByRole("button", { name: "Save rating" }).click();
    await expect(page.getByRole("status")).toContainText("Rating saved");

    await pinToday(page, NEXT_WEEK[6], baseURL);
    await page.goto("/plan/next/check-in");
    await page.getByRole("textbox", { name: "Requests" }).fill(lovedTitle);
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    const night = page.locator(`[data-testid="plan-night"][data-kind="cook"][data-recipe="${lovedId}"]`);
    await expect(night).toHaveCount(1);
    await expect(
      night.getByTestId("night-reason").filter({ hasText: "The family loved it last time" }),
    ).toBeVisible();
  },
);
