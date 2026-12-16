import type { IsoDate } from "@/lib/dates";

export type ShoppingIngredient = {
  readonly id: string;
  readonly unit: string;
  readonly packSize: number;
  readonly store: string;
  readonly aisle: string;
  readonly isStaple: boolean;
};

export type ShoppingMeal = {
  readonly date: IsoDate;
  readonly servingsToCook: number;
  readonly baseServings: number;
  readonly ingredients: readonly { readonly ingredientId: string; readonly qty: number }[];
};

export type ShoppingState = "needed" | "in_pantry" | "staple";

export type ShoppingLine = {
  readonly ingredientId: string;
  readonly neededQty: number;
  readonly qty: number;
  readonly unit: string;
  readonly packs: number;
  readonly store: string;
  readonly aisle: string;
  readonly forDates: readonly IsoDate[];
  readonly state: ShoppingState;
  readonly bought: boolean;
  readonly addedBack: boolean;
};

export type PreviousLine = {
  readonly ingredientId: string;
  readonly bought: boolean;
  readonly addedBack: boolean;
  readonly packs: number;
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildShoppingList(args: {
  readonly meals: readonly ShoppingMeal[];
  readonly ingredients: readonly ShoppingIngredient[];
  readonly pantry: readonly { readonly ingredientId: string; readonly qty: number }[];
  readonly previous: readonly PreviousLine[];
  readonly stores: readonly string[];
}): ShoppingLine[] {
  const catalogue = new Map(args.ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const pantry = new Map(args.pantry.map((item) => [item.ingredientId, item.qty]));
  const previous = new Map(args.previous.map((line) => [line.ingredientId, line]));

  const totals = new Map<string, { needed: number; dates: Set<IsoDate> }>();
  for (const meal of args.meals) {
    for (const item of meal.ingredients) {
      const total = totals.get(item.ingredientId) ?? { needed: 0, dates: new Set<IsoDate>() };
      total.needed += (item.qty * meal.servingsToCook) / meal.baseServings;
      total.dates.add(meal.date);
      totals.set(item.ingredientId, total);
    }
  }

  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([ingredientId, total]): ShoppingLine => {
      const ingredient = catalogue.get(ingredientId);
      if (ingredient === undefined) {
        throw new Error(`ingredient ${ingredientId} is not in the catalogue`);
      }
      const before = previous.get(ingredientId);
      const addedBack = before?.addedBack ?? false;
      const inPantry = addedBack ? 0 : (pantry.get(ingredientId) ?? 0);
      const shortfall = total.needed - inPantry;
      const covered = shortfall <= 0;
      const toBuy = round2(covered ? total.needed : shortfall);
      const packs = Math.max(1, Math.ceil(toBuy / ingredient.packSize - 1e-9));
      const state: ShoppingState = addedBack
        ? "needed"
        : covered
          ? "in_pantry"
          : ingredient.isStaple
            ? "staple"
            : "needed";
      return {
        ingredientId,
        neededQty: toBuy,
        qty: round2(packs * ingredient.packSize),
        unit: ingredient.unit,
        packs,
        store: args.stores.includes(ingredient.store)
          ? ingredient.store
          : (args.stores[0] ?? ingredient.store),
        aisle: ingredient.aisle,
        forDates: [...total.dates].sort(),
        state,
        bought: before !== undefined && before.bought && packs <= before.packs,
        addedBack,
      };
    });
}
