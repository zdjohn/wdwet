import { expect, test } from "@playwright/test";
import { freshEmail, signIn } from "./support/auth";

test("S1.4 a new user who signs in with a magic link lands on setup", { tag: "@smoke" }, async ({ page }) => {
  await signIn(page, freshEmail("new-user"));
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { level: 1, name: "Who's eating dinner?" })).toBeVisible();
});

test("a signed-out visitor is sent to sign in", async ({ page }) => {
  await page.goto("/week");
  await expect(page).toHaveURL(/\/login$/);
});
