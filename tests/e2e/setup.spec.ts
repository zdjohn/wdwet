import { expect, test } from "@playwright/test";
import { admin, householdIdFor } from "./support/admin";
import { freshEmail, signIn } from "./support/auth";
import { addPerson, completeSetupInBrowser, seedTestFamily, TEST_FAMILY } from "./support/family";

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

    await page.getByRole("button", { name: "+ Add a person" }).click();
    await expect(page.getByText("Enter a name.")).toBeVisible();
    await expect(page.getByTestId("member-card")).toHaveCount(0);
    expect(await householdIdFor(email)).toBeNull();

    await addPerson(page, TEST_FAMILY.members[0]);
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
    expect(household.data).toEqual({ weekly_budget: 0, setup_completed_at: null });
  },
);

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
