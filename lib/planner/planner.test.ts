import { describe, expect, it } from "vitest";
import { explainRecipe, findRuleConflicts, planWeek, swapNight } from "@/lib/planner";
import { requestWords } from "@/lib/planner/score";
import { CATALOGUE, day, ingredient, recipe, TEST_FAMILY } from "@/lib/planner/testing";
import type { Night, PlannerInput, WeekPlan } from "@/lib/planner/types";

const MON = day("2026-12-21");
const TUE = day("2026-12-22");
const WED = day("2026-12-23");
const THU = day("2026-12-24");
const SAT = day("2026-12-26");

const CONTAINS_PORK_OR_PEANUT = ["pork-ramen", "satay-noodles", "dumplings-pork-or-chicken", "char-siu-pork"];

const MINUTES: Record<string, number> = {
  "egg-fried-rice": 15,
  "tofu-stir-fry": 12,
  quesadillas: 15,
  "pork-ramen": 15,
  "satay-noodles": 14,
  "dumplings-pork-or-chicken": 15,
  "chicken-curry": 30,
  "beef-tacos": 25,
  "pasta-pomodoro": 20,
  "greek-chicken-tray": 45,
  "salmon-rice-bowl": 25,
  "lamb-kofta": 30,
  "beef-ragu": 60,
  "dal-and-rice": 28,
  bibimbap: 30,
  "slow-cooker-chilli": 40,
  "char-siu-pork": 30,
  "veg-soup": 30,
};

const CUISINE: Record<string, string> = {
  "egg-fried-rice": "Chinese",
  "tofu-stir-fry": "Japanese",
  quesadillas: "Mexican",
  "chicken-curry": "Indian",
  "beef-tacos": "Mexican",
  "pasta-pomodoro": "Italian",
  "greek-chicken-tray": "Mediterranean",
  "salmon-rice-bowl": "Japanese",
  "lamb-kofta": "Mediterranean",
  "beef-ragu": "Italian",
  "dal-and-rice": "Indian",
  bibimbap: "Korean",
  "veg-soup": "Vietnamese",
};

const LIMITS = [30, 15, 30, null, 45, 60, 60];

function cooked(plan: WeekPlan): Extract<Night, { kind: "cooked" }>[] {
  return plan.nights.filter((night) => night.kind === "cooked");
}

function recipeOn(plan: WeekPlan, date: string): string | null {
  const night = plan.nights.find((candidate) => candidate.slot.date === date);
  return night === undefined || night.kind === "unfilled" ? null : night.recipeId;
}

function withInput(patch: Partial<PlannerInput>): PlannerInput {
  return { ...TEST_FAMILY, ...patch };
}

describe("planWeek for the Test family", () => {
  const plan = planWeek(TEST_FAMILY);

  it("S3.2 builds 7 dinner slots, and Thursday is leftovers", () => {
    expect(plan.nights).toHaveLength(7);
    expect(plan.nights.map((night) => night.slot.date)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(plan.nights.map((night) => night.kind)).toEqual([
      "cooked",
      "cooked",
      "cooked",
      "leftovers",
      "cooked",
      "cooked",
      "cooked",
    ]);
    const thursday = plan.nights[3];
    expect(thursday.kind === "leftovers" && thursday.slot.sourceDate).toBe(WED);
    expect(recipeOn(plan, THU)).toBe(recipeOn(plan, WED));
  });

  it("S3.3 plans no recipe with an ingredient tagged peanut or pork, alternatives included", () => {
    const planned = plan.nights.map((night) => (night.kind === "unfilled" ? null : night.recipeId));
    for (const recipeId of CONTAINS_PORK_OR_PEANUT) {
      expect(planned).not.toContain(recipeId);
    }
  });

  it("S3.4 never plans a recipe that takes longer than the night allows", () => {
    plan.nights.forEach((night, index) => {
      const limit = LIMITS[index];
      if (night.kind === "cooked" && limit !== null && limit !== undefined) {
        expect(MINUTES[night.recipeId]).toBeLessThanOrEqual(limit);
      }
    });
    expect(cooked(plan)).toHaveLength(6);
  });

  it("S3.5 sets servings to the attendees' portion factors, leaving Sam out on Tuesday", () => {
    expect(plan.nights.map((night) => night.slot.servings)).toEqual([
      3.25, 2.25, 3.25, 3.25, 3.25, 3.25, 3.25,
    ]);
    expect(plan.nights[1].slot.attendees).toEqual(["alex", "leo", "mia"]);
  });

  it("S3.6 never repeats a cuisine on back-to-back cooked nights", () => {
    const cuisines = plan.nights.map((night) => (night.kind === "cooked" ? CUISINE[night.recipeId] : null));
    expect(cuisines.every((cuisine, index) => index === 3 || cuisine !== undefined)).toBe(true);
    const eaten = [...cuisines];
    eaten[3] = cuisines[2] ?? null;
    for (const [left, right] of [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 5],
      [5, 6],
    ] as const) {
      expect(eaten[left]).not.toBe(eaten[right]);
    }
  });

  it("S3.6 keeps cuisines apart even when one cuisine scores highest every night", () => {
    const mexicanFans = planWeek(
      withInput({
        household: { ...TEST_FAMILY.household, cuisines: ["Mexican"] },
        recipes: [
          ...CATALOGUE,
          recipe({
            id: "fish-tacos",
            cuisine: "Mexican",
            protein: "fish",
            minutes: 15,
            ingredients: [ingredient("white-fish", ["fish"])],
          }),
          recipe({
            id: "bean-burritos",
            cuisine: "Mexican",
            protein: "legume",
            minutes: 20,
            ingredients: [ingredient("black-beans")],
          }),
          recipe({
            id: "chicken-fajitas",
            cuisine: "Mexican",
            protein: "chicken",
            minutes: 25,
            ingredients: [ingredient("chicken", ["poultry", "meat"])],
          }),
        ],
      }),
    );
    const mexican = ["quesadillas", "beef-tacos", "fish-tacos", "bean-burritos", "chicken-fajitas"];
    const isMexican = mexicanFans.nights.map(
      (night) => night.kind !== "unfilled" && mexican.includes(night.recipeId),
    );
    expect(isMexican.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    for (const [left, right] of [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 5],
      [5, 6],
    ] as const) {
      expect(isMexican[left] && isMexican[right]).toBe(false);
    }
  });

  it("S3.8 gives identical plans for the same inputs, whatever order the rows arrive in", () => {
    expect(planWeek(TEST_FAMILY)).toEqual(plan);
    const shuffled = withInput({
      recipes: [...CATALOGUE].reverse(),
      members: [...TEST_FAMILY.members].reverse(),
      rules: [...TEST_FAMILY.rules].reverse(),
    });
    expect(planWeek(shuffled)).toEqual(plan);
  });

  it("cooks Wednesday for Thursday's leftovers too", () => {
    const wednesday = plan.nights[2];
    expect(wednesday.kind === "cooked" && wednesday.slot.feeds).toEqual([THU]);
    expect(wednesday.kind === "cooked" && wednesday.slot.servingsToCook).toBe(6.5);
  });

  it("names the usual cook when they are home", () => {
    const monday = plan.nights[0];
    expect(monday.kind === "cooked" && monday.slot.cookMemberId).toBe("alex");
  });

  it("gives every planned night at least one reason", () => {
    for (const night of plan.nights) {
      if (night.kind !== "unfilled") {
        expect(night.reasons.length).toBeGreaterThan(0);
        expect(night.reasons[0].text.length).toBeGreaterThan(3);
      }
    }
  });

  it("never plans the same recipe on two cooked nights", () => {
    const ids = cooked(plan).map((night) => night.recipeId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("swapNight", () => {
  const first = planWeek(TEST_FAMILY);
  const mondayRecipe = recipeOn(first, MON) ?? "";
  const wednesdayRecipe = recipeOn(first, WED) ?? "";
  const draftOf = (plan: WeekPlan, locked: readonly string[]): PlannerInput["draft"] =>
    Object.fromEntries(
      plan.nights
        .filter((night) => night.kind === "cooked")
        .map((night) => [
          night.slot.date,
          { recipeId: night.recipeId, locked: locked.includes(night.slot.date) },
        ]),
    );

  it("S3.7 swaps Wednesday for a different valid recipe and leaves locked Monday unchanged", () => {
    const result = swapNight({ input: withInput({ draft: draftOf(first, [MON]) }), date: WED });
    expect(result.kind).toBe("swapped");
    if (result.kind !== "swapped") {
      return;
    }
    const swapped = recipeOn(result.plan, WED) ?? "";
    expect(swapped).not.toBe(wednesdayRecipe);
    expect(CONTAINS_PORK_OR_PEANUT).not.toContain(swapped);
    expect(MINUTES[swapped]).toBeLessThanOrEqual(30);
    expect(recipeOn(result.plan, MON)).toBe(mondayRecipe);
    const monday = result.plan.nights[0];
    expect(monday.kind === "cooked" && monday.locked).toBe(true);
    expect(recipeOn(result.plan, THU)).toBe(swapped);
  });

  it("keeps every other night as it was", () => {
    const result = swapNight({ input: withInput({ draft: draftOf(first, []) }), date: WED });
    expect(result.kind).toBe("swapped");
    if (result.kind === "swapped") {
      for (const date of [MON, TUE, "2026-12-25", SAT, "2026-12-27"]) {
        expect(recipeOn(result.plan, date)).toBe(recipeOn(first, date));
      }
    }
  });

  it("walks through different recipes on repeated swaps instead of bouncing between two", () => {
    const seen = [wednesdayRecipe];
    let current = first;
    for (let round = 0; round < 3; round += 1) {
      const result = swapNight({ input: withInput({ draft: draftOf(current, []) }), date: WED });
      if (result.kind !== "swapped") {
        throw new Error("expected a swap");
      }
      current = result.plan;
      seen.push(recipeOn(current, WED) ?? "");
    }
    expect(new Set(seen).size).toBe(4);
  });

  it("refuses to swap a locked night or a leftovers night", () => {
    const locked = swapNight({ input: withInput({ draft: draftOf(first, [WED]) }), date: WED });
    expect(locked).toMatchObject({ kind: "unchanged", cause: "night_locked" });
    const leftovers = swapNight({ input: withInput({ draft: draftOf(first, []) }), date: THU });
    expect(leftovers).toMatchObject({ kind: "unchanged", cause: "leftovers_night" });
  });
});

describe("rebuilding with a draft", () => {
  it("keeps a locked meal and replans the rest", () => {
    const input = withInput({ draft: { [SAT]: { recipeId: "veg-soup", locked: true } } });
    const plan = planWeek(input);
    expect(recipeOn(plan, SAT)).toBe("veg-soup");
    const saturday = plan.nights[5];
    expect(saturday.kind === "cooked" && saturday.locked).toBe(true);
  });

  it("drops a locked meal that now breaks a hard rule and says why", () => {
    const input = withInput({ draft: { [SAT]: { recipeId: "char-siu-pork", locked: true } } });
    const saturday = planWeek(input).nights[5];
    expect(saturday.kind).toBe("unfilled");
    expect(saturday.kind === "unfilled" && saturday.cause.kind).toBe("kept_meal_excluded");
    expect(saturday.kind === "unfilled" && saturday.message).toContain("pork");
  });
});

describe("when rules leave nothing for one night", () => {
  const input = withInput({
    rules: [
      ...TEST_FAMILY.rules,
      { id: "rule-egg", memberId: null, strength: "hard", target: { kind: "tag", tag: "egg" }, label: "egg" },
      { id: "rule-soy", memberId: null, strength: "hard", target: { kind: "tag", tag: "soy" }, label: "soy" },
      {
        id: "rule-gluten",
        memberId: null,
        strength: "hard",
        target: { kind: "tag", tag: "gluten" },
        label: "gluten",
      },
    ],
  });
  const plan = planWeek(input);

  it("S3.9 gives a clear message for that night and still builds the rest", () => {
    const tuesday = plan.nights[1];
    expect(tuesday.kind).toBe("unfilled");
    expect(tuesday.kind === "unfilled" && tuesday.cause.kind).toBe("all_excluded");
    expect(tuesday.kind === "unfilled" && tuesday.message).toMatch(/Tuesday/);
    expect(tuesday.kind === "unfilled" && tuesday.message).toMatch(/15 min|rule/);
    expect(plan.nights.map((night) => night.kind)).toEqual([
      "cooked",
      "unfilled",
      "cooked",
      "leftovers",
      "cooked",
      "cooked",
      "cooked",
    ]);
  });
});

describe("ratings and learning", () => {
  it("S5.2 never plans a recipe the family marked Not again", () => {
    const first = planWeek(TEST_FAMILY);
    const banned = recipeOn(first, MON) ?? "";
    const recipes = CATALOGUE.map((candidate) =>
      candidate.id === banned
        ? { ...candidate, history: { ...candidate.history, notAgain: true } }
        : candidate,
    );
    const next = planWeek(withInput({ recipes }));
    expect(next.nights.map((night) => (night.kind === "unfilled" ? null : night.recipeId))).not.toContain(
      banned,
    );
    expect(explainRecipe({ input: withInput({ recipes }), date: MON, recipeId: banned })).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "not_again" }],
    });
  });

  it("S5.3 scores a recipe higher after a Loved it rating than before", () => {
    const totalFor = (history: Partial<(typeof CATALOGUE)[number]["history"]>): number => {
      const recipes = CATALOGUE.map((candidate) =>
        candidate.id === "dal-and-rice"
          ? { ...candidate, history: { ...candidate.history, ...history } }
          : candidate,
      );
      const verdict = explainRecipe({ input: withInput({ recipes }), date: MON, recipeId: "dal-and-rice" });
      if (verdict.kind !== "eligible") {
        throw new Error("expected dal to be eligible on Monday");
      }
      return verdict.score.total;
    };
    const lastSunday = day("2026-12-20");
    const neverCooked = totalFor({});
    const cookedNotRated = totalFor({ cookedOn: [lastSunday] });
    const cookedAndLoved = totalFor({
      cookedOn: [lastSunday],
      ratings: [
        { date: lastSunday, value: 3 },
        { date: lastSunday, value: 3 },
      ],
    });
    expect(cookedAndLoved).toBeGreaterThan(cookedNotRated);
    expect(cookedAndLoved).toBeGreaterThan(neverCooked);
  });

  it("holds back a recipe cooked last week unless the family loved it", () => {
    const verdictFor = (ratings: (typeof CATALOGUE)[number]["history"]["ratings"]) => {
      const recipes = CATALOGUE.map((candidate) =>
        candidate.id === "dal-and-rice"
          ? { ...candidate, history: { ...candidate.history, cookedOn: [day("2026-12-16")], ratings } }
          : candidate,
      );
      const verdict = explainRecipe({ input: withInput({ recipes }), date: MON, recipeId: "dal-and-rice" });
      return verdict.kind === "eligible" ? verdict.score.terms.recency.value : Number.NaN;
    };
    expect(verdictFor([{ date: day("2026-12-16"), value: 2 }])).toBeCloseTo(0.82, 2);
    expect(verdictFor([{ date: day("2026-12-16"), value: 3 }])).toBeCloseTo(0.29, 2);
  });
});

describe("soft preferences", () => {
  it("prefers a recipe that matches a check-in request", () => {
    const plan = planWeek(withInput({ checkIn: { requests: "Mia asked for tacos", budget: null } }));
    const tacos = plan.nights.find((night) => night.kind === "cooked" && night.recipeId === "beef-tacos");
    expect(tacos?.kind === "cooked" && tacos.reasons.map((reason) => reason.kind)).toContain("request");
  });

  it("gives no boost to a food the request says to avoid", () => {
    const asked = (requests: string) => requestWords(withInput({ checkIn: { requests, budget: null } }));
    expect(asked("No prawns this week please, Nan is visiting and she is allergic")).not.toContain("prawns");
    expect(asked("tacos but not fish")).toEqual(["tacos"]);
    expect(asked("Leo can't have pork. Noodles would be great")).toEqual(["great", "noodles"]);
    expect(asked("avoid curry; without chilli; allergic to peanuts")).toEqual([]);
    expect(asked("No prawns, fish or pork this week")).toEqual([]);
    expect(asked("Nan is allergic to prawns, eggs and tofu")).toEqual([]);
    const withGinger = withInput({
      members: [
        ...TEST_FAMILY.members,
        { id: "ginger", name: "Ginger", portionFactor: 1, usuallyCooks: false },
      ],
      checkIn: { requests: "Ginger's friends are coming", budget: null },
    });
    expect(requestWords(withGinger)).not.toContain("ginger");
    expect(requestWords(withGinger)).not.toContain("gingers");
    expect(asked("Leo has a nut allergy")).toEqual([]);
    expect(asked("Allergy: prawns")).toEqual([]);
    expect(asked("Avoid: fish, pork")).toEqual([]);
    expect(asked("Tacos please. Sam is gluten intolerant")).toEqual(["tacos"]);
    expect(asked("no fish\nor pork")).toEqual([]);
    expect(asked("Mia\u2019s friend wants pizza")).toEqual(["friend", "pizza"]);
    const plan = planWeek(withInput({ checkIn: { requests: "no tacos", budget: null } }));
    const reasons = plan.nights.flatMap((night) => (night.kind === "cooked" ? night.reasons : []));
    expect(reasons.map((reason) => reason.kind)).not.toContain("request");
  });

  it("prefers a recipe that uses up a pantry item marked use first", () => {
    const plan = planWeek(withInput({ pantry: [{ ingredientId: "cabbage", useFirst: true }] }));
    const soup = plan.nights.find((night) => night.kind === "cooked" && night.recipeId === "veg-soup");
    expect(soup?.kind === "cooked" && soup.reasons.map((reason) => reason.text)).toContain(
      "Uses up the cabbage",
    );
  });

  it("adds guest portions to that night's servings", () => {
    const plan = planWeek(withInput({ events: [{ kind: "guests", date: SAT, portions: 1 }] }));
    expect(plan.nights[5].slot.servings).toBe(4.25);
  });

  it("skips recipes that need equipment the household lacks", () => {
    const verdict = explainRecipe({ input: TEST_FAMILY, date: SAT, recipeId: "slow-cooker-chilli" });
    expect(verdict).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "equipment", missing: ["slow_cooker"] }],
    });
  });

  it("leaves a night unfilled when nobody is home", () => {
    const events = TEST_FAMILY.members.map((member) => ({
      kind: "away" as const,
      date: MON,
      memberId: member.id,
    }));
    const monday = planWeek(withInput({ events })).nights[0];
    expect(monday).toMatchObject({ kind: "unfilled", cause: { kind: "nobody_home" } });
  });

  it("applies a member's rule only on nights that member eats", () => {
    const fishRule = {
      id: "rule-fish",
      memberId: "sam",
      strength: "hard" as const,
      target: { kind: "tag" as const, tag: "fish" },
      label: "fish",
    };
    const input = withInput({ rules: [...TEST_FAMILY.rules, fishRule] });
    expect(explainRecipe({ input, date: MON, recipeId: "salmon-rice-bowl" }).kind).toBe("excluded");
    const tuesdayInput = withInput({
      rules: [...TEST_FAMILY.rules, fishRule],
      household: {
        ...TEST_FAMILY.household,
        dinners: { ...TEST_FAMILY.household.dinners, tue: { kind: "cook", maxMinutes: 30 } },
      },
    });
    expect(explainRecipe({ input: tuesdayInput, date: TUE, recipeId: "salmon-rice-bowl" }).kind).toBe(
      "eligible",
    );
  });

  it("excludes a recipe by ingredient id as well as by tag", () => {
    const input = withInput({
      recipes: [
        ...CATALOGUE,
        recipe({
          id: "mushroom-risotto",
          cuisine: "Italian",
          protein: "vegetable",
          minutes: 30,
          ingredients: [ingredient("mushroom")],
        }),
      ],
      rules: [
        ...TEST_FAMILY.rules,
        {
          id: "rule-mushroom",
          memberId: "mia",
          strength: "hard",
          target: { kind: "ingredient", ingredientId: "mushroom", coveredTags: [] },
          label: "mushroom",
        },
      ],
    });
    expect(explainRecipe({ input, date: MON, recipeId: "mushroom-risotto" })).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "hard_rule", ruleId: "rule-mushroom" }],
    });
  });
});

describe("food rules on saved meals", () => {
  it("never plans a recipe with no ingredients, because nothing about it can be checked", () => {
    const empty = {
      ...recipe({
        id: "aaa-mystery-stew",
        cuisine: "Italian",
        protein: "vegetable",
        minutes: 10,
        ingredients: [],
      }),
    };
    const input = withInput({ recipes: [...CATALOGUE, empty] });
    expect(explainRecipe({ input, date: MON, recipeId: "aaa-mystery-stew" })).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "no_ingredients" }],
    });
    expect(
      planWeek(input).nights.map((night) => (night.kind === "unfilled" ? null : night.recipeId)),
    ).not.toContain("aaa-mystery-stew");
  });

  it("flags a saved meal that breaks a rule on the night it is eaten, cooked or leftovers", () => {
    const conflicts = findRuleConflicts({
      input: TEST_FAMILY,
      meals: [
        { date: MON, kind: "cook", recipeId: "chicken-curry" },
        { date: WED, kind: "cook", recipeId: "satay-noodles" },
        { date: THU, kind: "leftovers", recipeId: "char-siu-pork" },
        { date: SAT, kind: "cook", recipeId: "gone" },
      ],
    });
    expect(conflicts.map((conflict) => conflict.date)).toEqual([WED, THU, SAT]);
    expect(conflicts[0]?.message).toContain("satay noodles no longer fits Wednesday");
    expect(conflicts[0]?.message).toContain("peanut");
    expect(conflicts[1]?.message).toContain("pork");
  });

  it("does not flag a member's rule on a night that member is out", () => {
    const fishRule = {
      id: "rule-fish",
      memberId: "sam",
      strength: "hard" as const,
      target: { kind: "tag" as const, tag: "fish" },
      label: "fish",
    };
    const input = withInput({ rules: [...TEST_FAMILY.rules, fishRule] });
    const meals = [
      { date: MON, kind: "cook" as const, recipeId: "salmon-rice-bowl" },
      { date: TUE, kind: "cook" as const, recipeId: "salmon-rice-bowl" },
    ];
    expect(findRuleConflicts({ input, meals }).map((conflict) => conflict.date)).toEqual([MON]);
  });
});

describe("review round 1", () => {
  const FRI = day("2026-12-25");

  it("B1 accepts a saved open night on a leftovers day, and flags a cooked meal saved on one", () => {
    const openThursday = findRuleConflicts({
      input: TEST_FAMILY,
      meals: [
        { date: WED, kind: "cook", recipeId: "chicken-curry" },
        { date: THU, kind: "unfilled", recipeId: null },
      ],
    });
    expect(openThursday).toEqual([]);

    const cookedThursday = findRuleConflicts({
      input: TEST_FAMILY,
      meals: [{ date: THU, kind: "cook", recipeId: "chicken-curry" }],
    });
    expect(cookedThursday.map((conflict) => [conflict.date, conflict.kind])).toEqual([
      [THU, "settings_changed"],
    ]);
    expect(cookedThursday[0]?.message).toContain("Thursday");
  });

  it("IR1-S6 checks a cook night's dinner against whoever eats its leftovers", () => {
    const leoOutWednesday = [{ kind: "away" as const, date: WED, memberId: "leo" }];
    const satayOnly = withInput({
      events: leoOutWednesday,
      recipes: CATALOGUE.filter((entry) => entry.id === "satay-noodles"),
    });
    const forced = planWeek(satayOnly);
    expect(recipeOn(forced, WED)).toBe("satay-noodles");
    expect(forced.nights[3]).toMatchObject({ kind: "unfilled", cause: { kind: "source_breaks_rule" } });

    const favourite = {
      checkIn: { requests: "satay noodles", budget: null },
      household: { ...TEST_FAMILY.household, cuisines: [...TEST_FAMILY.household.cuisines, "Malaysian"] },
    };
    const leoOutBothNights = [...leoOutWednesday, { kind: "away" as const, date: THU, memberId: "leo" }];
    expect(recipeOn(planWeek(withInput({ ...favourite, events: leoOutBothNights })), WED)).toBe(
      "satay-noodles",
    );
    const leoHomeThursday = planWeek(withInput({ ...favourite, events: leoOutWednesday }));
    expect(recipeOn(leoHomeThursday, WED)).not.toBe("satay-noodles");
    expect(leoHomeThursday.nights[3]?.kind).toBe("leftovers");
  });

  it("IR1-S6 flags a saved recipe that has no primary ingredient", () => {
    const bare = recipe({
      id: "mystery-stew",
      cuisine: "Chinese",
      protein: "beef",
      minutes: 20,
      ingredients: [ingredient("butter", ["dairy"], "alternative")],
    });
    const input = withInput({ recipes: [...CATALOGUE, bare] });
    expect(
      findRuleConflicts({ input, meals: [{ date: MON, kind: "cook", recipeId: "mystery-stew" }] }),
    ).toMatchObject([{ date: MON, kind: "no_ingredients" }]);
  });

  it("IR1-S6 a dislike never removes a recipe", () => {
    const dislike = {
      id: "rule-dislike-beef",
      memberId: null,
      strength: "soft" as const,
      target: { kind: "tag" as const, tag: "beef" },
      label: "beef",
    };
    const input = withInput({ rules: [...TEST_FAMILY.rules, dislike] });
    expect(explainRecipe({ input, date: FRI, recipeId: "beef-tacos" }).kind).toBe("eligible");
    expect(
      findRuleConflicts({ input, meals: [{ date: FRI, kind: "cook", recipeId: "beef-tacos" }] }),
    ).toEqual([]);
  });

  it("B2 applies a household-wide rule on a night when only guests eat", () => {
    const events = [
      ...TEST_FAMILY.members.map((member) => ({ kind: "away" as const, date: FRI, memberId: member.id })),
      { kind: "guests" as const, date: FRI, portions: 2 },
    ];
    const input = withInput({ events });
    expect(explainRecipe({ input, date: FRI, recipeId: "char-siu-pork" })).toMatchObject({
      kind: "excluded",
      exclusions: [{ kind: "hard_rule", ruleId: "rule-pork" }],
    });
    expect(
      findRuleConflicts({ input, meals: [{ date: FRI, kind: "cook", recipeId: "char-siu-pork" }] }).map(
        (conflict) => conflict.kind,
      ),
    ).toEqual(["rule"]);
    const friday = planWeek(input).nights[4];
    expect(friday.kind).toBe("cooked");
    expect(friday.kind === "cooked" && CONTAINS_PORK_OR_PEANUT.includes(friday.recipeId)).toBe(false);
  });

  it("B4 a hard rule on one ingredient also blocks every recipe that shares its covered tags", () => {
    const lardRule = {
      id: "rule-lard",
      memberId: null,
      strength: "hard" as const,
      target: { kind: "ingredient" as const, ingredientId: "lard", coveredTags: ["pork"] },
      label: "lard",
    };
    const input = withInput({ rules: [lardRule] });
    for (const recipeId of ["pork-ramen", "char-siu-pork", "dumplings-pork-or-chicken"]) {
      expect(explainRecipe({ input, date: SAT, recipeId })).toMatchObject({
        kind: "excluded",
        exclusions: [{ kind: "hard_rule", ruleId: "rule-lard" }],
      });
    }
    expect(explainRecipe({ input, date: SAT, recipeId: "beef-ragu" }).kind).toBe("eligible");
  });

  it("S4 treats a family's copy and its original as one recipe", () => {
    const original = CATALOGUE.find((candidate) => candidate.id === "veg-soup");
    if (original === undefined) {
      throw new Error("fixture missing");
    }
    const copy = { ...original, id: "veg-soup-our-copy", title: "our veg soup", copiedFrom: "veg-soup" };
    const input = withInput({
      recipes: [...CATALOGUE, copy],
      checkIn: { requests: "veg soup", budget: null },
    });
    const planned = planWeek(input).nights.flatMap((night) =>
      night.kind === "cooked" ? [night.recipeId] : [],
    );
    expect(planned).toContain("veg-soup-our-copy");
    expect(planned).not.toContain("veg-soup");

    expect(findRuleConflicts({ input, meals: [{ date: SAT, kind: "cook", recipeId: "veg-soup" }] })).toEqual(
      [],
    );
  });
});

describe("review round 4", () => {
  it("R4-S3 a night the family left open stays open when another night is swapped", () => {
    const first = planWeek(TEST_FAMILY);
    const draft = Object.fromEntries(
      first.nights
        .filter((night) => night.kind === "cooked" && night.slot.date !== SAT)
        .map((night) => [
          night.slot.date,
          { recipeId: night.kind === "cooked" ? night.recipeId : "", locked: false },
        ]),
    );
    const result = swapNight({ input: withInput({ draft, leftOpen: [SAT] }), date: WED });
    expect(result.kind).toBe("swapped");
    if (result.kind !== "swapped") {
      return;
    }
    const saturday = result.plan.nights[5];
    expect(saturday).toMatchObject({ kind: "unfilled", cause: { kind: "left_open" } });
    expect(recipeOn(result.plan, WED)).not.toBe(recipeOn(first, WED));
  });

  it("R4-S3 swapping the open night itself fills it", () => {
    const result = swapNight({ input: withInput({ leftOpen: [SAT] }), date: SAT });
    expect(result.kind).toBe("swapped");
    expect(result.kind === "swapped" && result.plan.nights[5].kind).toBe("cooked");
  });

  it("R4-N1 a leftovers night whose source cannot be kept says so without blaming a food rule", () => {
    const recipes = CATALOGUE.map((candidate) =>
      candidate.id === "chicken-curry"
        ? { ...candidate, history: { ...candidate.history, notAgain: true } }
        : candidate,
    );
    const plan = planWeek(
      withInput({ recipes, draft: { [WED]: { recipeId: "chicken-curry", locked: true } } }),
    );
    const thursday = plan.nights[3];
    expect(thursday.kind).toBe("unfilled");
    expect(thursday.kind === "unfilled" && thursday.message).toContain(
      "Wednesday's dinner can't be cooked as planned",
    );
    expect(thursday.kind === "unfilled" && thursday.message).not.toContain("food rule");
  });
});

describe("planWeek without a budget", () => {
  const withoutBudget = withInput({ household: { ...TEST_FAMILY.household, weeklyBudget: null } });

  it("builds a full week", () => {
    const plan = planWeek(withoutBudget);
    expect(plan.nights).toHaveLength(7);
    expect(plan.nights.filter((night) => night.kind === "cooked").length).toBeGreaterThan(0);
  });

  it("plans the same week as a zero budget, which switches the cost term off", () => {
    const zero = withInput({ household: { ...TEST_FAMILY.household, weeklyBudget: 0 } });
    expect(planWeek(withoutBudget)).toEqual(planWeek(zero));
  });

  it("still lets a check-in budget apply", () => {
    const plan = planWeek({ ...withoutBudget, checkIn: { requests: "", budget: 250 } });
    expect(plan).toEqual(planWeek(TEST_FAMILY));
  });
});
