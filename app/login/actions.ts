"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { invalidFromZod, type FormState } from "@/lib/forms";
import { requestOrigin } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const loginSchema = z.object({
  email: z.email("Enter a valid email address.").max(254),
});

export async function sendMagicLinkAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const origin = requestOrigin(await headers(), "http://127.0.0.1:3210");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: `${origin}/auth/confirm`, shouldCreateUser: true },
  });
  if (error !== null) {
    return {
      status: "invalid",
      message: "We couldn't send the link. Try again in a minute.",
      fieldErrors: { email: "We couldn't send the link. Try again in a minute." },
    };
  }
  return { status: "ok", message: `Check ${parsed.data.email} for your sign-in link.` };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
