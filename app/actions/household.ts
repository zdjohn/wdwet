"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addMember,
  addRule,
  removeMember,
  removeRule,
  saveSettings,
  updateMember,
} from "@/lib/data/household";
import {
  memberIdSchema,
  memberSchema,
  ruleSchema,
  settingsFromForm,
  settingsSchema,
} from "@/lib/domain/schemas";
import { invalidFromZod, stateFromWrite, type FormState } from "@/lib/forms";

function refreshAll(): void {
  revalidatePath("/", "layout");
}

export async function addMemberAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await addMember(parsed.data);
  refreshAll();
  return stateFromWrite(result, `Added ${parsed.data.name}.`);
}

export async function updateMemberAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = memberIdSchema.safeParse({ id: formData.get("id") });
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!id.success) {
    return invalidFromZod(id.error);
  }
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await updateMember(id.data.id, parsed.data);
  refreshAll();
  return stateFromWrite(result, `Saved ${parsed.data.name}.`);
}

export async function removeMemberAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = memberIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) {
    return invalidFromZod(id.error);
  }
  const result = await removeMember(id.data.id);
  refreshAll();
  return stateFromWrite(result, "Removed.");
}

export async function addRuleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = ruleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await addRule(parsed.data);
  refreshAll();
  return stateFromWrite(result, "Rule added.");
}

export async function removeRuleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = memberIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) {
    return invalidFromZod(id.error);
  }
  const result = await removeRule(id.data.id);
  refreshAll();
  return stateFromWrite(result, "Rule removed.");
}

export async function saveHouseholdAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = settingsSchema.safeParse(settingsFromForm(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const completeSetup = formData.get("intent") === "complete-setup";
  const result = await saveSettings(parsed.data, { completeSetup });
  if (result.kind === "ok" && completeSetup) {
    refreshAll();
    redirect("/plan/next/check-in");
  }
  refreshAll();
  return stateFromWrite(result, "Saved.");
}
