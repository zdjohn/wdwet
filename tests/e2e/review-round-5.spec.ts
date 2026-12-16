import { expect, test } from "@playwright/test";
import { NEXT_WEEK, pinToday } from "./support/clock";
import { addRule } from "./support/family";
import { buildPlanInBrowser, mealsWithIngredients as meals, uniqueUntagged } from "./support/plan";

const [MON, TUE, WED, THU, FRI, SAT, SUN] = NEXT_WEEK;

test("R5-S1 swapping a dinner back into a night left open brings its leftovers night back", async ({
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
  const wednesday = page.locator(`[data-testid="week-night"][data-date="${WED}"]`);
  const thursday = page.locator(`[data-testid="week-night"][data-date="${THU}"]`);
  await expect(thursday).toContainText("Leftovers: ");
  await wednesday.getByRole("button", { name: "Leave Wed open" }).click();
  await expect(wednesday).toContainText("Nothing planned");
  await expect(thursday).toContainText("Nothing planned");

  await wednesday.getByRole("button", { name: "Swap Wed's dinner" }).click();
  await expect(wednesday).not.toContainText("Nothing planned");
  await expect(thursday).toContainText("Leftovers: ");

  const after = await meals(family.householdId);
  const cooked = after.find((meal) => meal.date === WED);
  const leftovers = after.find((meal) => meal.date === THU);
  expect(cooked?.kind).toBe("cook");
  expect(leftovers).toMatchObject({ kind: "leftovers", recipe_id: cooked?.recipe_id, locked: false });
});
