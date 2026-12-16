import { expect, test, type Page } from "@playwright/test";
import { admin } from "./support/admin";
import { NEXT_WEEK } from "./support/clock";
import { buildPlanInBrowser, startFamilyAtCheckIn } from "./support/plan";

const AISLE_ORDER = [
  "Fruit and veg",
  "Meat and seafood",
  "Dairy and eggs",
  "Bakery",
  "Fridge",
  "Frozen",
  "Pantry",
];
const STORE_ORDER = ["supermarket", "asian_grocer", "market"];

async function lockPlan(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Lock plan and make shopping list|Update shopping list/ }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(page.getByRole("heading", { level: 1, name: "Shopping list" })).toBeVisible();
}

async function shoppingRows(householdId: string) {
  const { data, error } = await admin
    .from("shopping_items")
    .select(
      "ingredient_id, needed_qty, qty, packs, state, store, aisle, bought, ingredients(name, pack_size)",
    )
    .eq("household_id", householdId);
  if (error !== null) {
    throw error;
  }
  return data;
}

async function expectedNeeds(householdId: string): Promise<Map<string, number>> {
  const { data, error } = await admin
    .from("planned_meals")
    .select(
      "id, kind, servings, leftover_of, recipes(servings, recipe_ingredients(ingredient_id, role, qty))",
    )
    .eq("household_id", householdId)
    .gte("date", NEXT_WEEK[0])
    .lte("date", NEXT_WEEK[6]);
  if (error !== null) {
    throw error;
  }
  const needs = new Map<string, number>();
  for (const meal of data) {
    if (meal.kind !== "cook" || meal.recipes === null) {
      continue;
    }
    const leftovers = data
      .filter((other) => other.leftover_of === meal.id)
      .reduce((sum, other) => sum + other.servings, 0);
    const factor = (meal.servings + leftovers) / meal.recipes.servings;
    for (const link of meal.recipes.recipe_ingredients) {
      if (link.role === "primary" && link.qty !== null) {
        needs.set(link.ingredient_id, (needs.get(link.ingredient_id) ?? 0) + link.qty * factor);
      }
    }
  }
  return needs;
}

test(
  "S4.1 locking the plan lists each quantity scaled to servings and rounded up to a buyable unit",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    await lockPlan(page);

    const rows = await shoppingRows(family.householdId);
    const needs = await expectedNeeds(family.householdId);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.map((row) => row.ingredient_id).sort()).toEqual([...needs.keys()].sort());
    for (const row of rows) {
      const need = needs.get(row.ingredient_id) ?? 0;
      const packSize = row.ingredients.pack_size;
      expect(row.needed_qty).toBeCloseTo(need, 1);
      expect(row.qty).toBeGreaterThanOrEqual(need - 0.01);
      expect(row.qty - need).toBeLessThan(packSize + 0.01);
      expect(row.qty / packSize).toBeCloseTo(Math.round(row.qty / packSize), 5);
      expect(row.packs).toBe(Math.round(row.qty / packSize));
    }
    const status = await admin
      .from("weekly_plans")
      .select("status")
      .eq("household_id", family.householdId)
      .single();
    expect(status.data?.status).toBe("locked");
  },
);

test(
  "S4.2 rice in the pantry is left off the list, and add it back restores it",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await startFamilyAtCheckIn(page, baseURL);
    const pantryForm = page.getByRole("form", { name: "Add to pantry" });
    await pantryForm.getByLabel("In your pantry").selectOption("jasmine-rice");
    await pantryForm.getByLabel("Amount").fill("5000");
    await pantryForm.getByLabel("Use up first").check();
    await pantryForm.getByRole("button", { name: "+ Add" }).click();
    await expect(page.getByTestId("pantry-item")).toContainText("Jasmine rice · 5000 g");

    await page.getByLabel("Sam home on Tuesday").uncheck();
    await page.getByRole("textbox", { name: "Requests" }).fill("rice");
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await expect(
      page.getByTestId("night-reason").filter({ hasText: "Uses up the jasmine rice" }).first(),
    ).toBeVisible();
    await lockPlan(page);

    const skipped = page.locator('[data-testid="skipped-item"][data-name="Jasmine rice"]');
    await expect(skipped).toBeVisible();
    await expect(page.locator('[data-testid="shopping-item"][data-name="Jasmine rice"]')).toHaveCount(0);

    await skipped.getByRole("button", { name: "Add it back: Jasmine rice" }).click();
    await expect(page.locator('[data-testid="shopping-item"][data-name="Jasmine rice"]')).toBeVisible();
    await expect(skipped).toHaveCount(0);

    await page.reload();
    await expect(page.locator('[data-testid="shopping-item"][data-name="Jasmine rice"]')).toBeVisible();
    const rows = await shoppingRows(family.householdId);
    expect(rows.find((row) => row.ingredient_id === "jasmine-rice")).toMatchObject({
      state: "needed",
      packs: 1,
    });
  },
);

test(
  "S4.3 a ticked item stays ticked after a reload, and items are grouped by store then aisle",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    await lockPlan(page);

    const first = page.getByTestId("shopping-item").first();
    const name = (await first.getAttribute("data-name")) ?? "";
    await first.getByRole("checkbox").check();
    await expect
      .poll(async () =>
        (await shoppingRows(family.householdId))
          .filter((row) => row.bought)
          .map((row) => row.ingredients.name),
      )
      .toEqual([name]);
    await page.reload();
    await expect(
      page.locator(`[data-testid="shopping-item"][data-name="${name}"]`).getByRole("checkbox"),
    ).toBeChecked();

    const stores = await page.getByTestId("store-section").evaluateAll((sections) =>
      sections.map((section) => ({
        store: section.getAttribute("data-store") ?? "",
        aisles: [...section.querySelectorAll('[data-testid="aisle-group"]')].map((group) => ({
          aisle: group.getAttribute("data-aisle") ?? "",
          items: [...group.querySelectorAll('[data-testid="shopping-item"]')].map(
            (item) => item.getAttribute("data-name") ?? "",
          ),
        })),
      })),
    );
    expect(stores.length).toBeGreaterThanOrEqual(1);
    const storeRanks = stores.map((section) => STORE_ORDER.indexOf(section.store));
    expect(storeRanks).not.toContain(-1);
    expect(storeRanks).toEqual([...storeRanks].sort((left, right) => left - right));
    expect(new Set(storeRanks).size).toBe(storeRanks.length);

    const rows = await shoppingRows(family.householdId);
    const placeOf = new Map(rows.map((row) => [row.ingredients.name, `${row.store}|${row.aisle}`]));
    for (const section of stores) {
      const aisleRanks = section.aisles.map((group) => AISLE_ORDER.indexOf(group.aisle));
      expect(aisleRanks).not.toContain(-1);
      expect(aisleRanks).toEqual([...aisleRanks].sort((left, right) => left - right));
      expect(new Set(aisleRanks).size).toBe(aisleRanks.length);
      for (const group of section.aisles) {
        expect(group.items.length).toBeGreaterThan(0);
        for (const item of group.items) {
          expect(placeOf.get(item)).toBe(`${section.store}|${group.aisle}`);
        }
      }
    }
  },
);

test(
  "S4.4 every meal that needs prep has its tasks on the prep page, due on the weekend or the night before",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await startFamilyAtCheckIn(page, baseURL);
    await page.getByLabel("Sam home on Tuesday").uncheck();
    await page.getByRole("textbox", { name: "Requests" }).fill("butter chicken, tagine, dal");
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await lockPlan(page);
    await page.goto("/prep");
    await expect(page.getByRole("heading", { level: 1, name: "Prep" })).toBeVisible();

    const meals = await admin
      .from("planned_meals")
      .select("id, date, kind, recipes(title, prep_steps)")
      .eq("household_id", family.householdId)
      .eq("kind", "cook");
    const needingPrep = (meals.data ?? []).filter(
      (meal) => Array.isArray(meal.recipes?.prep_steps) && meal.recipes.prep_steps.length > 0,
    );
    expect(needingPrep.length).toBeGreaterThanOrEqual(1);

    const tasks = await admin
      .from("prep_tasks")
      .select("planned_meal_id, due_at, timing, description")
      .eq("household_id", family.householdId);
    for (const meal of needingPrep) {
      const steps = Array.isArray(meal.recipes?.prep_steps) ? meal.recipes.prep_steps.length : 0;
      const mine = (tasks.data ?? []).filter((task) => task.planned_meal_id === meal.id);
      expect(mine).toHaveLength(steps);
      for (const task of mine) {
        const nightBefore = new Date(Date.parse(`${meal.date}T00:00:00Z`) - 86_400_000)
          .toISOString()
          .slice(0, 10);
        const weekend = ["2026-12-19", "2026-12-20"];
        expect([nightBefore, ...weekend]).toContain(task.due_at);
        await expect(page.getByTestId("prep-task").filter({ hasText: task.description })).toBeVisible();
      }
    }
    expect((tasks.data ?? []).length).toBe(
      needingPrep.reduce(
        (sum, meal) => sum + (Array.isArray(meal.recipes?.prep_steps) ? meal.recipes.prep_steps.length : 0),
        0,
      ),
    );

    const firstTask = page.getByTestId("prep-task").first();
    await firstTask.getByRole("checkbox").check();
    await expect
      .poll(
        async () =>
          (
            await admin
              .from("prep_tasks")
              .select("id")
              .eq("household_id", family.householdId)
              .eq("done", true)
          ).data?.length,
      )
      .toBe(1);
    await page.reload();
    await expect(page.getByTestId("prep-task").first().getByRole("checkbox")).toBeChecked();
  },
);

test(
  "S4.5 swapping a meal after locking and locking again rebuilds the list with no duplicates",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    await lockPlan(page);
    const before = await shoppingRows(family.householdId);

    await page.goto("/plan/next");
    const wednesday = page.locator(`[data-testid="plan-night"][data-date="${NEXT_WEEK[2]}"]`);
    const recipeBefore = await wednesday.getAttribute("data-recipe");
    await page.getByRole("button", { name: "Swap Wednesday" }).click();
    await expect(wednesday).not.toHaveAttribute("data-recipe", recipeBefore ?? "");
    await expect(page.getByText("· draft")).toBeVisible();

    await page.goto("/shopping");
    await expect(page.getByRole("status")).toContainText("The plan changed after this list was made");
    await page.goto("/plan/next");
    await lockPlan(page);

    const names = await page
      .getByTestId("shopping-item")
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-name")));
    expect(names.length).toBeGreaterThan(5);
    expect(new Set(names).size).toBe(names.length);

    const after = await shoppingRows(family.householdId);
    const needs = await expectedNeeds(family.householdId);
    expect(after.map((row) => row.ingredient_id).sort()).toEqual([...needs.keys()].sort());
    expect(new Set(after.map((row) => row.ingredient_id)).size).toBe(after.length);
    expect(after.map((row) => row.ingredient_id).sort()).not.toEqual(
      before.map((row) => row.ingredient_id).sort(),
    );
  },
);

test(
  "S4.1 the shopping page shows worked quantities for a known recipe",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    const family = await buildPlanInBrowser(page, baseURL);
    const recipe = await admin
      .from("recipes")
      .insert({
        owner_household_id: family.householdId,
        title: "Worked example rice and eggs",
        cuisine: "Indian",
        main_protein: "egg",
        prep_min: 5,
        cook_min: 15,
        servings: 4,
        source: "family",
      })
      .select("id")
      .single();
    const recipeId = recipe.data?.id ?? "";
    const links = await admin.from("recipe_ingredients").insert([
      {
        recipe_id: recipeId,
        ingredient_id: "basmati-rice",
        qty: 1400,
        unit: "g",
        display: "1400 g basmati rice",
      },
      { recipe_id: recipeId, ingredient_id: "eggs", qty: 10, unit: "each", display: "10 eggs" },
    ]);
    expect(links.error).toBeNull();
    const cleared = await admin
      .from("planned_meals")
      .update({
        kind: "unfilled",
        recipe_id: null,
        leftover_of: null,
        message: "Cleared for the worked example.",
      })
      .eq("household_id", family.householdId)
      .neq("date", NEXT_WEEK[0]);
    expect(cleared.error).toBeNull();
    const monday = await admin
      .from("planned_meals")
      .update({ recipe_id: recipeId })
      .eq("household_id", family.householdId)
      .eq("date", NEXT_WEEK[0])
      .select("servings");
    expect(monday.data).toEqual([{ servings: 3.25 }]);

    await page.reload();
    await lockPlan(page);
    await expect(page.locator('[data-testid="shopping-item"][data-name="Basmati rice"]')).toContainText(
      "Basmati rice · 2 × 1 kg bag",
    );
    await expect(page.locator('[data-testid="shopping-item"][data-name="Eggs"]')).toContainText(
      "Eggs · 1 × dozen",
    );
    await expect(page.getByTestId("shopping-item")).toHaveCount(2);

    const rows = await shoppingRows(family.householdId);
    expect(
      rows
        .map((row) => ({ id: row.ingredient_id, needed: row.needed_qty, qty: row.qty, packs: row.packs }))
        .sort((left, right) => left.id.localeCompare(right.id)),
    ).toEqual([
      { id: "basmati-rice", needed: 1137.5, qty: 2000, packs: 2 },
      { id: "eggs", needed: 8.13, qty: 12, packs: 1 },
    ]);
  },
);
