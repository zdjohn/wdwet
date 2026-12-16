import { z } from "zod";
import { WEEKDAYS } from "@/lib/dates";
import { EQUIPMENT, MAIN_PROTEINS, STORES } from "@/lib/domain/food-tags";

const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on" || value === "true");

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const RULE_KINDS = ["allergy", "medical", "religious", "dislike"] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export const RULE_KIND_LABELS: Record<RuleKind, string> = {
  allergy: "Allergy",
  medical: "Medical diet",
  religious: "Religious or cultural",
  dislike: "Won't eat",
};

export const DINNER_OPTIONS = ["15", "20", "30", "45", "60", "90", "leftovers"] as const;
export type DinnerOption = (typeof DINNER_OPTIONS)[number];

export const memberSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(60, "Keep the name under 60 characters."),
  age: z.preprocess(
    blankToUndefined,
    z.coerce
      .number("Enter an age in years.")
      .int("Enter a whole number of years.")
      .min(0, "Age can't be negative.")
      .max(120, "Enter an age under 120.")
      .optional(),
  ),
  portionFactor: z.preprocess(
    blankToUndefined,
    z.coerce
      .number("Enter a portion size.")
      .min(0.25, "Portion must be at least 0.25.")
      .max(3, "Portion must be 3 or less.")
      .optional(),
  ),
  kidsVersion: checkbox,
  usuallyCooks: checkbox,
});
export type MemberInput = z.infer<typeof memberSchema>;

export const memberIdSchema = z.object({ id: z.uuid() });

export const ruleSchema = z.object({
  who: z.union([z.literal("everyone"), z.uuid()]),
  kind: z.enum(RULE_KINDS),
  food: z.string().trim().min(1, "Enter a food or ingredient.").max(60, "Keep it under 60 characters."),
});
export type RuleInput = z.infer<typeof ruleSchema>;

const dinnerOption = z.enum(DINNER_OPTIONS, "Pick a time for each night.");

export const settingsSchema = z.object({
  householdName: z.preprocess(
    blankToUndefined,
    z.string().trim().min(1).max(80, "Keep the family name under 80 characters.").optional(),
  ),
  weeklyBudget: z.preprocess(
    blankToUndefined,
    z.coerce
      .number("Enter your weekly food budget.")
      .min(0, "Budget can't be negative.")
      .max(100000, "Enter a budget under 100,000.")
      .optional(),
  ),
  shopDay: z.coerce.number().int().min(1).max(7),
  stores: z.array(z.enum(STORES)).min(1, "Pick at least one place you shop."),
  cuisines: z.array(z.string().trim().min(1).max(40)).max(30),
  equipment: z.array(z.enum(EQUIPMENT)).optional(),
  weekendPrep: checkbox,
  dinners: z.object({
    mon: dinnerOption,
    tue: dinnerOption,
    wed: dinnerOption,
    thu: dinnerOption,
    fri: dinnerOption,
    sat: dinnerOption,
    sun: dinnerOption,
  }),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export function settingsFromForm(formData: FormData): unknown {
  const dinners: Record<string, FormDataEntryValue | null> = {};
  for (const weekday of WEEKDAYS) {
    dinners[weekday] = formData.get(`dinner_${weekday}`);
  }
  return {
    householdName: formData.get("householdName") ?? undefined,
    weeklyBudget: formData.get("weeklyBudget") ?? undefined,
    shopDay: formData.get("shopDay"),
    stores: formData.getAll("stores"),
    cuisines: formData.getAll("cuisines"),
    equipment: formData.has("equipmentPresent") ? formData.getAll("equipment") : undefined,
    weekendPrep: formData.get("weekendPrep") ?? undefined,
    dinners,
  };
}

export const checkInSchema = z.object({
  shown: z.array(z.uuid()),
  home: z.array(z.string().regex(/^[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$/)),
  useFirst: z.array(z.uuid()),
  budget: z.preprocess(
    blankToUndefined,
    z.coerce
      .number("Enter a budget in dollars, or leave it blank.")
      .min(0, "Budget can't be negative.")
      .max(100000, "Enter a budget under 100,000.")
      .optional(),
  ),
  requests: z.string().trim().max(500, "Keep requests under 500 characters."),
});
export type CheckInInput = z.infer<typeof checkInSchema>;

export const eventSchema = z.object({
  date: z.iso.date("Pick a day."),
  kind: z.enum(["guest", "note"]),
  label: z.string().trim().min(1, "Describe what's different.").max(80, "Keep it under 80 characters."),
  portions: z.preprocess(
    blankToUndefined,
    z.coerce
      .number("Enter how many extra people.")
      .min(0.25, "Enter at least 0.25.")
      .max(9, "Enter 9 or fewer.")
      .optional(),
  ),
});
export type EventInput = z.infer<typeof eventSchema>;

export const pantrySchema = z.object({
  ingredientId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Pick an ingredient from the list."),
  qty: z.coerce.number("Enter an amount.").min(0.01, "Amount must be at least 0.01.").max(100000),
  useFirst: checkbox,
});
export type PantryInput = z.infer<typeof pantrySchema>;

export const recipeIngredientSchema = z.object({
  ingredientId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  qty: z.coerce
    .number("Enter an amount for each ingredient.")
    .min(0.01, "Each amount must be at least 0.01.")
    .max(100000),
});

export const recipeSchema = z.object({
  title: z.string().trim().min(1, "Give the recipe a name.").max(120, "Keep the name under 120 characters."),
  cuisine: z.string().trim().min(1, "Pick a cuisine.").max(40),
  mainProtein: z.enum(MAIN_PROTEINS),
  prepMin: z.coerce.number("Enter prep minutes.").int().min(0, "Prep time can't be negative.").max(600),
  cookMin: z.coerce.number("Enter cook minutes.").int().min(0, "Cook time can't be negative.").max(600),
  servings: z.coerce.number("Enter how many it serves.").gt(0, "Servings must be more than zero.").max(50),
  method: z.string().trim().max(5000),
  equipment: z.array(z.enum(EQUIPMENT)),
  ingredients: z.array(recipeIngredientSchema).min(1, "Add at least one ingredient.").max(60),
  dropAlternatives: z.array(z.string().min(1).max(80)).max(60).default([]),
});
export type RecipeInput = z.infer<typeof recipeSchema>;

export const RATING_SCORES = { not_again: 1, ok: 2, loved: 3 } as const;
export type RatingChoice = keyof typeof RATING_SCORES;
export const RATING_LABELS: Record<RatingChoice, string> = {
  loved: "Loved it",
  ok: "It was OK",
  not_again: "Not again",
};

export const ratingsSchema = z.object({
  mealId: z.uuid(),
  ratings: z
    .array(z.object({ memberId: z.uuid(), choice: z.enum(["loved", "ok", "not_again"]) }))
    .min(1, "Tap a rating for at least one person."),
  note: z.string().trim().max(500, "Keep the note under 500 characters."),
  inRotation: checkbox,
});
export type RatingsInput = z.infer<typeof ratingsSchema>;
