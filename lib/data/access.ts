import "server-only";
import type { PostgrestError, PostgrestSingleResponse } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient, type Db } from "@/lib/supabase/server";

export type Viewer = { readonly userId: string; readonly email: string };

export type MemberAccess = {
  readonly kind: "member";
  readonly viewer: Viewer;
  readonly db: Db;
  readonly householdId: string;
  readonly setupComplete: boolean;
};

export type Access =
  | { readonly kind: "anonymous" }
  | { readonly kind: "no_household"; readonly viewer: Viewer; readonly db: Db }
  | MemberAccess;

export type WriteResult =
  | { readonly kind: "ok"; readonly note?: string }
  | { readonly kind: "unauthorized" }
  | { readonly kind: "not_found" }
  | { readonly kind: "rejected"; readonly field: string; readonly message: string };

export const OK: WriteResult = { kind: "ok" };
export const UNAUTHORIZED: WriteResult = { kind: "unauthorized" };
export const NOT_FOUND: WriteResult = { kind: "not_found" };

export class DataError extends Error {
  constructor(operation: string, cause: PostgrestError) {
    super(`${operation} failed: ${cause.message}`, { cause });
    this.name = "DataError";
  }
}

export function rows<T>(operation: string, result: PostgrestSingleResponse<T[]>): T[] {
  if (result.error !== null) {
    throw new DataError(operation, result.error);
  }
  return result.data;
}

export function row<T>(operation: string, result: PostgrestSingleResponse<T>): T {
  if (result.error !== null) {
    throw new DataError(operation, result.error);
  }
  return result.data;
}

export function done(operation: string, result: { error: PostgrestError | null }): void {
  if (result.error !== null) {
    throw new DataError(operation, result.error);
  }
}

export const getAccess = cache(async (): Promise<Access> => {
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getClaims();
  const userId = data?.claims.sub;
  if (userId === undefined) {
    return { kind: "anonymous" };
  }
  const email = typeof data?.claims.email === "string" ? data.claims.email : "";
  const viewer: Viewer = { userId, email };

  const membership = row(
    "load membership",
    await db
      .from("household_users")
      .select("household_id, households(setup_completed_at)")
      .eq("user_id", userId)
      .maybeSingle(),
  );
  if (membership === null) {
    return { kind: "no_household", viewer, db };
  }
  return {
    kind: "member",
    viewer,
    db,
    householdId: membership.household_id,
    setupComplete: membership.households.setup_completed_at !== null,
  };
});

export async function requireViewer(): Promise<Exclude<Access, { kind: "anonymous" }>> {
  const access = await getAccess();
  if (access.kind === "anonymous") {
    redirect("/login");
  }
  return access;
}

export async function requireMember(): Promise<MemberAccess> {
  const access = await requireViewer();
  if (access.kind !== "member" || !access.setupComplete) {
    redirect("/setup");
  }
  return access;
}

export async function memberAccess(): Promise<MemberAccess | null> {
  const access = await getAccess();
  return access.kind === "member" ? access : null;
}

export async function memberAccessCreatingHousehold(): Promise<MemberAccess | null> {
  const access = await getAccess();
  if (access.kind === "anonymous") {
    return null;
  }
  if (access.kind === "member") {
    return access;
  }
  const householdId = row("create household", await access.db.rpc("ensure_household"));
  return { kind: "member", viewer: access.viewer, db: access.db, householdId, setupComplete: false };
}
