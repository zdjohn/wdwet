import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  AISLES,
  ALLERGEN_TAGS,
  BASE_UNITS,
  DIET_TAGS,
  MAIN_PROTEINS,
  STORES,
  type AllergenTag,
  type DietTag,
  type MainProtein,
} from "../../../lib/domain/food-tags.ts";
import { nameKey } from "../parse-line.ts";
import { field, isMember, isObject, Problems, unknownKeys } from "../read.ts";
import { MEASURES, type CatalogEntry, type Measure, type Unquantified } from "./types.ts";

export type Catalog = {
  readonly entries: readonly CatalogEntry[];
  readonly byKey: ReadonlyMap<string, CatalogEntry>;
};

export type CatalogModule = {
  readonly file: string;
  readonly exports: unknown;
};

export type CatalogResult =
  | { readonly kind: "ok"; readonly catalog: Catalog }
  | { readonly kind: "error"; readonly errors: readonly string[] };

const ENTRY_KEYS = new Set([
  "id",
  "name",
  "aliases",
  "aisle",
  "store",
  "unit",
  "packSize",
  "packLabel",
  "unitCost",
  "allergens",
  "diet",
  "protein",
  "gramsEach",
  "staple",
  "measures",
  "unquantified",
  "keep",
]);

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const MEAT_DIETS: readonly DietTag[] = ["pork", "beef", "lamb", "poultry"];

const PROTEIN_TAG: Record<MainProtein, AllergenTag | DietTag | null> = {
  chicken: "poultry",
  beef: "beef",
  pork: "pork",
  lamb: "lamb",
  fish: "fish",
  shellfish: "shellfish",
  egg: "egg",
  tofu: "soy",
  legume: null,
  vegetable: null,
};

const SKIPPED_FILES = new Set(["index.ts", "types.ts"]);

function optionalBoolean(
  source: object,
  key: string,
  where: string,
  problems: Problems,
): boolean | undefined {
  const value = field(source, key);
  if (value === undefined || typeof value === "boolean") {
    return value;
  }
  problems.add(`${where}: "${key}" must be a boolean`);
  return undefined;
}

function parseMeasures(
  source: object,
  where: string,
  problems: Problems,
): Partial<Record<Measure, number>> | undefined {
  const value = field(source, "measures");
  if (value === undefined) {
    return undefined;
  }
  if (!isObject(value)) {
    problems.add(`${where}: "measures" must be an object`);
    return undefined;
  }
  const measures: Partial<Record<Measure, number>> = {};
  for (const [key, raw] of Object.entries(value)) {
    const amount: unknown = raw;
    if (!isMember(MEASURES, key)) {
      problems.add(`${where}: measure "${key}" is not in [${MEASURES.join(", ")}]`);
    } else if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      problems.add(`${where}: measure "${key}" must be a positive number`);
    } else {
      measures[key] = amount;
    }
  }
  return measures;
}

function parseUnquantified(source: object, where: string, problems: Problems): Unquantified | undefined {
  const value = field(source, "unquantified");
  if (value === undefined) {
    return undefined;
  }
  if (!isObject(value)) {
    problems.add(`${where}: "unquantified" must be an object`);
    return undefined;
  }
  const qty = problems.number(value, "qty", `${where} unquantified`, (amount) => amount > 0, "above 0");
  const per = problems.member(value, "per", `${where} unquantified`, ["serve", "recipe"] as const);
  return per === null ? undefined : { qty, per };
}

function checkTagRules(entry: CatalogEntry, where: string, problems: Problems): void {
  const tags: readonly (AllergenTag | DietTag)[] = [...entry.allergens, ...entry.diet];
  if (MEAT_DIETS.some((diet) => entry.diet.includes(diet)) && !entry.diet.includes("meat")) {
    problems.add(`${where}: a pork, beef, lamb or poultry product must also carry "meat"`);
  }
  if (entry.protein !== undefined) {
    const required = PROTEIN_TAG[entry.protein];
    if (required !== null && !tags.includes(required)) {
      problems.add(`${where}: protein "${entry.protein}" requires the "${required}" tag`);
    }
    if (entry.unit === "each" && entry.gramsEach === undefined) {
      problems.add(`${where}: a protein counted in "each" needs "gramsEach" to be weighed`);
    }
  }
}

function parseEntry(raw: unknown, where: string, problems: Problems): CatalogEntry | null {
  if (!isObject(raw)) {
    problems.add(`${where}: entry must be an object`);
    return null;
  }
  const before = problems.list.length;
  for (const key of unknownKeys(raw, ENTRY_KEYS)) {
    problems.add(`${where}: unknown field "${key}"`);
  }
  const id = problems.string(raw, "id", where);
  const label = `${where} ${id}`;
  if (id.length > 0 && !ID_PATTERN.test(id)) {
    problems.add(`${label}: id must be kebab-case`);
  }
  const aisle = problems.member(raw, "aisle", label, AISLES);
  const store = problems.member(raw, "store", label, STORES);
  const unit = problems.member(raw, "unit", label, BASE_UNITS);
  const proteinValue = field(raw, "protein");
  const protein =
    proteinValue === undefined
      ? undefined
      : (problems.member(raw, "protein", label, MAIN_PROTEINS) ?? undefined);
  const gramsEachValue = field(raw, "gramsEach");
  const entry = {
    id,
    name: problems.string(raw, "name", label),
    aliases: problems.stringArray(raw, "aliases", label),
    packSize: problems.number(raw, "packSize", label, (value) => value > 0, "above 0"),
    packLabel: problems.string(raw, "packLabel", label),
    unitCost: problems.number(raw, "unitCost", label, (value) => value >= 0, "of at least 0"),
    allergens: problems.members(raw, "allergens", label, ALLERGEN_TAGS),
    diet: problems.members(raw, "diet", label, DIET_TAGS),
    gramsEach:
      gramsEachValue === undefined
        ? undefined
        : problems.number(raw, "gramsEach", label, (value) => value > 0, "above 0"),
    staple: optionalBoolean(raw, "staple", label, problems),
    keep: optionalBoolean(raw, "keep", label, problems),
    measures: parseMeasures(raw, label, problems),
    unquantified: parseUnquantified(raw, label, problems),
  };
  if (aisle === null || store === null || unit === null || problems.list.length > before) {
    return null;
  }
  const parsed: CatalogEntry = { ...entry, aisle, store, unit, protein };
  checkTagRules(parsed, label, problems);
  return problems.list.length > before ? null : parsed;
}

export function buildCatalog(modules: readonly CatalogModule[]): CatalogResult {
  const problems = new Problems();
  const entries: CatalogEntry[] = [];
  const owners = new Map<string, string>();
  const byKey = new Map<string, CatalogEntry>();
  const names = new Map<string, string>();
  for (const source of modules) {
    const list = isObject(source.exports) ? field(source.exports, "entries") : undefined;
    if (!Array.isArray(list)) {
      problems.add(`${source.file}: must export "entries" as an array`);
      continue;
    }
    list.forEach((raw: unknown, index) => {
      const entry = parseEntry(raw, `${source.file}[${index}]`, problems);
      if (entry === null) {
        return;
      }
      const where = `${source.file} ${entry.id}`;
      const previousOwner = owners.get(entry.id);
      if (previousOwner !== undefined) {
        problems.add(`${where}: duplicate id, also in ${previousOwner}`);
        return;
      }
      owners.set(entry.id, source.file);
      const nameOwner = names.get(entry.name.toLowerCase());
      if (nameOwner !== undefined) {
        problems.add(`${where}: duplicate name "${entry.name}", also used by ${nameOwner}`);
      }
      names.set(entry.name.toLowerCase(), entry.id);
      const keys = new Set([entry.name, ...entry.aliases].map(nameKey));
      for (const key of keys) {
        const other = byKey.get(key);
        if (other !== undefined) {
          problems.add(`${where}: alias "${key}" is already used by ${other.id}`);
        } else {
          byKey.set(key, entry);
        }
      }
      entries.push(entry);
    });
  }
  if (problems.list.length > 0) {
    return { kind: "error", errors: problems.list };
  }
  const sorted = [...entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { kind: "ok", catalog: { entries: sorted, byKey } };
}

export async function loadCatalog(
  directory: string = fileURLToPath(new URL(".", import.meta.url)),
): Promise<CatalogResult> {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !SKIPPED_FILES.has(file))
    .sort();
  const modules: CatalogModule[] = [];
  for (const file of files) {
    const exports: unknown = await import(pathToFileURL(path.join(directory, file)).href);
    modules.push({ file, exports });
  }
  return buildCatalog(modules);
}
