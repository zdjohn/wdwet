import { beforeEach, describe, expect, it, vi } from "vitest";

const databaseCalls = vi.hoisted(() => ({ count: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, io: async () => undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`unexpected redirect to ${path}`);
  },
}));
vi.mock("@/lib/supabase/server", () => {
  const touch = () => {
    databaseCalls.count += 1;
    throw new Error("the database must not be touched without a session");
  };
  return {
    createSupabaseServerClient: async () => ({
      auth: { getClaims: async () => ({ data: null, error: null }) },
      from: touch,
      rpc: touch,
    }),
  };
});

import {
  addMemberAction,
  addRuleAction,
  removeMemberAction,
  removeRuleAction,
  saveHouseholdAction,
  updateMemberAction,
} from "@/app/actions/household";
import { IDLE } from "@/lib/forms";

function form(entries: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      data.append(key, item);
    }
  }
  return data;
}

const MEMBER_ID = "cccccccc-0000-4000-8000-000000000001";

const validSubmissions = [
  ["addMember", addMemberAction, form({ name: "Intruder" })],
  ["updateMember", updateMemberAction, form({ id: MEMBER_ID, name: "Intruder" })],
  ["removeMember", removeMemberAction, form({ id: MEMBER_ID })],
  ["addRule", addRuleAction, form({ who: "everyone", kind: "allergy", food: "peanut" })],
  ["removeRule", removeRuleAction, form({ id: MEMBER_ID })],
  [
    "saveHousehold",
    saveHouseholdAction,
    form({
      intent: "complete-setup",
      weeklyBudget: "250",
      shopDay: "6",
      stores: ["supermarket"],
      dinner_mon: "30",
      dinner_tue: "15",
      dinner_wed: "30",
      dinner_thu: "leftovers",
      dinner_fri: "45",
      dinner_sat: "60",
      dinner_sun: "60",
    }),
  ],
] as const;

describe("S2.4 setup actions called with no session", () => {
  beforeEach(() => {
    databaseCalls.count = 0;
  });

  it.each(validSubmissions)(
    "%s is rejected as unauthorized and writes nothing",
    async (_name, action, data) => {
      const state = await action(IDLE, data);
      expect(state.status).toBe("unauthorized");
      expect(databaseCalls.count).toBe(0);
    },
  );
});
