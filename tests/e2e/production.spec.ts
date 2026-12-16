import { expect, test } from "@playwright/test";
import { admin } from "./support/admin";
import { signIn } from "./support/auth";
import { seedTestFamily } from "./support/family";

test(
  "S6.5 on the production build, a family signs in and builds a plan end to end",
  { tag: "@smoke" },
  async ({ page, baseURL }) => {
    expect(baseURL).toContain(":3212");
    const family = await seedTestFamily();
    await signIn(page, family.email);
    await expect(page).toHaveURL(/\/week$/);

    await page.getByRole("link", { name: "Plan next week" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
    await page.getByLabel("Sam home on Tuesday").uncheck();
    await page.getByRole("button", { name: "Build next week's plan" }).click();
    await expect(page).toHaveURL(/\/plan\/next$/);
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
    await expect(page.getByTestId("dinner-summary")).toHaveText("6 cooked · 1 leftovers");

    const plan = await admin
      .from("weekly_plans")
      .select("week_start, status")
      .eq("household_id", family.householdId)
      .single();
    expect(plan.data?.status).toBe("draft");
    const weekStart = new Date(`${plan.data?.week_start ?? ""}T00:00:00Z`);
    expect(weekStart.getUTCDay()).toBe(1);
    expect(weekStart.getTime()).toBeGreaterThan(Date.now());

    await page.context().addCookies([{ name: "wt-today", value: "2020-01-01", url: baseURL ?? "" }]);
    await page.reload();
    await expect(page.getByTestId("plan-night")).toHaveCount(7);
  },
);
