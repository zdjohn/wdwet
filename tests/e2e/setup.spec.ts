import { expect, test } from "@playwright/test";
import { admin, householdIdFor } from "./support/admin";
import { pinToday, TODAY } from "./support/clock";
import { freshEmail, signIn } from "./support/auth";
import {
  addPerson,
  completeSetupInBrowser,
  goToStep,
  setupStepNumber,
  seedTestFamily,
  TEST_FAMILY,
} from "./support/family";

test(
  "S2.1 completing setup with the Test family saves it and a reload shows it",
  { tag: "@smoke" },
  async ({ page }) => {
    const email = await completeSetupInBrowser(page);

    await page.goto("/family");
    await page.reload();
    await expect(page.getByTestId("member-card")).toHaveCount(4);
    await expect(page.getByTestId("rule-chip")).toHaveCount(2);
    await expect(page.getByTestId("rule-chip").filter({ hasText: "Leo · peanut allergy" })).toBeVisible();
    await expect(page.getByTestId("rule-chip").filter({ hasText: "Everyone · no pork" })).toBeVisible();
    await expect(page.getByLabel("Monday dinner")).toHaveValue("30");
    await expect(page.getByLabel("Tuesday dinner")).toHaveValue("15");
    await expect(page.getByLabel("Wednesday dinner")).toHaveValue("30");
    await expect(page.getByLabel("Thursday dinner")).toHaveValue("leftovers");
    await expect(page.getByLabel("Friday dinner")).toHaveValue("45");
    await expect(page.getByLabel("Weekly food budget (AUD)")).toHaveValue("250");

    const householdId = await householdIdFor(email);
    expect(householdId).not.toBeNull();
    const members = await admin
      .from("members")
      .select("name, portion_factor")
      .eq("household_id", householdId ?? "");
    expect(members.data?.map((member) => member.name).sort()).toEqual(["Alex", "Leo", "Mia", "Sam"]);
    const rules = await admin
      .from("dietary_rules")
      .select("tag, is_hard")
      .eq("household_id", householdId ?? "");
    expect(rules.data?.map((rule) => rule.tag).sort()).toEqual(["peanut", "pork"]);
  },
);

test(
  "S2.2 a blank name or a negative budget shows an inline error and writes nothing",
  { tag: "@smoke" },
  async ({ page }) => {
    const email = freshEmail("invalid");
    await signIn(page, email);
    await expect(page).toHaveURL(/\/setup$/);

    await page
      .getByRole("form", { name: "Add a person" })
      .getByRole("button", { name: "Add", exact: true })
      .click();
    await expect(page.getByText("Enter a name.")).toBeVisible();
    await expect(page.getByTestId("member-card")).toHaveCount(0);
    expect(await householdIdFor(email)).toBeNull();

    await addPerson(page, TEST_FAMILY.members[0]);
    await goToStep(page, "shopping");
    await page.getByLabel("Weekly food budget (AUD)").fill("-20");
    await page.getByRole("button", { name: "Build my first plan" }).click();
    await expect(page.getByText("Budget can't be negative.")).toBeVisible();
    await expect(page.getByLabel("Weekly food budget (AUD)")).toHaveValue("-20");
    await expect(page).toHaveURL(/\/setup$/);

    const householdId = await householdIdFor(email);
    const household = await admin
      .from("households")
      .select("weekly_budget, setup_completed_at")
      .eq("id", householdId ?? "")
      .single();
    expect(household.data).toEqual({ weekly_budget: null, setup_completed_at: null });
  },
);

test(
  "S2.5 a new user adds only names, touches nothing else, and gets a first plan",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    await pinToday(page, TODAY, baseURL);
    const email = freshEmail("names-only");
    await signIn(page, email);
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByRole("heading", { level: 1, name: "Who's eating dinner?" })).toBeVisible();
    await expect(page.getByLabel("Weekly food budget (AUD)")).toBeHidden();
    await expect(page.getByRole("progressbar", { name: "Setup progress" })).toHaveAttribute(
      "aria-valuetext",
      "Step 1 of 5",
    );

    await addPerson(page, { name: "Ana" });
    await addPerson(page, { name: "Ben" });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Anything off the menu?" })).toBeFocused();
    await page.getByRole("button", { name: "Skip the rest and build my plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next\/check-in$/);

    const householdId = (await householdIdFor(email)) ?? "";
    const household = await admin
      .from("households")
      .select("weekly_budget, setup_completed_at, stores")
      .eq("id", householdId)
      .single();
    expect(household.data?.weekly_budget).toBeNull();
    expect(household.data?.setup_completed_at).not.toBeNull();
    expect(household.data?.stores).toEqual(["supermarket"]);
    const dinners = await admin.from("dinner_settings").select("weekday").eq("household_id", householdId);
    expect(dinners.data).toHaveLength(7);
    const rules = await admin.from("dietary_rules").select("id").eq("household_id", householdId);
    expect(rules.data).toEqual([]);

    await expect(page.getByPlaceholder("No budget set")).toBeVisible();
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    await expect(page.getByText("Estimated cost")).toBeVisible();
    await expect(page.getByText(/\$\d+ of \$/)).toHaveCount(0);
    await expect(page.getByText(/^\$\d+$/)).toBeVisible();
  },
);

test("tapping Next with nobody added shows a message and stays on the first step", async ({ page }) => {
  await signIn(page, freshEmail("no-people"));
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Add at least one person to continue.")).toBeVisible();
  expect(await setupStepNumber(page)).toBe(1);
  await expect(page.getByRole("heading", { level: 1, name: "Who's eating dinner?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(0);

  await addPerson(page, { name: "Ana" });
  await expect(page.getByText("Add at least one person to continue.")).toBeHidden();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  expect(await setupStepNumber(page)).toBe(2);
});

test("a submit error on a step that is not showing brings the user back to it", async ({ page }) => {
  const email = freshEmail("error-jump");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/setup$/);
  await addPerson(page, { name: "Ana" });
  await goToStep(page, "shopping");
  await page.getByLabel("Weekly food budget (AUD)").fill("-5");
  await goToStep(page, "rules");
  await page.getByRole("button", { name: "Skip the rest and build my plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Budget and shops" })).toBeFocused();
  await expect(page.getByText("Budget can't be negative.")).toBeVisible();
  await expect(page.getByLabel("Weekly food budget (AUD)")).toHaveValue("-5");
  await expect(page).toHaveURL(/\/setup$/);
});

test(
  "S2.3 editing a member on the family page persists after a reload",
  { tag: "@smoke" },
  async ({ page }) => {
    const family = await seedTestFamily();
    await signIn(page, family.email);
    await page.goto("/family");

    await page.getByText("Edit Mia", { exact: true }).click();
    const form = page.getByRole("form", { name: "Edit Mia" });
    await form.getByLabel("Name").fill("Amelia");
    await form.getByLabel("Age (blank for adults)").fill("9");
    await form.getByRole("button", { name: "Save Mia" }).click();
    await expect(page.getByTestId("member-card").filter({ hasText: "Amelia" })).toContainText("Age 9");

    await page.reload();
    await expect(page.getByTestId("member-card").filter({ hasText: "Amelia" })).toContainText("Age 9");
    await expect(page.getByTestId("member-card")).toHaveCount(4);
  },
);
