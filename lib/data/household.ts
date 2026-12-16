import "server-only";
import {
  done,
  getAccess,
  memberAccess,
  memberAccessCreatingHousehold,
  NOT_FOUND,
  OK,
  row,
  rows,
  UNAUTHORIZED,
  type MemberAccess,
  type WriteResult,
} from "@/lib/data/access";
import { today } from "@/lib/clock";
import { startOfWeek, WEEKDAYS, weekdayFromNumber, weekdayNumber, type Weekday } from "@/lib/dates";
import { DEFAULT_EQUIPMENT, type Equipment, type Store } from "@/lib/domain/food-tags";
import {
  defaultPortionFactor,
  resolveRuleTargets,
  ruleCoverage,
  uncoveredTags,
  widenedTargets,
  type ResolvedTarget,
} from "@/lib/domain/rules";
import { DEFAULT_DINNERS, type DinnerSetting } from "@/lib/domain/dinner";
import {
  RULE_KIND_LABELS,
  type MemberInput,
  type RuleInput,
  type RuleKind,
  type SettingsInput,
} from "@/lib/domain/schemas";

export type MemberView = {
  readonly id: string;
  readonly name: string;
  readonly age: number | null;
  readonly portionFactor: number;
  readonly kidsVersion: boolean;
  readonly usuallyCooks: boolean;
};

export type RuleView = {
  readonly id: string;
  readonly memberName: string | null;
  readonly kind: RuleKind;
  readonly label: string;
  readonly isHard: boolean;
  readonly alsoBlocks: readonly string[];
};

export type HouseholdProfile = {
  readonly name: string;
  readonly weeklyBudget: number | null;
  readonly cuisines: readonly string[];
  readonly equipment: readonly string[];
  readonly stores: readonly string[];
  readonly shopDay: number;
  readonly weekendPrep: boolean;
  readonly setupComplete: boolean;
  readonly dinners: Readonly<Record<Weekday, DinnerSetting>>;
  readonly members: readonly MemberView[];
  readonly rules: readonly RuleView[];
};

const EMPTY_PROFILE: HouseholdProfile = {
  name: "Our family",
  weeklyBudget: null,
  cuisines: [],
  equipment: DEFAULT_EQUIPMENT,
  stores: ["supermarket"],
  shopDay: 6,
  weekendPrep: true,
  setupComplete: false,
  dinners: DEFAULT_DINNERS,
  members: [],
  rules: [],
};

export async function getHouseholdProfile(): Promise<HouseholdProfile | null> {
  const access = await getAccess();
  if (access.kind === "anonymous") {
    return null;
  }
  if (access.kind === "no_household") {
    return EMPTY_PROFILE;
  }
  const { db, householdId } = access;
  const [householdResult, settingsResult, membersResult, rulesResult, currentDay] = await Promise.all([
    db
      .from("households")
      .select("name, weekly_budget, cuisines, equipment, stores, shop_day, weekend_prep, setup_completed_at")
      .eq("id", householdId)
      .single(),
    db.from("dinner_settings").select("weekday, mode, max_minutes").eq("household_id", householdId),
    db
      .from("members")
      .select("id, name, birth_year, portion_factor, kids_version, usually_cooks")
      .eq("household_id", householdId)
      .order("created_at")
      .order("name"),
    db
      .from("dietary_rules")
      .select("id, kind, label, is_hard, members(name), ingredients(allergen_tags, diet_tags)")
      .eq("household_id", householdId)
      .order("created_at"),
    today(),
  ]);
  const household = row("load household", householdResult);
  const currentYear = Number(currentDay.slice(0, 4));

  const dinners: Record<Weekday, DinnerSetting> = { ...DEFAULT_DINNERS };
  for (const setting of rows("load dinner settings", settingsResult)) {
    dinners[weekdayFromNumber(setting.weekday)] =
      setting.mode === "cook" && setting.max_minutes !== null
        ? { kind: "cook", maxMinutes: setting.max_minutes }
        : { kind: "leftovers" };
  }

  const setupComplete = household.setup_completed_at !== null;
  return {
    name: household.name,
    weeklyBudget: setupComplete ? household.weekly_budget : null,
    cuisines: household.cuisines,
    equipment: household.equipment,
    stores: household.stores,
    shopDay: household.shop_day,
    weekendPrep: household.weekend_prep,
    setupComplete,
    dinners,
    members: rows("load members", membersResult).map((member) => ({
      id: member.id,
      name: member.name,
      age: member.birth_year === null ? null : currentYear - member.birth_year,
      portionFactor: member.portion_factor,
      kidsVersion: member.kids_version,
      usuallyCooks: member.usually_cooks,
    })),
    rules: rows("load rules", rulesResult).map((rule) => ({
      id: rule.id,
      memberName: rule.members?.name ?? null,
      kind: rule.kind,
      label: rule.label,
      isHard: rule.is_hard,
      alsoBlocks: ruleCoverage(rule).map((tag) => tag.replace("_", " ")),
    })),
  };
}

async function memberColumns(input: MemberInput) {
  const currentYear = Number((await today()).slice(0, 4));
  return {
    name: input.name,
    birth_year: input.age === undefined ? null : currentYear - input.age,
    portion_factor: input.portionFactor ?? defaultPortionFactor(input.age),
    kids_version: input.kidsVersion,
    usually_cooks: input.usuallyCooks,
  };
}

export async function addMember(input: MemberInput): Promise<WriteResult> {
  const access = await memberAccessCreatingHousehold();
  if (access === null) {
    return UNAUTHORIZED;
  }
  done(
    "add member",
    await access.db
      .from("members")
      .insert({ household_id: access.householdId, ...(await memberColumns(input)) }),
  );
  return OK;
}

export async function updateMember(id: string, input: MemberInput): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const updated = rows(
    "update member",
    await access.db
      .from("members")
      .update(await memberColumns(input))
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return updated.length === 0 ? NOT_FOUND : OK;
}

export async function removeMember(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const removed = rows(
    "remove member",
    await access.db.from("members").delete().eq("id", id).eq("household_id", access.householdId).select("id"),
  );
  return removed.length === 0 ? NOT_FOUND : OK;
}

export async function reopenLockedPlans(
  access: MemberAccess,
  options: { readonly recipeId?: string } = {},
): Promise<void> {
  const { db, householdId } = access;
  const thisWeek = startOfWeek(await today());
  const plans = rows(
    "find locked plans",
    await db
      .from("weekly_plans")
      .select("id, planned_meals(recipe_id)")
      .eq("household_id", householdId)
      .eq("status", "locked")
      .gte("week_start", thisWeek),
  );
  const ids = plans
    .filter(
      (plan) =>
        options.recipeId === undefined ||
        plan.planned_meals.some((meal) => meal.recipe_id === options.recipeId),
    )
    .map((plan) => plan.id);
  if (ids.length > 0) {
    done("reopen plans", await db.from("weekly_plans").update({ status: "draft" }).in("id", ids));
  }
}

export async function addRule(input: RuleInput): Promise<WriteResult> {
  const access = await memberAccessCreatingHousehold();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;
  const ingredients = rows(
    "load ingredients",
    await db.from("ingredients").select("id, name, allergen_tags, diet_tags"),
  );
  const lookup = resolveRuleTargets(input.food, ingredients);
  if (lookup.kind === "unknown") {
    return {
      kind: "rejected",
      field: "food",
      message: "We don't know that food yet. Try a simpler word, like peanut, gluten or pork.",
    };
  }
  const memberId = input.who === "everyone" ? null : input.who;
  if (memberId !== null) {
    const member = row(
      "check member",
      await db.from("members").select("id").eq("id", memberId).eq("household_id", householdId).maybeSingle(),
    );
    if (member === null) {
      return { kind: "rejected", field: "who", message: "Pick someone in your family." };
    }
  }

  const isHard = input.kind !== "dislike";
  let changed = 0;
  const widened: string[] = [];
  const shadowedBy: RuleKind[] = [];
  const queue: ResolvedTarget[] = [...lookup.targets];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const { target, label } = next;
    let existing = db.from("dietary_rules").select("id, kind, is_hard").eq("household_id", householdId);
    existing = memberId === null ? existing.is("member_id", null) : existing.eq("member_id", memberId);
    existing =
      target.kind === "tag"
        ? existing.eq("tag", target.tag)
        : existing.eq("ingredient_id", target.ingredientId);
    const current = row("find rule", await existing.maybeSingle());
    if (current === null) {
      const inserted = await db.from("dietary_rules").insert({
        household_id: householdId,
        member_id: memberId,
        kind: input.kind,
        tag: target.kind === "tag" ? target.tag : null,
        ingredient_id: target.kind === "ingredient" ? target.ingredientId : null,
        label,
        is_hard: isHard,
      });
      if (inserted.error?.code === "23505") {
        continue;
      }
      done("add rule", inserted);
      changed += 1;
    } else if (isHard && !current.is_hard) {
      done(
        "strengthen rule",
        await db.from("dietary_rules").update({ kind: input.kind, is_hard: true }).eq("id", current.id),
      );
      changed += 1;
    } else if (isHard && target.kind === "ingredient" && current.kind !== input.kind) {
      const ingredient = ingredients.find((candidate) => candidate.id === target.ingredientId);
      const extra = ingredient === undefined ? [] : widenedTargets(input.kind, current.kind, ingredient);
      queue.push(...extra);
      widened.push(...extra.map((entry) => entry.label));
      shadowedBy.push(current.kind);
    }
  }
  if (changed === 0) {
    const [kind] = shadowedBy;
    return {
      kind: "rejected",
      field: "food",
      message:
        kind === undefined
          ? "That rule is already on the list."
          : `That food is already blocked by a "${RULE_KIND_LABELS[kind]}" rule, and this rule would block nothing more.`,
    };
  }
  if (isHard) {
    await reopenLockedPlans(access);
  }
  if (widened.length > 0) {
    return { kind: "ok", note: `Rule added. This now also blocks anything with ${widened.join(", ")}.` };
  }
  const [only] = lookup.targets;
  const onlyIngredientId = only.target.kind === "ingredient" ? only.target.ingredientId : null;
  const ingredient = ingredients.find((candidate) => candidate.id === onlyIngredientId);
  const left = isHard && ingredient !== undefined ? uncoveredTags(input.kind, ingredient) : [];
  if (ingredient !== undefined && left.length > 0) {
    const names = left.map((tag) => tag.replace("_", " ")).join(" or ");
    const covered = ruleCoverage({ kind: input.kind, is_hard: isHard, ingredients: ingredient }).map((tag) =>
      tag.replace("_", " "),
    );
    const scope =
      covered.length === 0 ? `${only.label} only` : `${only.label} and anything with ${covered.join(", ")}`;
    return { kind: "ok", note: `Rule added. This blocks ${scope}. Add ${names} to block all ${names}.` };
  }
  return OK;
}

export async function removeRule(id: string): Promise<WriteResult> {
  const access = await memberAccess();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const removed = rows(
    "remove rule",
    await access.db
      .from("dietary_rules")
      .delete()
      .eq("id", id)
      .eq("household_id", access.householdId)
      .select("id"),
  );
  return removed.length === 0 ? NOT_FOUND : OK;
}

export async function saveSettings(
  input: SettingsInput,
  options: { readonly completeSetup: boolean },
): Promise<WriteResult> {
  const access = await memberAccessCreatingHousehold();
  if (access === null) {
    return UNAUTHORIZED;
  }
  const { db, householdId } = access;

  if (options.completeSetup) {
    const count = await db
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("household_id", householdId);
    done("count members", count);
    if ((count.count ?? 0) === 0) {
      return {
        kind: "rejected",
        field: "members",
        message: "Add at least one person before building a plan.",
      };
    }
  }

  done(
    "save dinner settings",
    await db.from("dinner_settings").upsert(
      WEEKDAYS.map((weekday) => {
        const option = input.dinners[weekday];
        return {
          household_id: householdId,
          weekday: weekdayNumber(weekday),
          mode: option === "leftovers" ? ("leftovers" as const) : ("cook" as const),
          max_minutes: option === "leftovers" ? null : Number(option),
        };
      }),
    ),
  );

  const stores: Store[] = input.stores;
  const equipment: Equipment[] | undefined = input.equipment;
  done(
    "save household",
    await db
      .from("households")
      .update({
        ...(input.householdName === undefined ? {} : { name: input.householdName }),
        ...(equipment === undefined ? {} : { equipment }),
        weekly_budget: input.weeklyBudget,
        shop_day: input.shopDay,
        stores,
        cuisines: input.cuisines,
        weekend_prep: input.weekendPrep,
        ...(options.completeSetup ? { setup_completed_at: new Date().toISOString() } : {}),
      })
      .eq("id", householdId),
  );
  return OK;
}

export async function listCuisines(): Promise<string[]> {
  const access = await getAccess();
  if (access.kind === "anonymous") {
    return [];
  }
  const recipes = rows(
    "load cuisines",
    await access.db
      .from("recipes")
      .select("cuisine")
      .eq("meal_type", "dinner")
      .is("owner_household_id", null),
  );
  return [...new Set(recipes.map((recipe) => recipe.cuisine))].sort();
}
