"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { bringBackRecipe, copyRecipe, saveRecipe } from "@/lib/data/recipes";
import { recipeSchema } from "@/lib/domain/schemas";
import { invalidFromZod, stateFromWrite, type FormState } from "@/lib/forms";

const idSchema = z.object({ id: z.uuid() });

function recipeFromForm(formData: FormData): unknown {
  const ids = formData.getAll("ingredientId");
  const quantities = formData.getAll("qty");
  const kept = new Set(formData.getAll("keepAlternative"));
  return {
    title: formData.get("title"),
    cuisine: formData.get("cuisine"),
    mainProtein: formData.get("mainProtein"),
    prepMin: formData.get("prepMin"),
    cookMin: formData.get("cookMin"),
    servings: formData.get("servings"),
    method: formData.get("method") ?? "",
    equipment: formData.getAll("equipment"),
    ingredients: ids.flatMap((id, index) =>
      id === "" ? [] : [{ ingredientId: id, qty: quantities[index] }],
    ),
    dropAlternatives: formData.getAll("shownAlternative").filter((id) => !kept.has(id)),
  };
}

export async function saveRecipeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = recipeSchema.safeParse(recipeFromForm(formData));
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const existing = formData.get("id");
  const existingId =
    typeof existing === "string" && existing !== "" ? idSchema.safeParse({ id: existing }) : null;
  if (existingId !== null && !existingId.success) {
    return invalidFromZod(existingId.error);
  }
  const result = await saveRecipe(parsed.data, existingId?.data.id ?? null);
  revalidatePath("/", "layout");
  if (result.kind === "saved") {
    redirect(`/recipes/${result.id}`);
  }
  return stateFromWrite(result, "Saved.");
}

export async function copyRecipeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await copyRecipe(parsed.data.id);
  revalidatePath("/", "layout");
  if (result.kind === "saved") {
    redirect(`/recipes/${result.id}/edit`);
  }
  return stateFromWrite(result, "Copied.");
}

export async function bringBackRecipeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await bringBackRecipe(parsed.data.id);
  revalidatePath("/", "layout");
  return stateFromWrite(result, "Back in the mix.");
}
