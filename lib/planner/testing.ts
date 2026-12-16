import type { IsoDate } from "@/lib/dates";
import { isIsoDate } from "@/lib/dates";
import type { PlannerInput, PlannerRecipe, RecipeIngredient } from "@/lib/planner/types";

export function day(value: string): IsoDate {
  if (!isIsoDate(value)) {
    throw new Error(`bad test date ${value}`);
  }
  return value;
}

export function ingredient(
  ingredientId: string,
  tags: readonly string[] = [],
  role: RecipeIngredient["role"] = "primary",
): RecipeIngredient {
  return { ingredientId, name: ingredientId.replaceAll("-", " "), role, tags, isStaple: false };
}

type RecipeSpec = {
  id: string;
  cuisine: string;
  protein: string;
  minutes: number;
  ingredients: readonly RecipeIngredient[];
  cost?: number;
  equipment?: readonly string[];
  title?: string;
};

export function recipe(spec: RecipeSpec): PlannerRecipe {
  return {
    id: spec.id,
    title: spec.title ?? spec.id.replaceAll("-", " "),
    cuisine: spec.cuisine,
    mainProtein: spec.protein,
    prepMinutes: Math.floor(spec.minutes / 3),
    cookMinutes: spec.minutes - Math.floor(spec.minutes / 3),
    baseServings: 4,
    baseCost: spec.cost ?? 16,
    equipment: spec.equipment ?? [],
    tags: [],
    copiedFrom: null,
    ingredients: spec.ingredients,
    history: { cookedOn: [], ratings: [], inRotation: false, notAgain: false },
  };
}

export const CATALOGUE: readonly PlannerRecipe[] = [
  recipe({
    id: "egg-fried-rice",
    cuisine: "Chinese",
    protein: "egg",
    minutes: 15,
    ingredients: [ingredient("egg", ["egg"]), ingredient("rice")],
  }),
  recipe({
    id: "tofu-stir-fry",
    cuisine: "Japanese",
    protein: "tofu",
    minutes: 12,
    ingredients: [ingredient("tofu", ["soy"]), ingredient("bok-choy")],
  }),
  recipe({
    id: "quesadillas",
    cuisine: "Mexican",
    protein: "legume",
    minutes: 15,
    ingredients: [ingredient("tortilla", ["gluten"]), ingredient("black-beans")],
  }),
  recipe({
    id: "pork-ramen",
    cuisine: "Japanese",
    protein: "pork",
    minutes: 15,
    ingredients: [ingredient("pork-mince", ["pork", "meat"]), ingredient("ramen", ["gluten"])],
  }),
  recipe({
    id: "satay-noodles",
    cuisine: "Malaysian",
    protein: "chicken",
    minutes: 14,
    ingredients: [ingredient("satay-sauce", ["peanut"]), ingredient("chicken", ["poultry", "meat"])],
  }),
  recipe({
    id: "dumplings-pork-or-chicken",
    cuisine: "Chinese",
    protein: "chicken",
    minutes: 15,
    ingredients: [
      ingredient("chicken-mince", ["poultry", "meat"]),
      ingredient("pork-mince", ["pork", "meat"], "alternative"),
    ],
  }),
  recipe({
    id: "chicken-curry",
    cuisine: "Indian",
    protein: "chicken",
    minutes: 30,
    ingredients: [ingredient("chicken", ["poultry", "meat"]), ingredient("curry-paste")],
  }),
  recipe({
    id: "beef-tacos",
    cuisine: "Mexican",
    protein: "beef",
    minutes: 25,
    ingredients: [ingredient("beef-mince", ["beef", "meat"]), ingredient("tortilla", ["gluten"])],
  }),
  recipe({
    id: "pasta-pomodoro",
    cuisine: "Italian",
    protein: "vegetable",
    minutes: 20,
    ingredients: [ingredient("pasta", ["gluten"]), ingredient("tomato")],
  }),
  recipe({
    id: "greek-chicken-tray",
    cuisine: "Mediterranean",
    protein: "chicken",
    minutes: 45,
    equipment: ["oven"],
    ingredients: [ingredient("chicken", ["poultry", "meat"]), ingredient("lemon")],
  }),
  recipe({
    id: "salmon-rice-bowl",
    cuisine: "Japanese",
    protein: "fish",
    minutes: 25,
    ingredients: [ingredient("salmon", ["fish"]), ingredient("rice")],
  }),
  recipe({
    id: "lamb-kofta",
    cuisine: "Mediterranean",
    protein: "lamb",
    minutes: 30,
    ingredients: [ingredient("lamb-mince", ["lamb", "meat"]), ingredient("yoghurt", ["dairy"])],
  }),
  recipe({
    id: "beef-ragu",
    cuisine: "Italian",
    protein: "beef",
    minutes: 60,
    ingredients: [ingredient("beef-chuck", ["beef", "meat"]), ingredient("pasta", ["gluten"])],
  }),
  recipe({
    id: "dal-and-rice",
    cuisine: "Indian",
    protein: "legume",
    minutes: 28,
    ingredients: [ingredient("red-lentils"), ingredient("rice")],
  }),
  recipe({
    id: "bibimbap",
    cuisine: "Korean",
    protein: "beef",
    minutes: 30,
    ingredients: [ingredient("beef-mince", ["beef", "meat"]), ingredient("egg", ["egg"])],
  }),
  recipe({
    id: "slow-cooker-chilli",
    cuisine: "Mexican",
    protein: "beef",
    minutes: 40,
    equipment: ["slow_cooker"],
    ingredients: [ingredient("beef-mince", ["beef", "meat"]), ingredient("kidney-beans")],
  }),
  recipe({
    id: "char-siu-pork",
    cuisine: "Chinese",
    protein: "pork",
    minutes: 30,
    ingredients: [ingredient("pork-fillet", ["pork", "meat"])],
  }),
  recipe({
    id: "veg-soup",
    cuisine: "Vietnamese",
    protein: "vegetable",
    minutes: 30,
    ingredients: [ingredient("carrot"), ingredient("cabbage")],
  }),
];

export const TEST_FAMILY: PlannerInput = {
  weekOf: day("2026-12-21"),
  household: {
    cuisines: ["Chinese", "Italian", "Mexican"],
    equipment: ["oven", "microwave", "rice_cooker", "blender", "wok", "steamer"],
    weeklyBudget: 250,
    dinners: {
      mon: { kind: "cook", maxMinutes: 30 },
      tue: { kind: "cook", maxMinutes: 15 },
      wed: { kind: "cook", maxMinutes: 30 },
      thu: { kind: "leftovers" },
      fri: { kind: "cook", maxMinutes: 45 },
      sat: { kind: "cook", maxMinutes: 60 },
      sun: { kind: "cook", maxMinutes: 60 },
    },
  },
  members: [
    { id: "alex", name: "Alex", portionFactor: 1, usuallyCooks: true },
    { id: "sam", name: "Sam", portionFactor: 1, usuallyCooks: false },
    { id: "mia", name: "Mia", portionFactor: 0.75, usuallyCooks: false },
    { id: "leo", name: "Leo", portionFactor: 0.5, usuallyCooks: false },
  ],
  rules: [
    {
      id: "rule-peanut",
      memberId: "leo",
      strength: "hard",
      target: { kind: "tag", tag: "peanut" },
      label: "peanut",
    },
    {
      id: "rule-pork",
      memberId: null,
      strength: "hard",
      target: { kind: "tag", tag: "pork" },
      label: "pork",
    },
  ],
  events: [{ kind: "away", date: day("2026-12-22"), memberId: "sam" }],
  recipes: CATALOGUE,
  pantry: [],
  checkIn: { requests: "", budget: null },
  draft: {},
  leftOpen: [],
};
