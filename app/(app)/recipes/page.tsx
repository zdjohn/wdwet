import type { Metadata } from "next";
import Link from "next/link";
import { Chip, PageHeader } from "@/components/page";
import { BringBackButton } from "@/components/recipes/recipe-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireMember } from "@/lib/data/access";
import { listRecipes, type RecipeFilter } from "@/lib/data/recipes";

export const metadata: Metadata = { title: "Recipes" };

const MEAL_LABELS = { dinner: "Dinner", breakfast: "Breakfast", school_lunch: "School lunch" } as const;

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parseFilter(params: Record<string, string | string[] | undefined>): RecipeFilter {
  const meal = first(params.meal);
  const show = first(params.show);
  return {
    query: first(params.q).trim().slice(0, 60),
    mealType: meal === "breakfast" || meal === "school_lunch" || meal === "all" ? meal : "dinner",
    show: show === "mine" || show === "not-again" ? show : "all",
  };
}

export default async function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  const access = await requireMember();
  const filter = parseFilter(await searchParams);
  const recipes = await listRecipes(access, filter);
  return (
    <>
      <PageHeader
        title="Recipes"
        subtitle="Shared recipes everyone can use, plus your family's own."
        aside={
          <Link
            href="/recipes/new"
            className="flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground no-underline"
          >
            + Add a recipe
          </Link>
        }
      />
      <form method="get" role="search" aria-label="Find recipes" className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-44 flex-2 flex-col gap-1.5 text-sm text-muted-foreground">
          Search by name
          <Input name="q" defaultValue={filter.query} autoComplete="off" />
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Meal
          <NativeSelect name="meal" defaultValue={filter.mealType}>
            <NativeSelectOption value="dinner">Dinner</NativeSelectOption>
            <NativeSelectOption value="breakfast">Breakfast</NativeSelectOption>
            <NativeSelectOption value="school_lunch">School lunch</NativeSelectOption>
            <NativeSelectOption value="all">All meals</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-sm text-muted-foreground">
          Show
          <NativeSelect name="show" defaultValue={filter.show}>
            <NativeSelectOption value="all">Everything</NativeSelectOption>
            <NativeSelectOption value="mine">Our own recipes</NativeSelectOption>
            <NativeSelectOption value="not-again">Marked Not again</NativeSelectOption>
          </NativeSelect>
        </label>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <p className="text-sm text-muted-foreground" data-testid="recipe-count">
        {recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {recipes.map((recipe) => (
          <li
            key={recipe.id}
            data-testid="recipe-card"
            className="flex flex-col gap-2 rounded-2xl border bg-card p-4"
          >
            <Link href={`/recipes/${recipe.id}`} className="text-lg font-semibold text-foreground">
              {recipe.title}
            </Link>
            <div className="text-sm text-muted-foreground">
              {recipe.cuisine} · {MEAL_LABELS[recipe.mealType]} · {recipe.minutes} min
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {recipe.mine ? <Chip tone="accent">Ours</Chip> : null}
              {recipe.inRotation ? <Chip tone="highlight">In rotation</Chip> : null}
              {recipe.notAgain ? (
                <>
                  <Chip tone="warning">Not again</Chip>
                  <BringBackButton id={recipe.id} title={recipe.title} />
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
