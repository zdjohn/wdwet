import { z } from "zod";

const supabaseEnvSchema = z.object({
  url: z.url(),
  publishableKey: z.string().min(1),
});

export type SupabaseEnv = z.infer<typeof supabaseEnvSchema>;

export function supabaseEnv(): SupabaseEnv {
  return supabaseEnvSchema.parse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

export const appTimeZone = process.env.APP_TIMEZONE ?? "Australia/Sydney";
export const testClockEnabled = process.env.WT_TEST_CLOCK === "1";
export const TEST_CLOCK_COOKIE = "wt-today";
