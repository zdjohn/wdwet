import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Chip, PageHeader, Panel } from "@/components/page";
import { CopyRecipeButton } from "@/components/recipes/recipe-buttons";
import { requireMember } from "@/lib/data/access";
import { getRecipe } from "@/lib/data/recipes";

export const metadata: Metadata = { title: "Recipe" };

export default async function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  const access = await requireMember();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    notFound();
  }
  const recipe = await getRecipe(access, id);
  if (recipe === null) {
    notFound();
  }
  const flagged = [...new Set(recipe.ingredients.flatMap((item) => item.tags))].sort();
  return (
    <>
      <PageHeader
        eyebrow={`${recipe.cuisine} · serves ${recipe.servings}`}
        title={recipe.title}
        subtitle={`${recipe.prepMin} min prep · ${recipe.cookMin} min cook`}
        aside={
          recipe.mine ? (
            <Link
              href={`/recipes/${recipe.id}/edit`}
              className="flex min-h-11 items-center rounded-lg border border-input bg-card px-4 font-medium text-foreground no-underline"
            >
              Edit recipe
            </Link>
          ) : (
            <CopyRecipeButton id={recipe.id} />
          )
        }
      />
      <div className="flex flex-wrap gap-2">
        {recipe.mine ? (
          <Chip tone="accent">{recipe.isCopy ? "Our copy" : "Our recipe"}</Chip>
        ) : (
          <Chip>Shared recipe</Chip>
        )}
        {recipe.notAgain ? <Chip tone="warning">Not again</Chip> : null}
        {flagged.map((tag) => (
          <Chip key={tag} tone="warning">
            Contains {tag.replaceAll("_", " ")}
          </Chip>
        ))}
      </div>
      <Panel title="Ingredients">
        <ul className="flex flex-col gap-1.5">
          {recipe.ingredients.map((item) => (
            <li key={item.ingredientId} data-testid="recipe-ingredient">
              {item.display}
              <span className="text-sm text-muted-foreground">
                {" "}
                · {item.role === "alternative" ? `or ${item.name.toLowerCase()}` : item.name}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Method">
        <p className="whitespace-pre-line">
          {recipe.method === "" ? "No method written yet." : recipe.method}
        </p>
      </Panel>
    </>
  );
}
