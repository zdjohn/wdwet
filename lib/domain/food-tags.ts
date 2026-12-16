export const ALLERGEN_TAGS = [
  "peanut",
  "tree_nut",
  "sesame",
  "soy",
  "gluten",
  "egg",
  "dairy",
  "fish",
  "shellfish",
] as const;

export const DIET_TAGS = ["pork", "beef", "lamb", "poultry", "meat", "alcohol", "mushroom"] as const;

export type AllergenTag = (typeof ALLERGEN_TAGS)[number];
export type DietTag = (typeof DIET_TAGS)[number];
export type FoodTag = AllergenTag | DietTag;

export const FOOD_TAGS: readonly FoodTag[] = [...ALLERGEN_TAGS, ...DIET_TAGS];

export const FOOD_TAG_SYNONYMS: Record<FoodTag, readonly string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts"],
  tree_nut: ["tree nut", "tree nuts", "almond", "almonds", "cashew", "cashews", "walnut", "walnuts"],
  sesame: ["sesame", "sesame seeds"],
  soy: ["soy", "soya", "soybean", "soybeans"],
  gluten: ["gluten", "wheat"],
  egg: ["egg", "eggs"],
  dairy: ["dairy", "milk", "lactose"],
  fish: ["fish"],
  shellfish: ["shellfish", "crustacean", "crustaceans", "prawn", "prawns", "shrimp"],
  pork: ["pork", "pig", "ham", "bacon"],
  beef: ["beef"],
  lamb: ["lamb", "mutton"],
  poultry: ["poultry", "chicken", "duck", "turkey"],
  meat: ["meat"],
  alcohol: ["alcohol", "wine", "beer"],
  mushroom: ["mushroom", "mushrooms"],
};

export const AISLES = [
  "Fruit and veg",
  "Meat and seafood",
  "Dairy and eggs",
  "Bakery",
  "Fridge",
  "Frozen",
  "Pantry",
] as const;
export type Aisle = (typeof AISLES)[number];

export const STORES = ["supermarket", "asian_grocer", "market"] as const;
export type Store = (typeof STORES)[number];

export const STORE_LABELS: Record<Store, string> = {
  supermarket: "Supermarket",
  asian_grocer: "Asian grocer",
  market: "Local market",
};

export const BASE_UNITS = ["g", "ml", "each"] as const;
export type BaseUnit = (typeof BASE_UNITS)[number];

export const MAIN_PROTEINS = [
  "chicken",
  "beef",
  "pork",
  "lamb",
  "fish",
  "shellfish",
  "egg",
  "tofu",
  "legume",
  "vegetable",
] as const;
export type MainProtein = (typeof MAIN_PROTEINS)[number];

export const EQUIPMENT = [
  "oven",
  "microwave",
  "rice_cooker",
  "blender",
  "wok",
  "steamer",
  "slow_cooker",
  "pressure_cooker",
  "air_fryer",
  "grill",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const DEFAULT_EQUIPMENT: readonly Equipment[] = [
  "oven",
  "microwave",
  "rice_cooker",
  "blender",
  "wok",
  "steamer",
];
