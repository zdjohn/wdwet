import "server-only";
import {
  done,
  memberAccess,
  NOT_FOUND,
  OK,
  row,
  rows,
  UNAUTHORIZED,
  type MemberAccess,
  type WriteResult,
} from "@/lib/data/access";
import { reopenLockedPlans } from "@/lib/data/household";
import type { RecipeInput } from "@/lib/domain/schemas";

export type RecipeFilter = {
  readonly query: string;
  readonly mealType: "dinner" | "breakfast" | "school_lunch" | "all";
  readonly show: "all" | "mine" | "not-again";
};

export type RecipeCard = {
  readonly id: string;
  readonly title: string;
  readonly cuisine: string;
  readonly mealType: "dinner" | "breakfast" | "school_lunch";
  readonly minutes: number;
  readonly mine: boolean;
  readonly notAgain: boolean;
  readonly inRotation: boolean;
};

export async function listRecipes(access: MemberAccess, filter: RecipeFilter): Promise<RecipeCard[]> {
  const { db, householdId } = access;
  let query = db
    .from("recipes")
    .select("id, title, cuisine, meal_type, prep_min, cook_min, owner_household_id, copied_from")
    .order("title")
    .order("id");
  if (filter.mealType !== "all") {
    query = query.eq("meal_type", filter.mealType);
  }
  if (filter.query !== "") {
    query = query.ilike("title", `%${filter.query.replace(/[%_\\]/g, "\\$&")}%`);
  }
  if (filter.show === "mine") {
    query = query.eq("owner_household_id", householdId);
  }
  const [recipes, states] = await Promise.all([
    query,
    db.from("household_recipes").select("recipe_id, in_rotation, not_again").eq("household_id", householdId),
  ]);
  const stateBy = new Map(rows("load recipe states", states).map((state) => [state.recipe_id, state]));
  const stateOf = (recipe: { id: string; copied_from: string | null }) => ({
    notAgain:
      (stateBy.get(recipe.id)?.not_again ?? false) ||
      (recipe.copied_from !== null && (stateBy.get(recipe.copied_from)?.not_again ?? false)),
    inRotation:
      (stateBy.get(recipe.id)?.in_rotation ?? false) ||
      (recipe.copied_from !== null && (stateBy.get(recipe.copied_from)?.in_rotation ?? false)),
  });
  return rows("load recipes", recipes)
    .map((recipe) => ({
      id: recipe.id,
      title: recipe.title,
      cuisine: recipe.cuisine,
      mealType: recipe.meal_type,
      minutes: recipe.prep_min + recipe.cook_min,
      mine: recipe.owner_household_id !== null,
      ...stateOf(recipe),
    }))
    .filter((recipe) => filter.show !== "not-again" || recipe.notAgain);
}

export type RecipeDetail = {
  readonly id: string;
  readonly title: string;
  readonly cuisine: string;
  readonly mainProtein: string;
  readonly mealType: string;
  readonly prepMin: number;
  readonly cookMin: number;
  readonly servings: number;
  readonly method: string;
  readonly equipment: readonly string[];
  readonly mine: boolean;
  readonly isCopy: boolean;
  readonly notAgain: boolean;
  readonly ingredients: readonly {
    readonly ingredientId: string;
    readonly name: string;
    readonly qty: number | null;
    readonly unit: string | null;
    readonly display: string;
    readonly role: "primary" | "alternative";
    readonly tags: readonly string[];
  }[];
};

export async function getRecipe(access: MemberAccess, id: string): Promise<RecipeDetail | null> {
  const { db, householdId } = access;
  const [recipe, state] = await Promise.all([
    db
      .from("recipes")
      .select(
        "id, title, cuisine, main_protein, meal_type, prep_min, cook_min, servings, method, equipment, owner_household_id, copied_from, recipe_ingredients(ingredient_id, role, qty, unit, display, position, ingredients(name, allergen_tags, diet_tags))",
      )
      .eq("id", id)
      .maybeSingle(),
    db
      .from("household_recipes")
      .select("recipe_id, not_again")
      .eq("household_id", householdId)
      .eq("not_again", true),
  ]);
  const found = row("load recipe", recipe);
  if (found === null) {
    return null;
  }
  return {
    id: found.id,
    title: found.title,
    cuisine: found.cuisine,
    mainProtein: found.main_protein,
    mealType: found.meal_type,
    prepMin: found.prep_min,
    cookMin: found.cook_min,
    servings: found.servings,
    method: found.method,
    equipment: found.equipment,
    mine: found.owner_household_id === householdId,
    isCopy: found.copied_from !== null,
    notAgain: rows("load recipe state", state).some(
      (marked) => marked.recipe_id === found.id || marked.recipe_id === found.copied_from,
    ),
    ingredients: [...found.recipe_ingredients]
      .sort(
        (left, right) =>
          left.position - right.position || left.ingredient_id.localeCompare(right.ingredient_id),
      )
      .map((link) => ({
        ingredientId: link.ingredient_id,
        name: link.ingredients.name,
        qty: link.qty,
        unit: link.unit,
        display: link.display,
        role: link.role,
        tags: [...link.ingredients.allergen_tags, ...link.ingredients.diet_tags],
      })),
  };
}

export type IngredientOption = { readonly id: string; readonly name: string; readonly unit: string };

export async function listIngredientOptions(access: MemberAccess): Promise<IngredientOption[]> {
  return rows("load ingredients", await access.db.from("ingredients").select("id, name, unit").order("name"));
}

export type SaveRecipeResult = WriteResult | { readonly kind: "saved"; readonly id: string };

export async function saveRecipe(input: RecipeInput, existingId: string | null): Promise<SaveRecipeResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const wanted = [...new Set(input.ingredients.map((item) => item.ingredientId))];
  if (wanted.length !== input.ingredients.length) {
    return { kind: "rejected", field: "ingredients", message: "Each ingredient can only be listed once." };
  }
  const catalogue = rows(
    "load ingredients",
    await db.from("ingredients").select("id, name, unit, pack_size, unit_cost, is_staple").in("id", wanted),
  );
  const byId = new Map(catalogue.map((ingredient) => [ingredient.id, ingredient]));
  if (byId.size !== wanted.length) {
    return { kind: "rejected", field: "ingredients", message: "Pick every ingredient from the list." };
  }
  const cost = input.ingredients.reduce((sum, item) => {
    const ingredient = byId.get(item.ingredientId);
    return ingredient === undefined || ingredient.is_staple
      ? sum
      : sum + (item.qty / ingredient.pack_size) * ingredient.unit_cost;
  }, 0);
  const columns = {
    title: input.title,
    cuisine: input.cuisine,
    main_protein: input.mainProtein,
    prep_min: input.prepMin,
    cook_min: input.cookMin,
    servings: input.servings,
    method: input.method,
    equipment: input.equipment,
    cost: Math.round(cost * 100) / 100,
  };

  const isNew = existingId === null;
  let recipeId = existingId;
  if (recipeId === null) {
    const created = row(
      "create recipe",
      await db
        .from("recipes")
        .insert({ ...columns, owner_household_id: householdId, source: "family", meal_type: "dinner" })
        .select("id")
        .single(),
    );
    recipeId = created.id;
  } else {
    const updated = rows(
      "update recipe",
      await db
        .from("recipes")
        .update(columns)
        .eq("id", recipeId)
        .eq("owner_household_id", householdId)
        .select("id"),
    );
    if (updated.length === 0) {
      return NOT_FOUND;
    }
  }
  const saved = await db.from("recipe_ingredients").upsert(
    input.ingredients.map((item, index) => {
      const ingredient = byId.get(item.ingredientId);
      return {
        recipe_id: recipeId,
        ingredient_id: item.ingredientId,
        role: "primary" as const,
        qty: item.qty,
        unit: ingredient?.unit ?? "g",
        display:
          `${item.qty} ${ingredient?.unit ?? ""} ${ingredient?.name.toLowerCase() ?? item.ingredientId}`.replace(
            /\s+/g,
            " ",
          ),
        position: index,
      };
    }),
    { onConflict: "recipe_id,ingredient_id" },
  );
  if (saved.error !== null && isNew) {
    done("remove half-made recipe", await db.from("recipes").delete().eq("id", recipeId));
  }
  done("save ingredients", saved);
  done(
    "drop removed ingredients",
    await db
      .from("recipe_ingredients")
      .delete()
      .eq("recipe_id", recipeId)
      .eq("role", "primary")
      .not("ingredient_id", "in", `(${wanted.join(",")})`),
  );
  if (!isNew && input.dropAlternatives.length > 0) {
    done(
      "drop removed alternatives",
      await db
        .from("recipe_ingredients")
        .delete()
        .eq("recipe_id", recipeId)
        .eq("role", "alternative")
        .in("ingredient_id", input.dropAlternatives),
    );
  }
  if (!isNew) {
    await reopenLockedPlans(access, { recipeId });
  }
  return { kind: "saved", id: recipeId };
}

export async function copyRecipe(id: string): Promise<SaveRecipeResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const copyId = row(
    "copy recipe",
    await db.rpc("copy_recipe", { source_recipe: id, target_household: householdId }),
  );
  if (copyId === null) {
    return NOT_FOUND;
  }
  return { kind: "saved", id: copyId };
}

export async function bringBackRecipe(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const recipe = row(
    "find recipe to bring back",
    await access.db.from("recipes").select("id, copied_from").eq("id", id).maybeSingle(),
  );
  if (recipe === null) {
    return NOT_FOUND;
  }
  const family = recipe.copied_from === null ? [recipe.id] : [recipe.id, recipe.copied_from];
  const updated = rows(
    "bring recipe back",
    await access.db
      .from("household_recipes")
      .update({ not_again: false })
      .eq("household_id", access.householdId)
      .in("recipe_id", family)
      .select("recipe_id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}
