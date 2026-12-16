import { describe, expect, it } from "vitest";
import { day } from "@/lib/planner/testing";
import { buildShoppingList, type ShoppingIngredient, type ShoppingMeal } from "@/lib/shopping/build";

const INGREDIENTS: ShoppingIngredient[] = [
  { id: "rice", unit: "g", packSize: 1000, store: "supermarket", aisle: "Pantry", isStaple: false },
  { id: "egg", unit: "each", packSize: 12, store: "supermarket", aisle: "Dairy and eggs", isStaple: false },
  {
    id: "chicken-thigh",
    unit: "g",
    packSize: 500,
    store: "supermarket",
    aisle: "Meat and seafood",
    isStaple: false,
  },
  { id: "onion", unit: "each", packSize: 1, store: "supermarket", aisle: "Fruit and veg", isStaple: false },
  { id: "soy-sauce", unit: "ml", packSize: 250, store: "asian_grocer", aisle: "Pantry", isStaple: false },
  { id: "salt", unit: "g", packSize: 500, store: "supermarket", aisle: "Pantry", isStaple: true },
];

const MONDAY: ShoppingMeal = {
  date: day("2026-12-21"),
  servingsToCook: 3.25,
  baseServings: 4,
  ingredients: [
    { ingredientId: "chicken-thigh", qty: 500 },
    { ingredientId: "onion", qty: 1 },
    { ingredientId: "soy-sauce", qty: 30 },
    { ingredientId: "salt", qty: 2 },
  ],
};

const WEDNESDAY: ShoppingMeal = {
  date: day("2026-12-23"),
  servingsToCook: 6.5,
  baseServings: 4,
  ingredients: [
    { ingredientId: "rice", qty: 300 },
    { ingredientId: "egg", qty: 2 },
    { ingredientId: "onion", qty: 0.5 },
    { ingredientId: "chicken-thigh", qty: 200 },
  ],
};

function lineFor(lines: ReturnType<typeof buildShoppingList>, ingredientId: string) {
  const line = lines.find((candidate) => candidate.ingredientId === ingredientId);
  if (line === undefined) {
    throw new Error(`no line for ${ingredientId}`);
  }
  return line;
}

describe("buildShoppingList", () => {
  const lines = buildShoppingList({
    meals: [MONDAY, WEDNESDAY],
    ingredients: INGREDIENTS,
    pantry: [],
    previous: [],
    stores: ["supermarket", "asian_grocer"],
  });

  it("S4.1 scales each recipe amount to the servings cooked and rounds up to a buyable pack", () => {
    expect(lineFor(lines, "rice")).toMatchObject({ neededQty: 487.5, packs: 1, qty: 1000, unit: "g" });
    expect(lineFor(lines, "egg")).toMatchObject({ neededQty: 3.25, packs: 1, qty: 12, unit: "each" });
    expect(lineFor(lines, "chicken-thigh")).toMatchObject({ neededQty: 731.25, packs: 2, qty: 1000 });
    expect(lineFor(lines, "onion")).toMatchObject({ neededQty: 1.63, packs: 2, qty: 2 });
    expect(lineFor(lines, "soy-sauce")).toMatchObject({
      neededQty: 24.38,
      packs: 1,
      qty: 250,
      store: "asian_grocer",
    });
  });

  it("S4.5 lists each ingredient once, however many meals use it", () => {
    const ids = lines.map((line) => line.ingredientId);
    expect(ids).toEqual([...new Set(ids)]);
    expect(lineFor(lines, "chicken-thigh").forDates).toEqual(["2026-12-21", "2026-12-23"]);
  });

  it("leaves kitchen staples off the list but keeps them restorable", () => {
    expect(lineFor(lines, "salt")).toMatchObject({ state: "staple", packs: 1 });
  });

  it("S4.2 leaves an ingredient off when the pantry covers it, and restores it once added back", () => {
    const withPantry = buildShoppingList({
      meals: [MONDAY, WEDNESDAY],
      ingredients: INGREDIENTS,
      pantry: [{ ingredientId: "rice", qty: 2000 }],
      previous: [],
      stores: ["supermarket", "asian_grocer"],
    });
    expect(lineFor(withPantry, "rice")).toMatchObject({ state: "in_pantry", qty: 1000, packs: 1 });
    expect(lineFor(withPantry, "egg").state).toBe("needed");

    const afterAddBack = buildShoppingList({
      meals: [MONDAY, WEDNESDAY],
      ingredients: INGREDIENTS,
      pantry: [{ ingredientId: "rice", qty: 2000 }],
      previous: [{ ingredientId: "rice", bought: false, addedBack: true, packs: 1 }],
      stores: ["supermarket", "asian_grocer"],
    });
    expect(lineFor(afterAddBack, "rice")).toMatchObject({ state: "needed", addedBack: true, qty: 1000 });
  });

  it("buys only the shortfall when the pantry covers part of the need", () => {
    const partial = buildShoppingList({
      meals: [MONDAY, WEDNESDAY],
      ingredients: INGREDIENTS,
      pantry: [{ ingredientId: "chicken-thigh", qty: 300 }],
      previous: [],
      stores: ["supermarket", "asian_grocer"],
    });
    expect(lineFor(partial, "chicken-thigh")).toMatchObject({
      state: "needed",
      neededQty: 431.25,
      packs: 1,
      qty: 500,
    });
  });

  it("keeps a tick when the list is rebuilt and the ingredient is still needed", () => {
    const rebuilt = buildShoppingList({
      meals: [WEDNESDAY],
      ingredients: INGREDIENTS,
      pantry: [],
      previous: [
        { ingredientId: "egg", bought: true, addedBack: false, packs: 1 },
        { ingredientId: "soy-sauce", bought: true, addedBack: false, packs: 1 },
      ],
      stores: ["supermarket", "asian_grocer"],
    });
    expect(lineFor(rebuilt, "egg").bought).toBe(true);
    expect(rebuilt.map((line) => line.ingredientId)).not.toContain("soy-sauce");
  });

  it("fails loudly on an ingredient missing from the catalogue", () => {
    expect(() =>
      buildShoppingList({
        meals: [{ ...MONDAY, ingredients: [{ ingredientId: "unicorn", qty: 1 }] }],
        ingredients: INGREDIENTS,
        pantry: [],
        previous: [],
        stores: ["supermarket"],
      }),
    ).toThrow(/unicorn/);
  });

  it("S7 moves an item to the household's own store when they don't shop where it is usually sold", () => {
    const supermarketOnly = buildShoppingList({
      meals: [MONDAY],
      ingredients: INGREDIENTS,
      pantry: [],
      previous: [],
      stores: ["supermarket"],
    });
    expect(lineFor(supermarketOnly, "soy-sauce").store).toBe("supermarket");
    expect(new Set(supermarketOnly.map((line) => line.store))).toEqual(new Set(["supermarket"]));
  });

  it("N2 clears a tick when the rebuilt list needs more packs than were bought", () => {
    const rebuilt = buildShoppingList({
      meals: [MONDAY, WEDNESDAY],
      ingredients: INGREDIENTS,
      pantry: [],
      previous: [
        { ingredientId: "chicken-thigh", bought: true, addedBack: false, packs: 1 },
        { ingredientId: "egg", bought: true, addedBack: false, packs: 1 },
      ],
      stores: ["supermarket"],
    });
    expect(lineFor(rebuilt, "chicken-thigh")).toMatchObject({ packs: 2, bought: false });
    expect(lineFor(rebuilt, "egg")).toMatchObject({ packs: 1, bought: true });
  });
});
