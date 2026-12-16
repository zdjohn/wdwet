"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addBackItem, setItemBought, setTaskDone } from "@/lib/data/shopping";
import { invalidFromZod, stateFromWrite, type FormState } from "@/lib/forms";

const toggleSchema = z.object({ id: z.uuid(), value: z.enum(["true", "false"]) });
const idSchema = z.object({ id: z.uuid() });

export async function toggleItemAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await setItemBought(parsed.data.id, parsed.data.value === "true");
  revalidatePath("/", "layout");
  return stateFromWrite(result, "Saved.");
}

export async function addBackPantryItemAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = idSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await addBackItem(parsed.data.id);
  revalidatePath("/", "layout");
  return stateFromWrite(result, "Added back to your list.");
}

export async function toggleTaskAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await setTaskDone(parsed.data.id, parsed.data.value === "true");
  revalidatePath("/", "layout");
  return stateFromWrite(result, "Saved.");
}
