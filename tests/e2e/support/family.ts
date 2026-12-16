import { expect, type Page } from "@playwright/test";
import type { PostgrestSingleResponse } from "@supabase/supabase-js";
import { admin } from "./admin";
import { freshEmail, signIn } from "./auth";

export const TEST_FAMILY = {
  members: [
    { name: "Alex", age: null, cooks: true, kids: false, portion: 1 },
    { name: "Sam", age: null, cooks: false, kids: false, portion: 1 },
    { name: "Mia", age: 8, cooks: false, kids: false, portion: 0.75 },
    { name: "Leo", age: 5, cooks: false, kids: true, portion: 0.5 },
  ],
  rules: [
    { who: "Leo", kind: "Allergy", food: "peanut" },
    { who: "Everyone", kind: "Religious or cultural", food: "pork" },
  ],
  dinners: {
    Monday: "30 min",
    Tuesday: "15 min",
    Wednesday: "30 min",
    Thursday: "Leftovers",
    Friday: "45 min",
  },
  budget: "250",
} as const;

export const SETUP_STEP_IDS = ["people", "rules", "weeknights", "cuisines", "shopping"] as const;
export type SetupStepId = (typeof SETUP_STEP_IDS)[number];

export async function setupStepNumber(page: Page): Promise<number> {
  const value = await page.getByRole("progressbar", { name: "Setup progress" }).getAttribute("aria-valuenow");
  return Number(value);
}

export async function goToStep(page: Page, step: SetupStepId): Promise<void> {
  const target = SETUP_STEP_IDS.indexOf(step) + 1;
  for (
    let current = await setupStepNumber(page);
    current !== target;
    current += Math.sign(target - current)
  ) {
    const label = target > current ? "Next" : "Back";
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("progressbar", { name: "Setup progress" })).toHaveAttribute(
      "aria-valuenow",
      String(current + Math.sign(target - current)),
    );
  }
}

export async function addPerson(page: Page, person: { name: string }): Promise<void> {
  const form = page.getByRole("form", { name: "Add a person" });
  await form.getByLabel("Name").fill(person.name);
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("member-card").filter({ hasText: person.name })).toBeVisible();
  await expect(form.getByLabel("Name")).toHaveValue("");
  await expect(form.getByLabel("Name")).toBeFocused();
}

export async function addRule(page: Page, rule: { who: string; kind: string; food: string }): Promise<void> {
  const form = page.getByRole("form", { name: "Add a food rule" });
  await form.getByLabel("Who").selectOption({ label: rule.who });
  await form.getByLabel("Rule type").selectOption({ label: rule.kind });
  await form.getByLabel("Food or ingredient").fill(rule.food);
  await form.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByTestId("rule-chip").filter({ hasText: rule.food })).toBeVisible();
  await expect(form.getByLabel("Food or ingredient")).toHaveValue("");
}

export async function fillSettings(page: Page): Promise<void> {
  await goToStep(page, "weeknights");
  for (const [day, option] of Object.entries(TEST_FAMILY.dinners)) {
    await page.getByLabel(`${day} dinner`).selectOption({ label: option });
  }
  await goToStep(page, "shopping");
  await page.getByLabel("Weekly food budget (AUD)").fill(TEST_FAMILY.budget);
  await page.getByLabel("Asian grocer").check();
}

type TestMember = (typeof TEST_FAMILY.members)[number];

export async function setMemberDetails(page: Page, member: TestMember): Promise<void> {
  if (member.age === null && !member.cooks && !member.kids && member.portion === 1) {
    return;
  }
  const card = page.getByTestId("member-card").filter({ hasText: member.name });
  await card.getByText(`Edit ${member.name}`, { exact: true }).click();
  const form = page.getByRole("form", { name: `Edit ${member.name}` });
  await form.getByLabel("Age (blank for adults)").fill(member.age === null ? "" : String(member.age));
  await form.getByLabel("Portion (1 = adult)").fill(String(member.portion));
  await form.getByLabel("Usually cooks").setChecked(member.cooks);
  await form.getByLabel("Needs a kids' version").setChecked(member.kids);
  await form.getByRole("button", { name: `Save ${member.name}` }).click();
  await expect(form.getByRole("status")).toHaveText(`Saved ${member.name}.`);
}

export async function completeSetupInBrowser(page: Page): Promise<string> {
  const email = freshEmail("family");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/setup$/);
  for (const member of TEST_FAMILY.members) {
    await addPerson(page, member);
  }
  await goToStep(page, "rules");
  for (const rule of TEST_FAMILY.rules) {
    await addRule(page, rule);
  }
  await fillSettings(page);
  await page.getByRole("button", { name: "Build my first plan" }).click();
  await expect(page).toHaveURL(/\/plan\/next\/check-in$/);
  await page.goto("/family");
  for (const member of TEST_FAMILY.members) {
    await setMemberDetails(page, member);
  }
  await page.goto("/plan/next/check-in");
  return email;
}

export type SeededFamily = {
  email: string;
  householdId: string;
  memberIds: Record<"Alex" | "Sam" | "Mia" | "Leo", string>;
};

function must<T>(result: PostgrestSingleResponse<T>): NonNullable<T> {
  if (result.error !== null) {
    throw new Error(result.error.message);
  }
  if (result.data === null || result.data === undefined) {
    throw new Error("no data returned");
  }
  return result.data;
}

export async function seedTestFamily(): Promise<SeededFamily> {
  const email = freshEmail("family");
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error !== null) {
    throw created.error;
  }
  const household = must(
    await admin
      .from("households")
      .insert({
        name: "Test family",
        weekly_budget: 250,
        cuisines: ["Chinese", "Italian", "Mexican"],
        stores: ["supermarket", "asian_grocer"],
        setup_completed_at: new Date().toISOString(),
      })
      .select("id")
      .single(),
  );
  const householdId = household.id;
  must(
    await admin
      .from("household_users")
      .insert({ user_id: created.data.user.id, household_id: householdId })
      .select("user_id")
      .single(),
  );
  const limits = [30, 15, 30, null, 45, 60, 60];
  must(
    await admin
      .from("dinner_settings")
      .insert(
        limits.map((minutes, index) => ({
          household_id: householdId,
          weekday: index + 1,
          mode: minutes === null ? ("leftovers" as const) : ("cook" as const),
          max_minutes: minutes,
        })),
      )
      .select("weekday"),
  );
  const base = Date.now();
  const members = must(
    await admin
      .from("members")
      .insert(
        TEST_FAMILY.members.map((member, index) => ({
          household_id: householdId,
          name: member.name,
          birth_year: member.age === null ? null : 2026 - member.age,
          portion_factor: member.portion,
          kids_version: member.kids,
          usually_cooks: member.cooks,
          created_at: new Date(base + index * 1000).toISOString(),
        })),
      )
      .select("id, name"),
  );
  const idOf = (name: string): string => {
    const member = members.find((candidate) => candidate.name === name);
    if (member === undefined) {
      throw new Error(`member ${name} was not created`);
    }
    return member.id;
  };
  must(
    await admin
      .from("dietary_rules")
      .insert([
        {
          household_id: householdId,
          member_id: idOf("Leo"),
          kind: "allergy" as const,
          tag: "peanut",
          label: "peanut",
          is_hard: true,
        },
        {
          household_id: householdId,
          member_id: null,
          kind: "religious" as const,
          tag: "pork",
          label: "pork",
          is_hard: true,
        },
      ])
      .select("id"),
  );
  return {
    email,
    householdId,
    memberIds: { Alex: idOf("Alex"), Sam: idOf("Sam"), Mia: idOf("Mia"), Leo: idOf("Leo") },
  };
}
