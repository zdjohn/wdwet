import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK, pinToday } from "./support/clock";
import { addRule } from "./support/family";
import { buildPlanInBrowser, mealsWithIngredients as meals, uniqueUntagged } from "./support/plan";

const [MON, TUE, WED, THU, FRI, SAT, SUN] = NEXT_WEEK;

test("R4-S1 leaving a dinner open also opens the leftovers night that depended on it", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  const food = uniqueUntagged(await meals(family.householdId), WED, [MON, TUE, FRI, SAT, SUN]);

  await pinToday(page, TUE, baseURL);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food });
  await page.goto("/week");
  await page
    .locator(`[data-testid="week-night"][data-date="${WED}"]`)
    .getByRole("button", { name: "Leave Wed open" })
    .click();
  const thursday = page.locator(`[data-testid="week-night"][data-date="${THU}"]`);
  await expect(thursday).toContainText("Nothing planned");
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);

  const after = await meals(family.householdId);
  expect(
    after.filter((meal) => meal.date === WED || meal.date === THU).map((meal) => [meal.kind, meal.recipe_id]),
  ).toEqual([
    ["unfilled", null],
    ["unfilled", null],
  ]);

  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect
    .poll(
      async () =>
        (await admin.from("weekly_plans").select("status").eq("household_id", family.householdId).single())
          .data?.status,
    )
    .toBe("locked");
  await expect(page.locator(`[data-testid="week-night"][data-date="${WED}"]`)).toContainText(
    "Nothing planned",
  );
});

test("R4-S3 and R4-S4 a mid-week swap leaves an eaten night and a night left open exactly as they were", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  const before = await meals(family.householdId);
  const mondayFood = uniqueUntagged(before, MON, [TUE, WED, FRI, SAT, SUN]);
  const fridayFood = uniqueUntagged(before, FRI, [MON, TUE, WED, SAT, SUN]);
  const saturdayFood = uniqueUntagged(before, SAT, [MON, TUE, WED, FRI, SUN]);

  await pinToday(page, TUE, baseURL);
  await page.goto("/family");
  for (const food of [mondayFood, fridayFood, saturdayFood]) {
    await addRule(page, { who: "Leo", kind: "Allergy", food });
  }
  await page.goto("/week");
  await page
    .locator(`[data-testid="week-night"][data-date="${SAT}"]`)
    .getByRole("button", { name: "Leave Sat open" })
    .click();
  await expect(page.locator(`[data-testid="week-night"][data-date="${SAT}"]`)).toContainText(
    "Nothing planned",
  );
  await page
    .locator(`[data-testid="week-night"][data-date="${FRI}"]`)
    .getByRole("button", { name: "Swap Fri's dinner" })
    .click();
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);

  const after = await meals(family.householdId);
  const pick = (rows: typeof after, date: string) => {
    const row = rows.find((meal) => meal.date === date);
    return { id: row?.id, kind: row?.kind, recipe: row?.recipe_id };
  };
  expect(pick(after, MON)).toEqual(pick(before, MON));
  expect(pick(after, SAT)).toEqual({ id: pick(before, SAT).id, kind: "unfilled", recipe: null });
  expect(pick(after, FRI).kind).toBe("cook");
  expect(pick(after, FRI).recipe).not.toBe(pick(before, FRI).recipe);
});
