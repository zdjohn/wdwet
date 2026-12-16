import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { signIn } from "./support/auth";
import { NEXT_WEEK, pinToday, TODAY } from "./support/clock";
import { addPerson, addRule, seedTestFamily } from "./support/family";
import {
  buildPlanInBrowser,
  mealsWithIngredients,
  nightTitle,
  plannedMeals,
  startFamilyAtCheckIn,
  uniqueUntagged,
} from "./support/plan";

const [MON, TUE, WED, , FRI, SAT, SUN] = NEXT_WEEK;

test("IR1-B1 a member added while the check-in is open stays home", async ({ page, baseURL }) => {
  const family = await startFamilyAtCheckIn(page, baseURL);

  const other = await page.context().newPage();
  await other.goto("/family");
  await addPerson(other, { name: "Nan", age: null, cooks: false, kids: false });
  await addRule(other, { who: "Nan", kind: "Allergy", food: "soy" });
  await other.close();

  await page.getByLabel("Sam home on Tuesday").uncheck();
  await page.getByRole("button", { name: "Build next week's plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next$/);
  await expect(page.getByTestId("plan-night")).toHaveCount(7);

  const away = await admin
    .from("calendar_events")
    .select("date, members!inner(name)")
    .eq("household_id", family.householdId)
    .eq("kind", "away")
    .gte("date", NEXT_WEEK[0])
    .lte("date", NEXT_WEEK[6]);
  expect(away.data?.map((event) => `${event.members.name} ${event.date}`)).toEqual([`Sam ${TUE}`]);

  const soy = (await plannedMeals(family.householdId)).filter((meal) =>
    meal.recipes?.recipe_ingredients.some((link) => link.ingredients.allergen_tags.includes("soy")),
  );
  expect(soy.map((meal) => `${meal.date} ${meal.recipes?.title}`)).toEqual([]);
});

test("IR1-B2 a recipe whose method fries in butter counts as dairy", async () => {
  const recipe = await admin
    .from("recipes")
    .select("recipe_ingredients(role, ingredients(id, allergen_tags))")
    .eq("title", "Korean Tuna Mayo Rice Bowl")
    .is("owner_household_id", null)
    .single();
  const dairy = (recipe.data?.recipe_ingredients ?? []).filter((link) =>
    link.ingredients.allergen_tags.includes("dairy"),
  );
  expect(dairy.map((link) => `${link.ingredients.id} ${link.role}`)).toEqual(["butter alternative"]);
});

test("IR1-S1 a second hard rule of another kind widens what the first one blocks", async ({
  page,
  baseURL,
}) => {
  const family = await seedTestFamily();
  await pinToday(page, TODAY, baseURL);
  await signIn(page, family.email);
  await page.goto("/family");
  const form = page.getByRole("form", { name: "Add a food rule" });
  const add = async (who: string, kind: string, food: string) => {
    await form.getByLabel("Who").selectOption({ label: who });
    await form.getByLabel("Rule type").selectOption({ label: kind });
    await form.getByLabel("Food or ingredient").fill(food);
    await form.getByRole("button", { name: "Add rule" }).click();
  };
  const tagsFor = async (memberId: string) => {
    const rules = await admin
      .from("dietary_rules")
      .select("tag, is_hard")
      .eq("household_id", family.householdId)
      .eq("member_id", memberId)
      .not("tag", "is", null);
    return (rules.data ?? []).filter((rule) => rule.is_hard).map((rule) => rule.tag);
  };

  await addRule(page, { who: "Mia", kind: "Religious or cultural", food: "oyster sauce" });
  await add("Mia", "Allergy", "oyster sauce");
  await expect(form).toContainText("This now also blocks anything with");
  await expect
    .poll(async () => (await tagsFor(family.memberIds.Mia)).sort())
    .toEqual(["gluten", "shellfish", "soy"]);

  await addRule(page, { who: "Sam", kind: "Medical diet", food: "lard" });
  await add("Sam", "Religious or cultural", "lard");
  await expect(form).toContainText("This now also blocks anything with pork");
  await expect.poll(() => tagsFor(family.memberIds.Sam)).toEqual(["pork"]);

  await add("Sam", "Religious or cultural", "lard");
  await expect(form).toContainText("this rule would block nothing more");
  await expect(form).not.toContainText("already on the list");
});

test("IR1-S2 tonight's screen flags a dinner that breaks a rule added mid-week", async ({
  page,
  baseURL,
}) => {
  const family = await buildPlanInBrowser(page, baseURL);
  await page.getByRole("button", { name: "Lock plan and make shopping list" }).click();
  await expect(page).toHaveURL(/\/shopping$/);
  const food = uniqueUntagged(await mealsWithIngredients(family.householdId), WED, [MON, TUE, FRI, SAT, SUN]);

  await pinToday(page, WED, baseURL);
  await page.goto("/tonight");
  await expect(page.getByTestId("tonight-conflict")).toHaveCount(0);
  await page.goto("/family");
  await addRule(page, { who: "Leo", kind: "Allergy", food });
  await page.goto("/tonight");
  await expect(page.getByTestId("tonight-conflict")).toContainText(`Leo can't have ${food.toLowerCase()}`);
});

test("IR1-S4 a family can remove an alternative ingredient from its copy", async ({ page, baseURL }) => {
  const family = await seedTestFamily();
  await pinToday(page, TODAY, baseURL);
  await signIn(page, family.email);
  const source = await admin
    .from("recipes")
    .select("id")
    .eq("title", "Quick Dan Dan Noodles")
    .is("owner_household_id", null)
    .single();
  await page.goto(`/recipes/${source.data?.id}`);
  await page.getByRole("button", { name: "Copy and edit" }).click();
  await page.waitForURL(/\/recipes\/[0-9a-f-]+\/edit$/);
  const copyId = page.url().split("/").at(-2) ?? "";
  const alternatives = async () => {
    const links = await admin
      .from("recipe_ingredients")
      .select("ingredient_id")
      .eq("recipe_id", copyId)
      .eq("role", "alternative");
    return (links.data ?? []).map((link) => link.ingredient_id);
  };
  expect(await alternatives()).toContain("peanut-butter");

  const row = page.getByTestId("alternative-row").filter({ hasText: /peanut butter/i });
  await row.getByRole("checkbox").uncheck();
  await page.getByRole("button", { name: /save/i }).click();
  await page.waitForURL(/\/recipes\/[0-9a-f-]+$/);
  expect(await alternatives()).not.toContain("peanut-butter");
});

test("IR1-S5 the check-in page opens a built plan without rebuilding it", async ({ page, baseURL }) => {
  await buildPlanInBrowser(page, baseURL);
  const before = await nightTitle(page, WED);
  await page
    .locator(`[data-testid="plan-night"][data-date="${WED}"]`)
    .getByRole("button", { name: /swap/i })
    .click();
  await expect.poll(() => nightTitle(page, WED)).not.toBe(before);
  const swapped = await nightTitle(page, WED);

  await page.getByRole("link", { name: "Plan next week" }).first().click();
  await expect(page).toHaveURL(/check-in$/);
  await page.getByTestId("existing-plan").getByRole("link", { name: "Open the plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next$/);
  expect(await nightTitle(page, WED)).toBe(swapped);
});

test("IR2-B1 a food with no tag that only the method names is on the recipe", async () => {
  const named = async (title: string) => {
    const recipe = await admin
      .from("recipes")
      .select("recipe_ingredients(role, ingredient_id)")
      .eq("title", title)
      .is("owner_household_id", null)
      .single();
    return (recipe.data?.recipe_ingredients ?? []).map((link) => `${link.ingredient_id} ${link.role}`);
  };
  expect(await named("Mee Goreng Mamak")).toContain("garlic alternative");
  expect(await named("Sambal Prawns")).toContain("kangkong alternative");
});

test("IR3-S2 the request box says where a food to keep out goes", async ({ page, baseURL }) => {
  await startFamilyAtCheckIn(page, baseURL);
  const hint = page.getByTestId("requests-hint");
  await expect(hint).toContainText("Requests only add dinners");
  await hint.getByRole("link", { name: "Family page" }).click();
  await expect(page).toHaveURL(/\/family$/);
});
