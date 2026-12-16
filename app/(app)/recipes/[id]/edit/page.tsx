import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page";
import { RecipeForm } from "@/components/recipes/recipe-form";
import { requireMember } from "@/lib/data/access";
import { listCuisines } from "@/lib/data/household";
import { getRecipe, listIngredientOptions } from "@/lib/data/recipes";

export const metadata: Metadata = { title: "Edit recipe" };

export default async function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  const access = await requireMember();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    notFound();
  }
  const [recipe, ingredients, cuisines] = await Promise.all([
    getRecipe(access, id),
    listIngredientOptions(access),
    listCuisines(),
  ]);
  if (recipe === null || !recipe.mine) {
    notFound();
  }
  return (
    <>
      <PageHeader title={`Edit ${recipe.title}`} subtitle="Changes apply to your family's copy only." />
      <RecipeForm
        recipe={recipe}
        ingredients={ingredients}
        cuisines={cuisines.includes(recipe.cuisine) ? cuisines : [...cuisines, recipe.cuisine]}
      />
    </>
  );
}
