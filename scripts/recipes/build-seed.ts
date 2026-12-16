import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalog } from "./catalog/index.ts";
import { METHOD_FOODS } from "./method-foods.ts";
import { importRecipes } from "./import.ts";
import { renderReport } from "./report.ts";
import { parseSourceFile, type RecipeSource, type SourceRecipe } from "./source.ts";
import { ingredientsSql, recipesSql } from "./sql.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

type Options = {
  readonly check: boolean;
  readonly source: string;
  readonly addedDir: string;
};

type Output = {
  readonly file: string;
  readonly content: string;
};

function parseArgs(
  argv: readonly string[],
): { readonly kind: "ok"; readonly options: Options } | { readonly kind: "error"; readonly message: string } {
  let check = false;
  let source = path.join(ROOT, "supabase/seed/source/notion-recipes.json");
  let addedDir = path.join(ROOT, "supabase/seed/source/added");
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = argv[index + 1];
    if (arg === "--check") {
      check = true;
    } else if ((arg === "--source" || arg === "--added") && value !== undefined) {
      if (arg === "--source") {
        source = path.resolve(value);
      } else {
        addedDir = path.resolve(value);
      }
      index += 1;
    } else {
      return {
        kind: "error",
        message: `unknown or incomplete argument "${arg ?? ""}". Usage: build-seed.ts [--check] [--source <file>] [--added <dir>]`,
      };
    }
  }
  return { kind: "ok", options: { check, source, addedDir } };
}

async function addedFiles(directory: string): Promise<string[]> {
  try {
    const names = await readdir(directory);
    return names
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name) => path.join(directory, name));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function readSource(
  file: string,
  source: RecipeSource,
): Promise<{ readonly recipes: readonly SourceRecipe[]; readonly errors: readonly string[] }> {
  const label = path.relative(ROOT, file);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    return { recipes: [], errors: [`${label}: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const parsed = parseSourceFile(raw, source, label);
  return parsed.kind === "ok"
    ? { recipes: parsed.recipes, errors: [] }
    : { recipes: [], errors: parsed.errors };
}

async function build(
  options: Options,
): Promise<
  | { readonly kind: "ok"; readonly outputs: readonly Output[]; readonly summary: string }
  | { readonly kind: "error"; readonly errors: readonly string[] }
> {
  const catalog = await loadCatalog();
  if (catalog.kind === "error") {
    return { kind: "error", errors: catalog.errors.map((error) => `catalog: ${error}`) };
  }
  const reads = [await readSource(options.source, "notion")];
  for (const file of await addedFiles(options.addedDir)) {
    reads.push(await readSource(file, "added"));
  }
  const sourceErrors = reads.flatMap((read) => read.errors);
  if (sourceErrors.length > 0) {
    return { kind: "error", errors: sourceErrors };
  }
  const result = importRecipes(
    reads.flatMap((read) => read.recipes),
    catalog.catalog,
    METHOD_FOODS,
  );
  if (result.kind === "error") {
    return {
      kind: "error",
      errors: result.errors.map(
        (error) => `recipe "${error.recipe}", line "${error.line}": ${error.message}`,
      ),
    };
  }
  const report = renderReport({
    catalog: catalog.catalog.entries,
    seeded: result.ingredients,
    recipes: result.recipes,
    rows: result.recipeIngredients,
    stats: result.stats,
  });
  const alternatives = result.recipeIngredients.filter((row) => row.role === "alternative").length;
  return {
    kind: "ok",
    outputs: [
      { file: "supabase/seed/10_ingredients.sql", content: ingredientsSql(result.ingredients) },
      { file: "supabase/seed/20_recipes.sql", content: recipesSql(result.recipes, result.recipeIngredients) },
      { file: "docs/build/recipe-import-report.md", content: report },
    ],
    summary: `${result.recipes.length} recipes, ${result.stats.linesParsed} lines, ${result.ingredients.length} ingredients, ${result.recipeIngredients.length} recipe_ingredients rows (${alternatives} alternatives), ${result.stats.ignored.length} ignored parts`,
  };
}

async function readOrEmpty(file: string): Promise<string> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return "";
  }
}

async function main(argv: readonly string[]): Promise<number> {
  const args = parseArgs(argv);
  if (args.kind === "error") {
    console.error(args.message);
    return 2;
  }
  const built = await build(args.options);
  if (built.kind === "error") {
    for (const error of built.errors) {
      console.error(error);
    }
    console.error(`recipe import failed with ${built.errors.length} error(s)`);
    return 1;
  }
  if (args.options.check) {
    const stale: string[] = [];
    for (const output of built.outputs) {
      if ((await readOrEmpty(path.join(ROOT, output.file))) !== output.content) {
        stale.push(output.file);
      }
    }
    if (stale.length > 0) {
      console.error(`stale: ${stale.join(", ")}. Run node scripts/recipes/build-seed.ts`);
      return 1;
    }
    console.log(`recipe seed is up to date: ${built.summary}`);
    return 0;
  }
  for (const output of built.outputs) {
    await writeFile(path.join(ROOT, output.file), output.content);
  }
  console.log(`wrote ${built.outputs.map((output) => output.file).join(", ")}: ${built.summary}`);
  return 0;
}

process.exitCode = await main(process.argv.slice(2));
