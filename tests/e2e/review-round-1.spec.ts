import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { signIn } from "./support/auth";
import { NEXT_WEEK, pinToday, TODAY } from "./support/clock";
import { addRule, seedTestFamily } from "./support/family";
import { buildPlanInBrowser, plannedMeals, startFamilyAtCheckIn } from "./support/plan";

const [MON, , , THU] = NEXT_WEEK;

test("B1 a plan whose leftovers night is open can still be locked", async ({ page, baseURL }) => {
  const family = await startFamilyAtCheckIn(page, baseURL);
  for (const member of ["Alex", "Sam", "Mia", "Leo"]) {
    await page.getByLabel(`${member} home on Thursday`).uncheck();
  }
  await page.getByRole("button", { name: "Build next week's plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next$/);
  await expect(page.locator(`[data-testid="plan-night"][data-date="${THU}"]`)).toHaveAttribute(
    "data-kind",
    "unfilled",
  );
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);

  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  const plan = await admin
    .from("weekly_plans")
    .select("status")
    .eq("household_id", family.householdId)
    .single();
  expect(plan.data?.status).toBe("locked");
});

test("B3 an allergy replaces a won't-eat rule for the same food", async ({ page }) => {
  const family = await seedTestFamily();
  await signIn(page, family.email);
  await page.goto("/family");

  await addRule(page, { who: "Mia", kind: "Won't eat", food: "sesame" });
  await expect(page.getByTestId("rule-chip").filter({ hasText: "Mia · won't eat sesame" })).toBeVisible();
  await addRule(page, { who: "Mia", kind: "Allergy", food: "sesame" });
  await expect(page.getByTestId("rule-chip").filter({ hasText: "Mia · sesame allergy" })).toBeVisible();
  await expect(page.getByTestId("rule-chip").filter({ hasText: "won't eat sesame" })).toHaveCount(0);

  const rules = await admin
    .from("dietary_rules")
    .select("kind, is_hard")
    .eq("household_id", family.householdId)
    .eq("tag", "sesame");
  expect(rules.data).toEqual([{ kind: "allergy", is_hard: true }]);

  const form = page.getByRole("form", { name: "Add a food rule" });
  await form.getByLabel("Who").selectOption({ label: "Mia" });
  await form.getByLabel("Rule type").selectOption({ label: "Won't eat" });
  await form.getByLabel("Food or ingredient").fill("sesame");
  await form.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByText("That rule is already on the list.")).toBeVisible();
  const after = await admin
    .from("dietary_rules")
    .select("is_hard")
    .eq("household_id", family.householdId)
    .eq("tag", "sesame");
  expect(after.data).toEqual([{ is_hard: true }]);
});

test("B4 an allergy typed as nuts or as a food name covers the allergen, and the rule says so", async ({
  page,
  baseURL,
}) => {
  const family = await seedTestFamily();
  await pinToday(page, TODAY, baseURL);
  await signIn(page, family.email);
  await page.goto("/family");

  await addRule(page, { who: "Mia", kind: "Allergy", food: "tree nut" });
  const form = page.getByRole("form", { name: "Add a food rule" });
  await form.getByLabel("Who").selectOption({ label: "Sam" });
  await form.getByLabel("Rule type").selectOption({ label: "Allergy" });
  await form.getByLabel("Food or ingredient").fill("nuts");
  await form.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByTestId("rule-chip").filter({ hasText: "Sam · peanut allergy" })).toBeVisible();
  await expect(page.getByTestId("rule-chip").filter({ hasText: "Sam · tree nut allergy" })).toBeVisible();

  await addRule(page, { who: "Everyone", kind: "Allergy", food: "oyster sauce" });
  const oyster = page.getByTestId("rule-chip").filter({ hasText: "Everyone · oyster sauce allergy" });
  await expect(oyster).toContainText("also blocks");
  await expect(oyster).toContainText("shellfish");

  await page.goto("/plan/next/check-in");
  await page.getByRole("button", { name: "Build next week's plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next$/);
  const tags = (await plannedMeals(family.householdId)).flatMap((meal) =>
    (meal.recipes?.recipe_ingredients ?? []).flatMap((link) => link.ingredients.allergen_tags),
  );
  expect(tags.length).toBeGreaterThan(0);
  expect(tags).not.toContain("shellfish");
  expect(tags).not.toContain("tree_nut");
});

test("S1 a meal that breaks a hard rule cannot be locked", async ({ page, baseURL }) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const meals = await plannedMeals(family.householdId);
  const ingredientId = meals[0]?.recipes?.recipe_ingredients[0]?.ingredients.id ?? "";
  const added = await admin.from("dietary_rules").insert({
    household_id: family.householdId,
    member_id: null,
    kind: "allergy",
    ingredient_id: ingredientId,
    label: "a new allergen",
    is_hard: true,
  });
  expect(added.error).toBeNull();

  await page.getByRole("button", { name: "Lock Monday" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Swap it instead of locking it" })).toBeVisible();
  const monday = await admin
    .from("planned_meals")
    .select("locked")
    .eq("household_id", family.householdId)
    .eq("date", MON)
    .single();
  expect(monday.data?.locked).toBe(false);
});

test("S2 editing a recipe in a locked plan reopens the plan and flags the shopping list", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const copy = await admin.rpc("copy_recipe", {
    source_recipe: (await plannedMeals(family.householdId))[0]?.recipe_id ?? "",
    target_household: family.householdId,
  });
  expect(copy.error).toBeNull();
  const copyId = copy.data ?? "";
  const swapped = await admin
    .from("planned_meals")
    .update({ recipe_id: copyId })
    .eq("household_id", family.householdId)
    .eq("date", MON);
  expect(swapped.error).toBeNull();

  await page.reload();
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(page.getByRole("status").filter({ hasText: "The plan changed" })).toHaveCount(0);

  await page.goto(`/recipes/${copyId}/edit`);
  await page.getByLabel("Recipe name").fill("Our changed Monday dinner");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Our changed Monday dinner" })).toBeVisible();

  const plan = await admin
    .from("weekly_plans")
    .select("status")
    .eq("household_id", family.householdId)
    .single();
  expect(plan.data?.status).toBe("draft");
  await page.goto("/shopping");
  await expect(page.getByRole("status")).toContainText("The plan changed after this list was made");
});

test("S4 copying a planned shared recipe leaves the plan without a false warning and lockable", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  const mondayRecipe = (await plannedMeals(family.householdId))[0]?.recipe_id ?? "";
  await page.goto(`/recipes/${mondayRecipe}`);
  await page.getByRole("button", { name: "Copy and edit" }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]+\/edit$/);

  await page.goto("/plan/next");
  await expect(page.getByTestId("plan-night")).toHaveCount(7);
  await expect(page.getByTestId("night-conflict")).toHaveCount(0);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
});
