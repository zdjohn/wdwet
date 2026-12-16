import type { Metadata } from "next";
import { PageHeader } from "@/components/page";
import { RecipeForm } from "@/components/recipes/recipe-form";
import { requireMember } from "@/lib/data/access";
import { listCuisines } from "@/lib/data/household";
import { listIngredientOptions } from "@/lib/data/recipes";

export const metadata: Metadata = { title: "Add a recipe" };

export default async function NewRecipePage() {
  const access = await requireMember();
  const [ingredients, cuisines] = await Promise.all([listIngredientOptions(access), listCuisines()]);
  return (
    <>
      <PageHeader
        title="Add a recipe"
        subtitle="Only your family sees it. The planner can use it straight away."
      />
      <RecipeForm recipe={null} ingredients={ingredients} cuisines={cuisines} />
    </>
  );
}
