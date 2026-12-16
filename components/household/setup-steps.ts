export const SETUP_STEPS = [
  {
    id: "people",
    title: "Who's eating dinner?",
    purpose: "We size every recipe and shopping list for these people. Names are enough.",
    optional: false,
  },
  {
    id: "rules",
    title: "Anything off the menu?",
    purpose: "Allergies and foods to avoid. Recipes that break a rule are never suggested.",
    optional: true,
  },
  {
    id: "weeknights",
    title: "How much time on weeknights?",
    purpose: "We only suggest dinners that fit the time you have each night.",
    optional: true,
  },
  {
    id: "cuisines",
    title: "What do you like to cook?",
    purpose: "Pick favourites and we'll lean towards them. Leave it blank and we'll learn from your ratings.",
    optional: true,
  },
  {
    id: "shopping",
    title: "Budget and shops",
    purpose:
      "A weekly budget keeps the plan affordable and your shops shape the shopping list. Both are optional.",
    optional: true,
  },
] as const;

export type SetupStepId = (typeof SETUP_STEPS)[number]["id"];

const FIELD_STEP: Readonly<Record<string, SetupStepId>> = {
  members: "people",
  dinners: "weeknights",
  weekendPrep: "weeknights",
  cuisines: "cuisines",
  weeklyBudget: "shopping",
  shopDay: "shopping",
  stores: "shopping",
};

export function stepIndexOfFirstError(fieldErrors: Readonly<Record<string, string>>): number | undefined {
  for (const field of Object.keys(fieldErrors)) {
    const id = FIELD_STEP[field.split(".")[0] ?? ""];
    if (id !== undefined) {
      return SETUP_STEPS.findIndex((step) => step.id === id);
    }
  }
  return undefined;
}
