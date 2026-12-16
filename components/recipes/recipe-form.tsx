"use client";

import { useState } from "react";
import { saveRecipeAction } from "@/app/actions/recipes";
import { FieldError, FormMessage } from "@/components/form-feedback";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useFormAction } from "@/components/use-form-action";
import type { IngredientOption, RecipeDetail } from "@/lib/data/recipes";
import { EQUIPMENT, MAIN_PROTEINS } from "@/lib/domain/food-tags";
import { fieldError } from "@/lib/forms";

type Row = { readonly key: number; readonly ingredientId: string; readonly qty: string };

function startingRows(recipe: RecipeDetail | null): Row[] {
  const existing = (recipe?.ingredients ?? [])
    .filter((item) => item.role === "primary" && item.qty !== null)
    .map((item, index) => ({ key: index, ingredientId: item.ingredientId, qty: String(item.qty) }));
  const blanks = Array.from({ length: Math.max(3, 6 - existing.length) }, (_, index) => ({
    key: existing.length + index,
    ingredientId: "",
    qty: "",
  }));
  return [...existing, ...blanks];
}

export function RecipeForm({
  recipe,
  ingredients,
  cuisines,
}: {
  recipe: RecipeDetail | null;
  ingredients: readonly IngredientOption[];
  cuisines: readonly string[];
}) {
  const { state, pending, formProps } = useFormAction(saveRecipeAction);
  const [rows, setRows] = useState(() => startingRows(recipe));
  const alternatives = (recipe?.ingredients ?? []).filter((item) => item.role === "alternative");
  const unitOf = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient.unit]));
  const titleError = fieldError(state, "title");
  const ingredientsError = fieldError(state, "ingredients");
  const numberError =
    fieldError(state, "prepMin") ?? fieldError(state, "cookMin") ?? fieldError(state, "servings");

  return (
    <form {...formProps} className="flex flex-col gap-6">
      {recipe === null ? null : <input type="hidden" name="id" value={recipe.id} />}
      <Panel title="The basics">
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Recipe name
          <Input
            name="title"
            defaultValue={recipe?.title}
            autoComplete="off"
            aria-invalid={titleError !== undefined}
            aria-describedby={titleError === undefined ? undefined : "title-error"}
          />
          <FieldError id="title-error" message={titleError} />
        </label>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-40 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Cuisine
            <NativeSelect name="cuisine" defaultValue={recipe?.cuisine ?? cuisines[0]}>
              {cuisines.map((cuisine) => (
                <NativeSelectOption key={cuisine} value={cuisine}>
                  {cuisine}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Main protein
            <NativeSelect name="mainProtein" defaultValue={recipe?.mainProtein ?? "vegetable"}>
              {MAIN_PROTEINS.map((protein) => (
                <NativeSelectOption key={protein} value={protein}>
                  {protein}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Prep minutes
            <Input
              name="prepMin"
              inputMode="numeric"
              defaultValue={recipe?.prepMin ?? 10}
              autoComplete="off"
            />
          </label>
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Cook minutes
            <Input
              name="cookMin"
              inputMode="numeric"
              defaultValue={recipe?.cookMin ?? 20}
              autoComplete="off"
            />
          </label>
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
            Serves
            <Input
              name="servings"
              inputMode="decimal"
              defaultValue={recipe?.servings ?? 4}
              autoComplete="off"
            />
          </label>
        </div>
        <FieldError id="number-error" message={numberError} />
      </Panel>

      <Panel title="Ingredients" hint="Amounts are in each ingredient's own unit">
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <li key={row.key} className="flex flex-wrap items-end gap-3">
              <label className="flex min-w-48 flex-2 flex-col gap-1.5 text-sm text-muted-foreground">
                Ingredient {index + 1}
                <NativeSelect
                  name="ingredientId"
                  value={row.ingredientId}
                  onChange={(event) => {
                    const ingredientId = event.currentTarget.value;
                    setRows((current) =>
                      current.map((other) => (other.key === row.key ? { ...other, ingredientId } : other)),
                    );
                  }}
                >
                  <NativeSelectOption value="">Not used</NativeSelectOption>
                  {ingredients.map((ingredient) => (
                    <NativeSelectOption key={ingredient.id} value={ingredient.id}>
                      {ingredient.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
              <label className="flex w-32 flex-col gap-1.5 text-sm text-muted-foreground">
                Amount {index + 1} {row.ingredientId === "" ? "" : `(${unitOf.get(row.ingredientId) ?? ""})`}
                <Input
                  name="qty"
                  inputMode="decimal"
                  value={row.qty}
                  autoComplete="off"
                  onChange={(event) => {
                    const qty = event.currentTarget.value;
                    setRows((current) =>
                      current.map((other) => (other.key === row.key ? { ...other, qty } : other)),
                    );
                  }}
                />
              </label>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() =>
            setRows((current) => [
              ...current,
              { key: Math.max(...current.map((row) => row.key)) + 1, ingredientId: "", qty: "" },
            ])
          }
        >
          + Another ingredient
        </Button>
        <FieldError id="ingredients-error" message={ingredientsError} />
      </Panel>

      {alternatives.length === 0 ? null : (
        <Panel
          title="Can also be made with"
          hint="Food rules treat these as part of the recipe. Untick one you never use."
        >
          <ul className="flex flex-col gap-1">
            {alternatives.map((item) => (
              <li key={item.ingredientId} data-testid="alternative-row">
                <input type="hidden" name="shownAlternative" value={item.ingredientId} />
                <label className="flex min-h-11 items-center gap-2.5">
                  <input
                    type="checkbox"
                    name="keepAlternative"
                    value={item.ingredientId}
                    defaultChecked
                    className="size-5 accent-primary"
                  />
                  {item.name}
                </label>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Method and equipment">
        <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          Method
          <Textarea name="method" rows={6} defaultValue={recipe?.method} />
        </label>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1">
          <legend className="mb-1 text-sm text-muted-foreground">Needs</legend>
          {EQUIPMENT.map((item) => (
            <label key={item} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="equipment"
                value={item}
                defaultChecked={recipe?.equipment.includes(item)}
                className="size-5 accent-primary"
              />
              {item.replaceAll("_", " ")}
            </label>
          ))}
        </fieldset>
      </Panel>

      <div className="flex flex-wrap items-center justify-end gap-4">
        <FormMessage state={state} />
        <Button type="submit" size="lg" disabled={pending}>
          Save recipe
        </Button>
      </div>
    </form>
  );
}
