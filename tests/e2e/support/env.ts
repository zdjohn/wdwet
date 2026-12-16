import { existsSync } from "node:fs";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set. Run: supabase start && ./scripts/write-env.sh`);
  }
  return value;
}

export const SUPABASE_URL = required("NEXT_PUBLIC_SUPABASE_URL");
export const SUPABASE_SECRET_KEY = required("SUPABASE_SECRET_KEY");
export const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:55424";
