"use server";

import { revalidatePath } from "next/cache";
import { today } from "@/lib/clock";
import { saveRatings } from "@/lib/data/ratings";
import { ratingsSchema } from "@/lib/domain/schemas";
import { invalidFromZod, stateFromWrite, type FormState } from "@/lib/forms";

const RATING_PREFIX = "rating_";

export async function saveRatingsAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const ratings = [...formData.entries()].flatMap(([key, value]) =>
    key.startsWith(RATING_PREFIX) ? [{ memberId: key.slice(RATING_PREFIX.length), choice: value }] : [],
  );
  const parsed = ratingsSchema.safeParse({
    mealId: formData.get("mealId"),
    ratings,
    note: formData.get("note") ?? "",
    inRotation: formData.get("inRotation") ?? undefined,
  });
  if (!parsed.success) {
    return invalidFromZod(parsed.error);
  }
  const result = await saveRatings(parsed.data, await today());
  revalidatePath("/", "layout");
  return stateFromWrite(result, "Rating saved. It will shape next week's plan.");
}
