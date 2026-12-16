import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { isIsoDate, todayInTimeZone, type IsoDate } from "@/lib/dates";
import { appTimeZone, TEST_CLOCK_COOKIE, testClockEnabled } from "@/lib/env";

export async function today(): Promise<IsoDate> {
  const cookieStore = await cookies();
  if (testClockEnabled) {
    const pinned = cookieStore.get(TEST_CLOCK_COOKIE)?.value;
    if (pinned !== undefined && isIsoDate(pinned)) {
      return pinned;
    }
  }
  await io();
  return todayInTimeZone(new Date(), appTimeZone);
}
