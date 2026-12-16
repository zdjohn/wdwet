import type { CatalogEntry } from "./types.ts";

export const entries: readonly CatalogEntry[] = [
  {
    id: "sliced-bread",
    name: "Sliced bread",
    aliases: ["bread", "white bread", "soft bread", "wholemeal bread", "sandwich bread", "toast"],
    aisle: "Bakery",
    store: "supermarket",
    unit: "each",
    packSize: 20,
    packLabel: "loaf (about 20 slices)",
    unitCost: 3.5,
    allergens: ["gluten", "soy"],
    diet: [],
    measures: { slice: 1 },
    unquantified: { qty: 2, per: "serve" },
  },
  {
    id: "baguette",
    name: "Baguette",
    aliases: ["bread roll", "roll", "banh mi roll", "crusty roll"],
    aisle: "Bakery",
    store: "supermarket",
    unit: "each",
    packSize: 1,
    packLabel: "each",
    unitCost: 2.0,
    allergens: ["gluten", "soy"],
    diet: [],
  },
];
