import { describe, expect, it } from "vitest";
import { buildCatalog, loadCatalog, type Catalog } from "./catalog/index.ts";
import { importRecipes, stableUuid, type SeedRecipeIngredient } from "./import.ts";
import type { SourceRecipe } from "./source.ts";

const loaded = await loadCatalog();
if (loaded.kind !== "ok") {
  throw new Error(loaded.errors.join("\n"));
}
const catalog: Catalog = loaded.catalog;

function recipe(ingredients: readonly string[], overrides: Partial<SourceRecipe> = {}): SourceRecipe {
  return {
    source: "notion",
    file: "test.json",
    title: "Test dinner",
    category: "Dinner",
    origins: ["Chinese"],
    totalMinutes: 30,
    split: null,
    serves: 4,
    tags: [],
    ingredients,
    method: "1. Cook.",
    sourceUrl: null,
    prepSteps: null,
    ...overrides,
  };
}

type RowView = { ingredient: string; role: string; qty?: number; unit?: string };

function rowsFor(ingredients: readonly string[], overrides: Partial<SourceRecipe> = {}): RowView[] {
  const result = importRecipes([recipe(ingredients, overrides)], catalog);
  if (result.kind !== "ok") {
    throw new Error(result.errors.map((error) => error.message).join("\n"));
  }
  return [...result.recipeIngredients]
    .sort((a, b) => a.position - b.position)
    .map((row: SeedRecipeIngredient) =>
      row.role === "primary"
        ? { ingredient: row.ingredientId, role: row.role, qty: row.qty, unit: row.unit }
        : { ingredient: row.ingredientId, role: row.role },
    );
}

describe("importRecipes line mapping", () => {
  it("converts teaspoons of a liquid to millilitres", () => {
    expect(rowsFor(["1/2 tsp sesame oil"])).toEqual([
      { ingredient: "sesame-oil", role: "primary", qty: 2.5, unit: "ml" },
    ]);
  });

  it("records the second option as an alternative without a quantity", () => {
    expect(rowsFor(["400 g pork ribs or chicken drumsticks"])).toEqual([
      { ingredient: "pork-ribs", role: "primary", qty: 400, unit: "g" },
      { ingredient: "chicken-drumsticks", role: "alternative" },
    ]);
  });

  it("shares a trailing noun across a slash", () => {
    expect(rowsFor(["4 cups chicken/anchovy stock"])).toEqual([
      { ingredient: "chicken-stock", role: "primary", qty: 1000, unit: "ml" },
      { ingredient: "anchovy-stock", role: "alternative" },
    ]);
  });

  it("borrows a leading word for a bare second option", () => {
    expect(rowsFor(["200 g pork belly or shoulder, sliced"])).toEqual([
      { ingredient: "pork-belly", role: "primary", qty: 200, unit: "g" },
      { ingredient: "pork-shoulder", role: "alternative" },
    ]);
  });

  it("splits a sauce line into one row per ingredient", () => {
    expect(rowsFor(["Sauce: 3 tbsp oyster sauce, 1 tbsp soy, 1 tsp sugar, 1/2 cup water"])).toEqual([
      { ingredient: "oyster-sauce", role: "primary", qty: 45, unit: "ml" },
      { ingredient: "soy-sauce", role: "primary", qty: 15, unit: "ml" },
      { ingredient: "sugar", role: "primary", qty: 4, unit: "g" },
    ]);
  });

  it("adds repeated mentions together", () => {
    expect(rowsFor(["1 tbsp cornflour + 1 tbsp soy (marinade)", "Sauce: 2 tbsp soy"])).toEqual([
      { ingredient: "cornflour", role: "primary", qty: 8, unit: "g" },
      { ingredient: "soy-sauce", role: "primary", qty: 45, unit: "ml" },
    ]);
  });

  it("lets a primary mention replace an earlier alternative", () => {
    expect(rowsFor(["100 g pork or tofu", "200 g tofu"])).toEqual([
      { ingredient: "pork-shoulder", role: "primary", qty: 100, unit: "g" },
      { ingredient: "firm-tofu", role: "primary", qty: 200, unit: "g" },
    ]);
  });

  it("keeps a bracketed alternative even when a note precedes it", () => {
    expect(rowsFor(["200 g beef brisket or rump, thinly sliced (or mussels)"])).toEqual([
      { ingredient: "beef-brisket", role: "primary", qty: 200, unit: "g" },
      { ingredient: "beef-rump", role: "alternative" },
      { ingredient: "mussels", role: "alternative" },
    ]);
  });

  it("uses a bracketed weight over the count", () => {
    expect(rowsFor(["1 block firm tofu (400 g), cut into 4 slabs"])).toEqual([
      { ingredient: "firm-tofu", role: "primary", qty: 400, unit: "g" },
    ]);
  });

  it("reads a colour split across a plus sign as one ingredient", () => {
    expect(rowsFor(["1 green + 1 red capsicum"])).toEqual([
      { ingredient: "capsicum", role: "primary", qty: 400, unit: "g" },
    ]);
  });

  it("converts cups of cooked rice to raw grams", () => {
    expect(rowsFor(["2 cups cooked rice"])).toEqual([
      { ingredient: "jasmine-rice", role: "primary", qty: 130, unit: "g" },
    ]);
  });

  it("uses the per-serve default for a line without a quantity", () => {
    expect(rowsFor(["fried eggs"], { serves: 2 })).toEqual([
      { ingredient: "eggs", role: "primary", qty: 2, unit: "each" },
    ]);
    expect(rowsFor(["coriander"])).toEqual([
      { ingredient: "coriander", role: "primary", qty: 0.5, unit: "each" },
    ]);
  });

  it("reads a container measure as part of the name when the ingredient has no such measure", () => {
    expect(rowsFor(["1 small tin salmon (drained) or 100 g cooked salmon"])).toEqual([
      { ingredient: "canned-salmon", role: "primary", qty: 105, unit: "g" },
      { ingredient: "salmon", role: "alternative" },
    ]);
  });

  it("ignores water and reports it", () => {
    const result = importRecipes([recipe(["3 cups water + 1 tsp dashi powder"])], catalog);
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.stats.ignored).toEqual([
        {
          recipe: "Test dinner",
          line: "3 cups water + 1 tsp dashi powder",
          text: "water",
          reason: "water is not bought",
        },
      ]);
    }
  });
});

describe("importRecipes failures", () => {
  it("fails on an unknown ingredient and names the recipe and line", () => {
    const result = importRecipes(
      [recipe(["2 tbsp unicorn dust", "1 tsp soy"], { title: "Planted" })],
      catalog,
    );
    expect(result).toEqual({
      kind: "error",
      errors: [
        {
          recipe: "Planted",
          line: "2 tbsp unicorn dust",
          message: 'no catalog entry matches "unicorn dust"',
        },
      ],
    });
  });

  it("fails on a measure the ingredient cannot convert", () => {
    const result = importRecipes([recipe(["2 slices onion"])], catalog);
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.errors[0]?.message).toBe(
        '"2 slices onion" "onion" (base unit g) has no conversion for "slice"',
      );
    }
  });

  it("fails on a line with no quantity when the ingredient has no default", () => {
    const result = importRecipes([recipe(["fish sauce"])], catalog);
    expect(result.kind).toBe("error");
  });

  it("fails when every line is ignored", () => {
    const result = importRecipes([recipe(["2 cups water"])], catalog);
    expect(result).toEqual({
      kind: "error",
      errors: [{ recipe: "Test dinner", line: "", message: "recipe has no primary ingredient" }],
    });
  });
});

describe("importRecipes derived fields", () => {
  it("derives a stable id and the heaviest protein", () => {
    const result = importRecipes([recipe(["400 g chicken thigh", "2 eggs"])], catalog);
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.recipes[0]?.id).toBe(stableUuid("recipe:notion:Test dinner"));
      expect(result.recipes[0]?.mainProtein).toBe("chicken");
      expect(result.recipes[0]?.prepMin).toBe(10);
      expect(result.recipes[0]?.cookMin).toBe(20);
    }
  });

  it("costs primary non-staple rows by pack price", () => {
    const result = importRecipes([recipe(["500 g pork mince", "1 tsp salt"])], catalog);
    expect(result.kind === "ok" ? result.recipes[0]?.cost : null).toBe(7);
  });
});

describe("buildCatalog", () => {
  it("rejects duplicate aliases and tags outside the vocabulary", () => {
    const entry = {
      id: "test-item",
      name: "Test item",
      aliases: ["soy"],
      aisle: "Pantry",
      store: "supermarket",
      unit: "g",
      packSize: 1,
      packLabel: "each",
      unitCost: 1,
      allergens: ["nuts"],
      diet: [],
    };
    const result = buildCatalog([...[{ file: "a.ts", exports: { entries: [entry] } }]]);
    expect(result).toEqual({
      kind: "error",
      errors: [
        'a.ts[0] test-item: "allergens" value "nuts" is not in [peanut, tree_nut, sesame, soy, gluten, egg, dairy, fish, shellfish]',
      ],
    });
  });

  it("requires meat on pork products", () => {
    const entry = {
      id: "test-ham",
      name: "Test ham",
      aliases: [],
      aisle: "Fridge",
      store: "supermarket",
      unit: "g",
      packSize: 1,
      packLabel: "each",
      unitCost: 1,
      allergens: [],
      diet: ["pork"],
    };
    const result = buildCatalog([{ file: "b.ts", exports: { entries: [entry] } }]);
    expect(result).toEqual({
      kind: "error",
      errors: ['b.ts[0] test-ham: a pork, beef, lamb or poultry product must also carry "meat"'],
    });
  });
});

describe("foods a method names that no ingredient line covers", () => {
  const tunaBowl = recipe(["1 can tuna", "1 onion", "1 tbsp oil"], {
    title: "Tuna bowl",
    method: "1. Fry onion 2 min in butter/oil.\n2. Add the tuna.",
  });

  it("IR1-B2 refuses the import until a decision is recorded", () => {
    const result = importRecipes([tunaBowl], catalog);
    expect(result.kind).toBe("error");
    expect(result.kind === "error" && result.errors.map((error) => error.message).join("\n")).toContain(
      'the method names "butter"',
    );
  });

  it("IR1-B2 adds the food as an alternative, so a dairy rule sees it", () => {
    const result = importRecipes([tunaBowl], catalog, {
      "Tuna bowl": { butter: { contains: true, why: "fried in butter or oil" } },
    });
    expect(result.kind === "ok" && result.recipeIngredients).toContainEqual(
      expect.objectContaining({ ingredientId: "butter", role: "alternative" }),
    );
  });

  it("leaves it out when the decision says the word is not that food", () => {
    const result = importRecipes([tunaBowl], catalog, {
      "Tuna bowl": { butter: { contains: false, why: "test" } },
    });
    expect(result.kind).toBe("ok");
    expect(
      result.kind === "ok" && result.recipeIngredients.some((row) => row.ingredientId === "butter"),
    ).toBe(false);
  });

  it("IR2-B1 adds a food with no tag that only the method names", () => {
    const noodles = recipe(["200 g firm tofu", "2 chicken thighs"], {
      title: "Fried noodles",
      method: "1. Fry tofu until golden, then add chicken and garlic, 3 min.",
    });
    const result = importRecipes([noodles], catalog);
    expect(result.kind === "ok" && result.recipeIngredients).toContainEqual(
      expect.objectContaining({ ingredientId: "garlic", role: "alternative" }),
    );
    const refused = importRecipes([noodles], catalog, {
      "Fried noodles": { garlic: { contains: false, why: "test" } },
    });
    expect(refused.kind).toBe("ok");
    expect(refused.kind === "ok" && refused.recipeIngredients.map((row) => row.ingredientId)).not.toContain(
      "garlic",
    );
  });

  it("IR3-S1 a word inside another listed food's name does not cover the food", () => {
    const ids = (ingredients: readonly string[], method: string) => {
      const result = importRecipes([recipe(ingredients, { method })], catalog);
      return result.kind === "ok" ? result.recipeIngredients.map((row) => row.ingredientId) : [];
    };
    expect(ids(["500 g chicken thigh", "1 tbsp rice vinegar"], "1. Serve with rice.")).toContain(
      "jasmine-rice",
    );
    expect(ids(["500 g chicken thigh"], "1. Boil in salted water.")).toContain("salt");
    expect(ids(["500 g chicken thigh", "2 cups jasmine rice"], "1. Serve with rice.")).toHaveLength(2);
  });

  it("refuses a recorded decision the method no longer needs", () => {
    const result = importRecipes([recipe(["1 can tuna"])], catalog, {
      "Test dinner": { butter: { contains: true, why: "fried in butter or oil" } },
    });
    expect(result.kind).toBe("error");
  });

  it("does not flag a short name for an ingredient the recipe lists", () => {
    const result = importRecipes(
      [
        recipe(["300 g flat rice noodles", "6 cups chicken stock"], {
          method: "1. Cook noodles in the stock.",
        }),
      ],
      catalog,
    );
    expect(result.kind).toBe("ok");
  });
});
