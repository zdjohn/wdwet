import type { Page } from "@playwright/test";

export const TODAY = "2026-12-15";
export const NEXT_WEEK = [
  "2026-12-21",
  "2026-12-22",
  "2026-12-23",
  "2026-12-24",
  "2026-12-25",
  "2026-12-26",
  "2026-12-27",
] as const;

export async function pinToday(page: Page, date: string, baseURL: string | undefined): Promise<void> {
  if (baseURL === undefined) {
    throw new Error("baseURL is required to pin the clock");
  }
  await page.context().addCookies([{ name: "wt-today", value: date, url: baseURL }]);
}
