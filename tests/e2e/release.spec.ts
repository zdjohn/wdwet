import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { admin, householdIdFor } from "./support/admin";
import { freshEmail, signIn } from "./support/auth";
import { NEXT_WEEK, pinToday, TODAY } from "./support/clock";
import { completeSetupInBrowser } from "./support/family";
import { buildPlanInBrowser } from "./support/plan";

const MONDAY = NEXT_WEEK[0];

test(
  "S6.1 the weekly loop runs end to end: setup, check-in, plan, lock, shopping, prep and rating",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    await pinToday(page, TODAY, baseURL);
    const email = await completeSetupInBrowser(page);
    const householdId = (await householdIdFor(email)) ?? "";

    await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
    await page.getByLabel("Sam home on Tuesday").uncheck();
    await page.getByRole("textbox", { name: "Requests" }).fill("butter chicken, tagine, dal");
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    await expect(page.getByTestId("dinner-summary")).toHaveText("6 cooked · 1 leftovers");
    await expect(page.getByTestId("rule-summary")).toHaveText("Every dinner fits your food rules");
    await expect(page.getByTestId("rule-list")).toContainText("Checked against peanut and pork");

    await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
    await expect(page).toHaveURL(/\/shopping$/);
    const firstItem = page.getByTestId("shopping-item").first();
    await firstItem.getByRole("checkbox").check();
    await expect
      .poll(
        async () =>
          (await admin.from("shopping_items").select("id").eq("household_id", householdId).eq("bought", true))
            .data?.length,
      )
      .toBe(1);

    await page.getByRole("link", { name: "Prep" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Prep" })).toBeVisible();
    await expect(page.getByText("For Mon 21 Dec – Sun 27 Dec", { exact: true })).toBeVisible();
    const firstTask = page.getByTestId("prep-task").first();
    await expect(firstTask).toBeVisible();
    await firstTask.getByRole("checkbox").check();
    await expect
      .poll(
        async () =>
          (await admin.from("prep_tasks").select("id").eq("household_id", householdId).eq("done", true)).data
            ?.length,
      )
      .toBe(1);

    await pinToday(page, MONDAY, baseURL);
    await page.getByRole("link", { name: "This week" }).click();
    await expect(page.getByTestId("week-night")).toHaveCount(7);
    await page.getByRole("link", { name: "Rate Mon's dinner" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("How was the");
    for (const member of ["Alex", "Sam", "Mia", "Leo"]) {
      await page
        .getByRole("group", { name: `Rating from ${member}` })
        .getByLabel("Loved it")
        .check();
    }
    await page.getByLabel("Add to our regular rotation").check();
    await page.getByRole("button", { name: "Save rating" }).click();
    await expect(page.getByRole("status")).toContainText("Rating saved");

    const ratings = await admin.from("meal_ratings").select("score").eq("household_id", householdId);
    expect(ratings.data?.map((rating) => rating.score)).toEqual([3, 3, 3, 3]);
    const rotation = await admin
      .from("household_recipes")
      .select("in_rotation, not_again")
      .eq("household_id", householdId);
    expect(rotation.data).toEqual([{ in_rotation: true, not_again: false }]);
  },
);

async function visitEveryRoute(
  page: Page,
  baseURL: string | undefined,
  visit: (route: string) => Promise<void>,
): Promise<string[]> {
  const visited: string[] = [];
  const go = async (route: string) => {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await visit(route);
    visited.push(route.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, ":id").replace(/\?.*$/, ""));
  };

  await go("/login");
  await pinToday(page, TODAY, baseURL);
  await signIn(page, freshEmail("routes-new"));
  await go("/setup");
  await page.context().clearCookies();

  const family = await buildPlanInBrowser(page, baseURL);
  await visit("/plan/next");
  visited.push("/plan/next");
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await visit("/shopping");
  visited.push("/shopping");
  await go("/plan/next/check-in");
  await go("/prep");
  await go("/family");
  await go("/recipes");
  await go("/recipes/new");
  const recipe = await admin
    .from("recipes")
    .select("id")
    .is("owner_household_id", null)
    .order("title")
    .limit(1)
    .single();
  await go(`/recipes/${recipe.data?.id ?? ""}`);
  const copy = await admin.rpc("copy_recipe", {
    source_recipe: recipe.data?.id ?? "",
    target_household: family.householdId,
  });
  await go(`/recipes/${copy.data ?? ""}/edit`);
  await pinToday(page, MONDAY, baseURL);
  await go("/week");
  await go("/tonight");
  expect(family.householdId).not.toBe("");
  return visited;
}

const EVERY_ROUTE = [
  "/login",
  "/setup",
  "/plan/next",
  "/shopping",
  "/plan/next/check-in",
  "/prep",
  "/family",
  "/recipes",
  "/recipes/new",
  "/recipes/:id",
  "/recipes/:id/edit",
  "/week",
  "/tonight",
];

test.describe("at 390 px wide", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test(
    "S6.2 every route is usable with no sideways scrolling",
    { tag: "@smoke" },
    async ({ page, baseURL }) => {
      test.setTimeout(120_000);
      const visited = await visitEveryRoute(page, baseURL, async (route) => {
        const overflow = await page.evaluate(() => ({
          page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          clipped: [
            ...document.querySelectorAll(
              "main button, main a, main input, main select, main textarea, main h1",
            ),
          ]
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return box.width > 0 && (box.right > window.innerWidth + 1 || box.left < -1);
            })
            .map((element) => element.textContent?.trim().slice(0, 40) ?? element.tagName),
        }));
        expect(overflow.page, `${route} scrolls sideways`).toBeLessThanOrEqual(0);
        expect(overflow.clipped, `${route} has controls off screen`).toEqual([]);
      });
      expect(visited).toEqual(EVERY_ROUTE);
    },
  );
});

test(
  "S6.3 an accessibility scan of every route finds no critical issues",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    const serious: string[] = [];
    const visited = await visitEveryRoute(page, baseURL, async (route) => {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const critical = results.violations.filter((violation) => violation.impact === "critical");
      expect(
        critical.map((violation) => `${violation.id}: ${violation.nodes[0]?.html ?? ""}`),
        `${route} has critical accessibility issues`,
      ).toEqual([]);
      serious.push(
        ...results.violations
          .filter((violation) => violation.impact === "serious")
          .map((violation) => `${route} ${violation.id}: ${violation.nodes[0]?.html.slice(0, 120) ?? ""}`),
      );
    });
    expect(visited).toEqual(EVERY_ROUTE);
    expect(serious, "serious accessibility issues").toEqual([]);
  },
);
