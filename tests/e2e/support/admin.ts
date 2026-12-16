import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { SUPABASE_SECRET_KEY, SUPABASE_URL } from "./env";

export const admin = createClient<Database>(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function householdIdFor(email: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error !== null) {
    throw error;
  }
  const user = data.users.find((candidate) => candidate.email === email);
  if (user === undefined) {
    return null;
  }
  const membership = await admin
    .from("household_users")
    .select("household_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (membership.error !== null) {
    throw membership.error;
  }
  return membership.data?.household_id ?? null;
}
