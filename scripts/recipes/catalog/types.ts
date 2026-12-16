import type {
  Aisle,
  AllergenTag,
  BaseUnit,
  DietTag,
  MainProtein,
  Store,
} from "../../../lib/domain/food-tags.ts";

export const MEASURES = [
  "g",
  "kg",
  "ml",
  "l",
  "tsp",
  "tbsp",
  "cup",
  "each",
  "clove",
  "slice",
  "pack",
  "packet",
  "can",
  "tin",
  "block",
  "sheet",
  "stalk",
  "cm",
  "pinch",
  "handful",
  "serving",
  "portion",
  "piece",
  "sachet",
  "tube",
  "head",
  "bulb",
  "stick",
  "leaf",
  "fillet",
  "floret",
  "strip",
  "bunch",
  "sprig",
] as const;

export type Measure = (typeof MEASURES)[number];

export type Unquantified = {
  readonly qty: number;
  readonly per: "serve" | "recipe";
};

export type CatalogEntry = {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly aisle: Aisle;
  readonly store: Store;
  readonly unit: BaseUnit;
  readonly packSize: number;
  readonly packLabel: string;
  readonly unitCost: number;
  readonly allergens: readonly AllergenTag[];
  readonly diet: readonly DietTag[];
  readonly protein?: MainProtein;
  readonly gramsEach?: number;
  readonly staple?: boolean;
  readonly measures?: Partial<Record<Measure, number>>;
  readonly unquantified?: Unquantified;
  readonly keep?: boolean;
};
