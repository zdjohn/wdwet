import { expect, type Page } from "@playwright/test";
import { admin } from "./admin";
import { signIn } from "./auth";
import { NEXT_WEEK, pinToday, TODAY } from "./clock";
import { seedTestFamily, type SeededFamily } from "./family";

export type PlannedMeal = {
  date: string;
  kind: "cook" | "leftovers" | "unfilled";
  recipe_id: string | null;
  servings: number;
  locked: boolean;
  message: string | null;
  recipes: {
    title: string;
    cuisine: string;
    prep_min: number;
    cook_min: number;
    recipe_ingredients: { ingredients: { id: string; allergen_tags: string[]; diet_tags: string[] } }[];
  } | null;
};

export async function startFamilyAtCheckIn(page: Page, baseURL: string | undefined): Promise<SeededFamily> {
  const family = await seedTestFamily();
  await pinToday(page, TODAY, baseURL);
  await signIn(page, family.email);
  await page.goto("/plan/next/check-in");
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
  return family;
}

export async function buildPlanInBrowser(page: Page, baseURL: string | undefined): Promise<SeededFamily> {
  const family = await startFamilyAtCheckIn(page, baseURL);
  await page.getByLabel("Sam home on Tuesday").uncheck();
  await page.getByRole("button", { name: "Build next week's plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next$/);
  await expect(page.getByTestId("plan-night")).toHaveCount(7);
  return family;
}

export async function plannedMeals(householdId: string): Promise<PlannedMeal[]> {
  const { data, error } = await admin
    .from("planned_meals")
    .select(
      "date, kind, recipe_id, servings, locked, message, recipes(title, cuisine, prep_min, cook_min, recipe_ingredients(ingredients(id, allergen_tags, diet_tags)))",
    )
    .eq("household_id", householdId)
    .gte("date", NEXT_WEEK[0])
    .lte("date", NEXT_WEEK[6])
    .order("date");
  if (error !== null) {
    throw error;
  }
  return data;
}

export async function nightTitle(page: Page, date: string): Promise<string> {
  return (
    (await page
      .locator(`[data-testid="plan-night"][data-date="${date}"]`)
      .getByTestId("night-title")
      .textContent()) ?? ""
  );
}

export async function recipeIdsOnPage(page: Page): Promise<(string | null)[]> {
  return page
    .getByTestId("plan-night")
    .evaluateAll((nights) => nights.map((night) => night.getAttribute("data-recipe")));
}

export async function mealsWithIngredients(householdId: string) {
  const { data, error } = await admin
    .from("planned_meals")
    .select(
      "id, date, recipe_id, kind, locked, recipes(recipe_ingredients(role, ingredients(id, name, allergen_tags, diet_tags)))",
    )
    .eq("household_id", householdId)
    .order("date");
  if (error !== null) {
    throw error;
  }
  return data;
}

export function uniqueUntagged(
  all: Awaited<ReturnType<typeof mealsWithIngredients>>,
  date: string,
  avoid: string[],
): string {
  const taken = new Set(
    all
      .filter((meal) => avoid.includes(meal.date))
      .flatMap((meal) => (meal.recipes?.recipe_ingredients ?? []).map((link) => link.ingredients.id)),
  );
  const found = (all.find((meal) => meal.date === date)?.recipes?.recipe_ingredients ?? []).find(
    (link) =>
      link.role === "primary" &&
      link.ingredients.allergen_tags.length === 0 &&
      link.ingredients.diet_tags.length === 0 &&
      !taken.has(link.ingredients.id),
  );
  if (found === undefined) {
    throw new Error(`no ingredient unique to ${date}`);
  }
  return found.ingredients.name;
}
