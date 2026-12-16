import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { admin, householdIdFor } from "../e2e/support/admin";
import { NEXT_WEEK, pinToday, TODAY } from "../e2e/support/clock";
import { completeSetupInBrowser } from "../e2e/support/family";

const EVIDENCE = ".verify/evidence";
const steps: string[] = [];

async function capture(page: Page, name: string, note: string): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  const file = `${String(steps.length + 1).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: `${EVIDENCE}/${file}`, fullPage: true });
  steps.push(`- ${file}: ${note}`);
}

test("the weekly loop: setup, check-in, plan, lock, shopping, prep, rating", async ({ page, baseURL }) => {
  await pinToday(page, TODAY, baseURL);
  const email = await completeSetupInBrowser(page);
  const householdId = (await householdIdFor(email)) ?? "";
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
  await expect(page.getByLabel("Sam home on Tuesday")).toBeVisible();
  await capture(page, "check-in", `setup finished for ${email}; landed on the check-in`);

  await page.getByLabel("Sam home on Tuesday").uncheck();
  await page.getByRole("textbox", { name: "Requests" }).fill("tacos");
  await page.getByRole("button", { name: "Build next week's plan" }).click();
  await expect(page.getByTestId("plan-night")).toHaveCount(7);
  await capture(page, "plan", "draft plan with seven nights");

  await page.getByRole("button", { name: "Lock Monday" }).click();
  await expect(page.getByRole("button", { name: "Unlock Monday" })).toBeVisible();
  await page.getByRole("button", { name: "Swap Wednesday" }).click();
  await expect(page.getByRole("button", { name: "Swap Wednesday" })).toBeEnabled();
  await capture(page, "plan-swapped", "Monday locked, Wednesday swapped");

  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await page.getByTestId("shopping-item").first().getByRole("checkbox").check();
  await capture(page, "shopping", "shopping list by store and aisle, first item ticked");

  await page.getByRole("link", { name: "Prep" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Prep" })).toBeVisible();
  await capture(page, "prep", "prep checklist");

  await pinToday(page, NEXT_WEEK[0], baseURL);
  await page.getByRole("link", { name: "This week" }).click();
  await expect(page.getByTestId("week-night")).toHaveCount(7);
  await capture(page, "week", "this week, on the Monday of the planned week");
  await page.getByRole("link", { name: "Rate Mon's dinner" }).click();
  for (const member of ["Alex", "Sam", "Mia", "Leo"]) {
    await page
      .getByRole("group", { name: `Rating from ${member}` })
      .getByLabel("Loved it")
      .check();
  }
  await page.getByRole("button", { name: "Save rating" }).click();
  await expect(page.getByRole("status")).toContainText("Rating saved");
  await capture(page, "rating", "Monday's dinner rated by all four");

  const [plan, items, ratings] = await Promise.all([
    admin.from("weekly_plans").select("status, week_start").eq("household_id", householdId),
    admin.from("shopping_items").select("id, bought").eq("household_id", householdId),
    admin.from("meal_ratings").select("score").eq("household_id", householdId),
  ]);
  expect(plan.data).toEqual([{ status: "locked", week_start: NEXT_WEEK[0] }]);
  expect(items.data?.filter((item) => item.bought)).toHaveLength(1);
  expect(ratings.data).toHaveLength(4);

  writeFileSync(
    `${EVIDENCE}/README.md`,
    [
      "# Weekly loop evidence",
      "",
      `Household ${householdId}, signed in as ${email}.`,
      "",
      ...steps,
      "",
      `Database after the run: plan locked for ${NEXT_WEEK[0]}, ${items.data?.length ?? 0} shopping items (1 bought), ${ratings.data?.length ?? 0} ratings.`,
      "",
    ].join("\n"),
  );
});
