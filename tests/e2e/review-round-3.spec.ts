import { expect, test, type Page } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK, pinToday } from "./support/clock";
import { addRule } from "./support/family";
import type { SeededFamily } from "./support/family";
import { buildPlanInBrowser } from "./support/plan";

const [MON, TUE, WED, THU] = NEXT_WEEK;

async function meal(householdId: string, date: string) {
  const { data, error } = await admin
    .from("planned_meals")
    .select(
      "id, recipe_id, kind, locked, recipes(title, recipe_ingredients(role, ingredients(id, name, allergen_tags, diet_tags)))",
    )
    .eq("household_id", householdId)
    .eq("date", date)
    .single();
  if (error !== null) {
    throw error;
  }
  return data;
}

async function untaggedIngredientOf(householdId: string, date: string, avoid: string[]): Promise<string> {
  const avoidIds = new Set(
    (await Promise.all(avoid.map((other) => meal(householdId, other)))).flatMap((row) =>
      (row.recipes?.recipe_ingredients ?? []).map((link) => link.ingredients.id),
    ),
  );
  const found = ((await meal(householdId, date)).recipes?.recipe_ingredients ?? []).find(
    (link) =>
      link.role === "primary" &&
      link.ingredients.allergen_tags.length === 0 &&
      link.ingredients.diet_tags.length === 0 &&
      !avoidIds.has(link.ingredients.id),
  );
  if (found === undefined) {
    throw new Error(`no ingredient unique to ${date}`);
  }
  return found.ingredients.name;
}

async function lockNextWeek(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
}

async function planStatus(family: SeededFamily): Promise<string | undefined> {
  return (await admin.from("weekly_plans").select("status").eq("household_id", family.householdId).single())
    .data?.status;
}

test("R3-B1a a pinned dinner broken by a mid-week rule can be swapped on the week screen", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock Wednesday" }).click();
  await expect(page.getByRole("button", { name: "Unlock Wednesday" })).toBeVisible();
  await lockNextWeek(page);
  const food = await untaggedIngredientOf(family.householdId, WED, [
    MON,
    TUE,
    NEXT_WEEK[4],
    NEXT_WEEK[5],
    NEXT_WEEK[6],
  ]);
  const before = await meal(family.householdId, WED);

  await pinToday(page, TUE, baseURL);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food });
  await page.goto("/week");
  const wednesday = page.locator(`[data-testid="week-night"][data-date="${WED}"]`);
  await expect(wednesday.getByTestId("night-conflict")).toBeVisible();
  await wednesday.getByRole("button", { name: "Swap Wed's dinner" }).click();
  await expect(wednesday.getByTestId("night-conflict")).toHaveCount(0);
  expect((await meal(family.householdId, WED)).recipe_id).not.toBe(before.recipe_id);

  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect.poll(() => planStatus(family)).toBe("locked");
});

test("R3-B1b leftovers from a dinner already eaten can be left open, and the lock refuses until then", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await lockNextWeek(page);
  const food = await untaggedIngredientOf(family.householdId, WED, [
    NEXT_WEEK[4],
    NEXT_WEEK[5],
    NEXT_WEEK[6],
  ]);
  const wednesdayBefore = await meal(family.householdId, WED);

  await pinToday(page, THU, baseURL);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food });
  await page.goto("/week");
  const thursday = page.locator(`[data-testid="week-night"][data-date="${THU}"]`);
  await expect(thursday.getByTestId("night-conflict")).toBeVisible();

  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no longer fits Thursday" })).toBeVisible();
  expect(await planStatus(family)).toBe("draft");

  await thursday.getByRole("button", { name: "Leave Thu open" }).click();
  await expect(thursday.getByTestId("night-conflict")).toHaveCount(0);
  await expect(thursday).toContainText("Nothing planned");
  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect.poll(() => planStatus(family)).toBe("locked");

  const wednesdayAfter = await meal(family.householdId, WED);
  expect(wednesdayAfter.recipe_id).toBe(wednesdayBefore.recipe_id);
  expect(wednesdayAfter.kind).toBe("cook");
});

test("R3-S3 a rule that only hits a dinner already eaten does not block locking the week again", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await lockNextWeek(page);
  const food = await untaggedIngredientOf(family.householdId, MON, [
    TUE,
    WED,
    NEXT_WEEK[4],
    NEXT_WEEK[5],
    NEXT_WEEK[6],
  ]);
  const mondayBefore = await meal(family.householdId, MON);

  await pinToday(page, TUE, baseURL);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food });
  expect(await planStatus(family)).toBe("draft");
  await page.goto("/week");
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);
  await page.getByRole("button", { name: "Lock this week again" }).click();
  await expect.poll(() => planStatus(family)).toBe("locked");
  const mondayAfter = await meal(family.householdId, MON);
  expect({ id: mondayAfter.id, recipe: mondayAfter.recipe_id, kind: mondayAfter.kind }).toEqual({
    id: mondayBefore.id,
    recipe: mondayBefore.recipe_id,
    kind: mondayBefore.kind,
  });
});

test("R3-S1 unticking rotation on a copy also takes its original out of rotation", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const original = (await meal(family.householdId, MON)).recipe_id ?? "";
  const seeded = await admin
    .from("household_recipes")
    .insert({ household_id: family.householdId, recipe_id: original, in_rotation: true });
  expect(seeded.error).toBeNull();
  const copy = await admin.rpc("copy_recipe", {
    source_recipe: original,
    target_household: family.householdId,
  });
  const swapped = await admin
    .from("planned_meals")
    .update({ recipe_id: copy.data ?? "" })
    .eq("household_id", family.householdId)
    .eq("date", MON);
  expect(swapped.error).toBeNull();
  await page.reload();
  await lockNextWeek(page);

  await pinToday(page, MON, baseURL);
  await page.goto("/tonight");
  const rotation = page.getByLabel("Add to our regular rotation");
  await expect(rotation).toBeChecked();
  await rotation.uncheck();
  await page.getByRole("group", { name: "Rating from Alex" }).getByLabel("It was OK").check();
  await page.getByRole("button", { name: "Save rating" }).click();
  await expect(page.getByRole("status")).toContainText("Rating saved");

  const states = await admin
    .from("household_recipes")
    .select("in_rotation")
    .eq("household_id", family.householdId);
  expect(states.data?.map((state) => state.in_rotation)).toEqual([false, false]);
});

test("R3-N1 an allergy rule on lard says it blocks lard only and how to block all pork", async ({ page }) => {
  const { seedTestFamily } = await import("./support/family");
  const { signIn } = await import("./support/auth");
  const family = await seedTestFamily();
  await signIn(page, family.email);
  await page.goto("/family");
  const form = page.getByRole("form", { name: "Add a food rule" });
  await form.getByLabel("Who").selectOption({ label: "Sam" });
  await form.getByLabel("Rule type").selectOption({ label: "Allergy" });
  await form.getByLabel("Food or ingredient").fill("lard");
  await form.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByRole("status")).toContainText("This blocks lard only. Add pork to block all pork.");
  await expect(page.getByTestId("rule-chip").filter({ hasText: "Sam · lard allergy" })).toBeVisible();
});
