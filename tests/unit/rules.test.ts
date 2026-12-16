import { describe, expect, it } from "vitest";
import { coveredTags, resolveRuleTargets, uncoveredTags } from "@/lib/domain/rules";

const INGREDIENTS = [
  { id: "peanut-butter", name: "Peanut butter", allergen_tags: ["peanut"], diet_tags: [] },
  { id: "oyster-sauce", name: "Oyster sauce", allergen_tags: ["shellfish", "soy", "gluten"], diet_tags: [] },
  { id: "lard", name: "Lard", allergen_tags: [], diet_tags: ["pork", "meat"] },
  { id: "carrot", name: "Carrot", allergen_tags: [], diet_tags: [] },
  { id: "chicken-stock", name: "Chicken stock", allergen_tags: [], diet_tags: ["poultry", "meat"] },
  { id: "tofu", name: "Firm tofu", allergen_tags: ["soy"], diet_tags: [] },
];

describe("resolveRuleTargets", () => {
  it("B4 reads nut and nuts as both peanut and tree nut", () => {
    for (const text of ["nuts", "Nut", " NUTS "]) {
      expect(resolveRuleTargets(text, INGREDIENTS)).toEqual({
        kind: "found",
        targets: [
          { target: { kind: "tag", tag: "peanut" }, label: "peanut" },
          { target: { kind: "tag", tag: "tree_nut" }, label: "tree nut" },
        ],
      });
    }
  });

  it("reads a known food word as its tag", () => {
    expect(resolveRuleTargets("Peanuts", INGREDIENTS)).toEqual({
      kind: "found",
      targets: [{ target: { kind: "tag", tag: "peanut" }, label: "peanut" }],
    });
    expect(resolveRuleTargets("tree nuts", INGREDIENTS)).toMatchObject({
      targets: [{ target: { kind: "tag", tag: "tree_nut" } }],
    });
  });

  it("reads an ingredient name as that ingredient", () => {
    expect(resolveRuleTargets("peanut butter", INGREDIENTS)).toEqual({
      kind: "found",
      targets: [{ target: { kind: "ingredient", ingredientId: "peanut-butter" }, label: "peanut butter" }],
    });
  });

  it("does not guess at an unknown food", () => {
    expect(resolveRuleTargets("dragonfruit", INGREDIENTS)).toEqual({ kind: "unknown" });
    expect(resolveRuleTargets("   ", INGREDIENTS)).toEqual({ kind: "unknown" });
  });
});

describe("coveredTags", () => {
  const oyster = { allergen_tags: ["shellfish", "soy", "gluten"], diet_tags: [] };
  const lapCheong = { allergen_tags: ["soy", "gluten"], diet_tags: ["pork", "meat"] };
  const shaoxing = { allergen_tags: ["gluten"], diet_tags: ["alcohol"] };

  it("B4 an allergy or medical rule on an ingredient covers that ingredient's allergens", () => {
    expect(coveredTags("allergy", { allergen_tags: ["peanut"], diet_tags: [] })).toEqual(["peanut"]);
    expect(coveredTags("allergy", oyster)).toEqual(["shellfish", "soy", "gluten"]);
    expect(coveredTags("medical", oyster)).toEqual(["shellfish", "soy", "gluten"]);
  });

  it("R2-S2 a religious or cultural rule covers the food group, not the allergens", () => {
    expect(coveredTags("religious", lapCheong)).toEqual(["pork"]);
    expect(coveredTags("religious", shaoxing)).toEqual(["alcohol"]);
    expect(coveredTags("religious", { allergen_tags: [], diet_tags: ["pork", "meat"] })).toEqual(["pork"]);
    expect(coveredTags("religious", { allergen_tags: [], diet_tags: ["meat"] })).toEqual(["meat"]);
  });

  it("R2-S2 an allergy rule does not spread to the food group, and a dislike covers nothing more", () => {
    expect(coveredTags("allergy", lapCheong)).toEqual(["soy", "gluten"]);
    expect(coveredTags("dislike", lapCheong)).toEqual([]);
    expect(coveredTags("religious", { allergen_tags: ["soy"], diet_tags: [] })).toEqual([]);
  });
});

describe("uncoveredTags", () => {
  it("R3-N1 names the food group an allergy rule on lard does not block", () => {
    expect(uncoveredTags("allergy", { allergen_tags: [], diet_tags: ["pork", "meat"] })).toEqual(["pork"]);
    expect(uncoveredTags("religious", { allergen_tags: ["soy"], diet_tags: ["pork", "meat"] })).toEqual([]);
    expect(uncoveredTags("allergy", { allergen_tags: ["peanut"], diet_tags: [] })).toEqual([]);
  });
});
