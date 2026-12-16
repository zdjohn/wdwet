import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { signInLinkFor } from "./mail";

export function freshEmail(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}@weeklytable.test`;
}

export async function signIn(page: Page, email: string): Promise<void> {
  const sentAfter = new Date(Date.now() - 1000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(email);
  await page.goto(await signInLinkFor(email, sentAfter));
  await page.waitForURL(/\/(setup|week)$/);
}
