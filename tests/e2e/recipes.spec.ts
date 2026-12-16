import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { signIn } from "./support/auth";
import { seedTestFamily } from "./support/family";

test("a signed-in family can browse the seeded recipes", async ({ page }) => {
  const family = await seedTestFamily();
  await signIn(page, family.email);
  await page.goto("/recipes?meal=all");
  await expect(page.getByTestId("recipe-count")).toHaveText("163 recipes");
  await page.getByLabel("Search by name").fill("tacos");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(
    page.getByTestId("recipe-card").filter({ hasText: "Crispy Fish Tacos with Lime Slaw" }),
  ).toBeVisible();
});

test("a family can add its own recipe and edit a copy of a shared one", async ({ page }) => {
  const family = await seedTestFamily();
  await signIn(page, family.email);

  await page.goto("/recipes/new");
  await page.getByLabel("Recipe name").fill("Nan's lentil soup");
  await page.getByLabel("Ingredient 1").selectOption("red-lentils");
  await page.getByLabel("Amount 1").fill("300");
  await page.getByLabel("Ingredient 2").selectOption("carrot");
  await page.getByLabel("Amount 2").fill("2");
  await page.getByRole("textbox", { name: "Method" }).fill("Simmer everything until soft.");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nan's lentil soup" })).toBeVisible();
  await expect(page.getByTestId("recipe-ingredient")).toHaveCount(2);

  await page.goto("/recipes?q=Pasta+e+Fagioli");
  await page.getByRole("link", { name: "Pasta e Fagioli (Bean and Pasta Soup)" }).click();
  await page.getByRole("button", { name: "Copy and edit" }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]+\/edit$/);
  await page.getByLabel("Recipe name").fill("Our bean soup");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Our bean soup" })).toBeVisible();
  await expect(page.getByText("Our copy")).toBeVisible();

  const owned = await admin
    .from("recipes")
    .select("title, source, copied_from")
    .eq("owner_household_id", family.householdId)
    .order("title");
  expect(owned.data?.map((recipe) => [recipe.title, recipe.source, recipe.copied_from !== null])).toEqual([
    ["Nan's lentil soup", "family", false],
    ["Our bean soup", "family", true],
  ]);
  const shared = await admin
    .from("recipes")
    .select("id")
    .is("owner_household_id", null)
    .eq("title", "Pasta e Fagioli (Bean and Pasta Soup)");
  expect(shared.data).toHaveLength(1);
});
