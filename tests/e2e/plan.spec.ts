import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK } from "./support/clock";
import {
  buildPlanInBrowser,
  nightTitle,
  plannedMeals,
  recipeIdsOnPage,
  startFamilyAtCheckIn,
} from "./support/plan";

const [MON, TUE, WED, THU, , SAT] = NEXT_WEEK;

test(
  "S3.1 saving the check-in with Sam out on Tuesday saves attendance and events",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await startFamilyAtCheckIn(page, baseURL);
    await page.getByLabel("Sam home on Tuesday").uncheck();

    const eventForm = page.getByRole("form", { name: "Add something different" });
    await eventForm.getByLabel("Day").selectOption(SAT);
    await eventForm.getByLabel("Type").selectOption("guest");
    await eventForm.getByLabel("What's different").fill("Grandma for dinner");
    await eventForm.getByLabel("Extra people").fill("1");
    await eventForm.getByRole("button", { name: "+ Add" }).click();
    await expect(page.getByTestId("event-chip")).toContainText("Sat · Grandma for dinner (+1)");

    await expect(page.getByLabel("Sam home on Tuesday")).not.toBeChecked();
    await page.getByRole("textbox", { name: "Requests" }).fill("Mia asked for tacos");
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);

    const events = await admin
      .from("calendar_events")
      .select("member_id, date, kind, label, portions")
      .eq("household_id", family.householdId)
      .order("date");
    expect(events.data).toEqual([
      { member_id: family.memberIds.Sam, date: TUE, kind: "away", label: "", portions: null },
      { member_id: null, date: SAT, kind: "guest", label: "Grandma for dinner", portions: 1 },
    ]);
    const plan = await admin
      .from("weekly_plans")
      .select("requests, week_start")
      .eq("household_id", family.householdId);
    expect(plan.data).toEqual([{ requests: "Mia asked for tacos", week_start: MON }]);

    await page.goto("/plan/next/check-in");
    await expect(page.getByLabel("Sam home on Tuesday")).not.toBeChecked();
    await expect(page.getByLabel("Sam home on Monday")).toBeChecked();
    await expect(page.getByRole("textbox", { name: "Requests" })).toHaveValue("Mia asked for tacos");
  },
);

test(
  "S3.2 building the plan gives a draft with 7 dinner slots, and Thursday is leftovers",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    await expect(page.locator(`[data-testid="plan-night"][data-date="${THU}"]`)).toHaveAttribute(
      "data-kind",
      "leftovers",
    );
    await expect(page.locator(`[data-testid="plan-night"][data-date="${THU}"]`)).toContainText(
      "Leftovers night",
    );
    await expect(page.getByTestId("dinner-summary")).toHaveText("6 cooked · 1 leftovers");
    await expect(page.getByText("· draft")).toBeVisible();

    const meals = await plannedMeals(family.householdId);
    expect(meals.map((meal) => meal.date)).toEqual([...NEXT_WEEK]);
    expect(meals.map((meal) => meal.kind)).toEqual([
      "cook",
      "cook",
      "cook",
      "leftovers",
      "cook",
      "cook",
      "cook",
    ]);
    const status = await admin
      .from("weekly_plans")
      .select("status")
      .eq("household_id", family.householdId)
      .single();
    expect(status.data?.status).toBe("draft");
  },
);

test(
  "S3.3 no planned recipe has an ingredient tagged peanut or pork",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    const meals = await plannedMeals(family.householdId);
    const tags = meals.flatMap((meal) =>
      (meal.recipes?.recipe_ingredients ?? []).flatMap((link) => [
        ...link.ingredients.allergen_tags,
        ...link.ingredients.diet_tags,
      ]),
    );
    expect(tags.length).toBeGreaterThan(20);
    expect(tags).not.toContain("peanut");
    expect(tags).not.toContain("pork");
    await expect(page.getByTestId("rule-summary")).toHaveText("Every dinner fits your food rules");
    await expect(page.getByTestId("rule-list")).toContainText("Checked against peanut and pork");
  },
);

test(
  "S3.4 prep plus cook time never exceeds the night's limit",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    const meals = await plannedMeals(family.householdId);
    const limits = [30, 15, 30, null, 45, 60, 60];
    const minutes = meals.map((meal) =>
      meal.kind === "cook" && meal.recipes !== null ? meal.recipes.prep_min + meal.recipes.cook_min : null,
    );
    expect(minutes.filter((value) => value !== null)).toHaveLength(6);
    minutes.forEach((value, index) => {
      const limit = limits[index];
      if (value !== null && limit !== null && limit !== undefined) {
        expect(value).toBeLessThanOrEqual(limit);
      }
    });
  },
);

test(
  "S3.5 servings equal the attendees' portion factors, and Tuesday excludes Sam",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    const meals = await plannedMeals(family.householdId);
    expect(meals.map((meal) => meal.servings)).toEqual([3.25, 2.25, 3.25, 3.25, 3.25, 3.25, 3.25]);
  },
);

test("S3.6 no cuisine repeats on back-to-back nights", { tag: "@smoke" }, async ({ page, baseURL }) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const meals = await plannedMeals(family.householdId);
  const cuisines = meals.map((meal) => meal.recipes?.cuisine ?? null);
  expect(cuisines.every((cuisine) => cuisine !== null)).toBe(true);
  expect(cuisines[3]).toBe(cuisines[2]);
  for (const [left, right] of [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
    [5, 6],
  ] as const) {
    expect(cuisines[left]).not.toBe(cuisines[right]);
  }
});

test(
  "S3.7 swapping Wednesday with Monday locked changes Wednesday and leaves Monday alone",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    const mondayBefore = await nightTitle(page, MON);
    const wednesdayBefore = await nightTitle(page, WED);

    await page.getByRole("button", { name: "Lock Monday" }).click();
    await expect(page.getByRole("button", { name: "Unlock Monday" })).toBeVisible();
    await page.getByRole("button", { name: "Swap Wednesday" }).click();
    await expect
      .poll(async () => nightTitle(page, WED), { message: "Wednesday should get a different recipe" })
      .not.toBe(wednesdayBefore);
    expect(await nightTitle(page, MON)).toBe(mondayBefore);

    const meals = await plannedMeals(family.householdId);
    const wednesday = meals[2];
    const tags = (wednesday?.recipes?.recipe_ingredients ?? []).flatMap((link) => [
      ...link.ingredients.allergen_tags,
      ...link.ingredients.diet_tags,
    ]);
    expect(wednesday?.kind).toBe("cook");
    expect(tags).not.toContain("peanut");
    expect(tags).not.toContain("pork");
    expect((wednesday?.recipes?.prep_min ?? 99) + (wednesday?.recipes?.cook_min ?? 99)).toBeLessThanOrEqual(
      30,
    );
    expect(meals[0]?.locked).toBe(true);
    expect(meals[3]?.recipe_id).toBe(wednesday?.recipe_id);
  },
);

test(
  "S3.8 building twice with the same inputs gives identical plans",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    await buildPlanInBrowser(page, baseURL);
    const first = await recipeIdsOnPage(page);
    expect(first.filter((id) => id !== "")).toHaveLength(7);

    await page.getByRole("button", { name: "Rebuild unlocked nights" }).click();
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    await page.goto("/plan/next/check-in");
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    expect(await recipeIdsOnPage(page)).toEqual(first);
  },
);

test(
  "S3.9 rules that exclude every recipe for one night give a clear message while the rest builds",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await startFamilyAtCheckIn(page, baseURL);
    const nan = await admin
      .from("members")
      .insert({ household_id: family.householdId, name: "Nan", portion_factor: 1 })
      .select("id")
      .single();
    const nanId = nan.data?.id ?? "";
    const ingredients = await admin.from("ingredients").select("id, name");
    const inserted = await admin.from("dietary_rules").insert(
      (ingredients.data ?? []).map((ingredient) => ({
        household_id: family.householdId,
        member_id: nanId,
        kind: "medical" as const,
        ingredient_id: ingredient.id,
        label: ingredient.name.toLowerCase(),
        is_hard: true,
      })),
    );
    expect(inserted.error).toBeNull();

    await page.reload();
    for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Sunday"]) {
      await page.getByLabel(`Nan home on ${day}`).uncheck();
    }
    await page.getByLabel("Sam home on Tuesday").uncheck();
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);

    const saturday = page.locator(`[data-testid="plan-night"][data-date="${SAT}"]`);
    await expect(saturday).toHaveAttribute("data-kind", "unfilled");
    await expect(saturday.getByTestId("night-message")).toContainText("No recipe fits Saturday");
    await expect(saturday.getByTestId("night-message")).toContainText("break a food rule");
    await expect(page.getByTestId("dinner-summary")).toHaveText("5 cooked · 1 leftovers · 1 open");
    const kinds = await page
      .getByTestId("plan-night")
      .evaluateAll((nights) => nights.map((night) => night.getAttribute("data-kind")));
    expect(kinds).toEqual(["cook", "cook", "cook", "leftovers", "cook", "unfilled", "cook"]);
  },
);

test(
  "S3.10 each meal on the plan screen shows why it was picked",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    await buildPlanInBrowser(page, baseURL);
    const nights = page.getByTestId("plan-night");
    for (let index = 0; index < 7; index += 1) {
      const reasons = nights.nth(index).getByTestId("night-reason");
      await expect(reasons.first()).toBeVisible();
      expect((await reasons.first().textContent())?.length ?? 0).toBeGreaterThan(5);
    }
    await expect(
      nights.nth(1).getByTestId("night-reason").filter({ hasText: "fits Tuesday's 15 min" }),
    ).toBeVisible();
    await expect(nights.nth(3).getByTestId("night-reason")).toContainText("Leftovers from Wednesday's");
  },
);

test("a food rule added after the plan was built stops the plan from being locked", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const meals = await plannedMeals(family.householdId);
  const offending = meals[0]?.recipes?.recipe_ingredients[0]?.ingredients.id ?? "";
  expect(offending).not.toBe("");
  const added = await admin.from("dietary_rules").insert({
    household_id: family.householdId,
    member_id: null,
    kind: "allergy",
    ingredient_id: offending,
    label: "a new allergen",
    is_hard: true,
  });
  expect(added.error).toBeNull();

  await page.reload();
  await expect(
    page.locator(`[data-testid="plan-night"][data-date="${MON}"]`).getByTestId("night-conflict"),
  ).toContainText("no longer fits Monday");
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Rebuild or swap that night" })).toBeVisible();
  await expect(page).toHaveURL(/\/plan\/next$/);
  const plan = await admin
    .from("weekly_plans")
    .select("status")
    .eq("household_id", family.householdId)
    .single();
  expect(plan.data?.status).toBe("draft");
  const items = await admin.from("shopping_items").select("id").eq("household_id", family.householdId);
  expect(items.data).toEqual([]);

  await page.getByRole("button", { name: "Rebuild unlocked nights" }).click();
  await expect
    .poll(async () => {
      const rebuilt = await plannedMeals(family.householdId);
      return rebuilt.flatMap(
        (meal) => meal.recipes?.recipe_ingredients.map((link) => link.ingredients.id) ?? [],
      );
    })
    .not.toContain(offending);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
});
