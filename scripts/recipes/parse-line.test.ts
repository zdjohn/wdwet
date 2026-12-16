import { describe, expect, it } from "vitest";
import {
  extractParens,
  isNote,
  nameKey,
  nameVariants,
  parseAmount,
  parseQuantity,
  splitConjunctions,
  splitLine,
  splitOptions,
  stripServingPhrase,
} from "./parse-line.ts";

describe("parseAmount", () => {
  it.each([
    ["2 eggs", 2, "eggs"],
    ["1/2 tsp sesame oil", 0.5, "tsp sesame oil"],
    ["½ tsp salt", 0.5, "tsp salt"],
    ["1½ tbsp soup soy sauce", 1.5, "tbsp soup soy sauce"],
    ["1.25 cups warm water", 1.25, "cups warm water"],
    ["1–2 eggs", 2, "eggs"],
    ["½–1 tsp white pepper", 1, "tsp white pepper"],
    ["16–20 frozen wontons", 20, "frozen wontons"],
  ])("reads %j as %d", (text, amount, rest) => {
    expect(parseAmount(text)).toEqual({ amount, rest });
  });

  it("returns null when the text has no leading number", () => {
    expect(parseAmount("spring onion")).toBeNull();
  });
});

describe("parseQuantity", () => {
  it("reads a measure after the number", () => {
    expect(parseQuantity("1/2 tsp sesame oil")).toEqual({
      quantity: { amount: 0.5, measure: "tsp" },
      rest: "sesame oil",
    });
  });

  it("skips a size word before the measure", () => {
    expect(parseQuantity("2 whole bulbs garlic")).toEqual({
      quantity: { amount: 2, measure: "bulb" },
      rest: "garlic",
    });
    expect(parseQuantity("1 large head broccoli")).toEqual({
      quantity: { amount: 1, measure: "head" },
      rest: "broccoli",
    });
  });

  it("reads a slashed measure as its first measure", () => {
    expect(parseQuantity("1 tin/pack seasoned inari tofu pockets")).toEqual({
      quantity: { amount: 1, measure: "tin" },
      rest: "seasoned inari tofu pockets",
    });
  });

  it("leaves a bare count without a measure", () => {
    expect(parseQuantity("4 garlic cloves")).toEqual({
      quantity: { amount: 4, measure: null },
      rest: "garlic cloves",
    });
  });

  it("reads pinch, a handful of and a few", () => {
    expect(parseQuantity("pinch salt")).toEqual({ quantity: { amount: 1, measure: "pinch" }, rest: "salt" });
    expect(parseQuantity("a handful of spinach")).toEqual({
      quantity: { amount: 1, measure: "handful" },
      rest: "spinach",
    });
    expect(parseQuantity("a few greens")).toEqual({ quantity: null, rest: "greens" });
  });

  it("reads litres written as a capital L", () => {
    expect(parseQuantity("2 L water")).toEqual({ quantity: { amount: 2, measure: "l" }, rest: "water" });
  });
});

describe("splitLine", () => {
  it("drops a section header and splits on commas and plus signs", () => {
    const line = splitLine("Sauce: 3 tbsp oyster sauce, 1 tbsp soy + 1 tsp sugar");
    expect(line.header).toBe("Sauce");
    expect(line.parts).toEqual([
      { display: "3 tbsp oyster sauce", body: "3 tbsp oyster sauce", joiner: "start" },
      { display: "1 tbsp soy", body: "1 tbsp soy", joiner: "," },
      { display: "1 tsp sugar", body: "1 tsp sugar", joiner: "+" },
    ]);
  });

  it("folds a preparation note into the part before it", () => {
    expect(splitLine("1/4 onion, sliced").parts).toEqual([
      { display: "1/4 onion, sliced", body: "1/4 onion", joiner: "start" },
    ]);
  });

  it("keeps a bracketed alternative that sits inside a note", () => {
    expect(splitLine("4 shallots, sliced (or 3 tbsp fried shallots)").parts).toEqual([
      {
        display: "4 shallots, sliced (or 3 tbsp fried shallots)",
        body: "4 shallots (or 3 tbsp fried shallots)",
        joiner: "start",
      },
    ]);
  });

  it("does not split on a comma inside brackets", () => {
    expect(splitLine("2 eggs (thin omelette, sliced)").parts).toHaveLength(1);
  });
});

describe("isNote", () => {
  it.each([
    "sliced",
    "peeled and cut into chunks",
    "soaked 10 min",
    "cut into rounds (optional)",
    "fried in oil",
  ])("treats %j as a note", (text) => {
    expect(isNote(text)).toBe(true);
  });

  it.each(["oil", "1 tbsp soy", "lime"])("treats %j as an ingredient", (text) => {
    expect(isNote(text)).toBe(false);
  });
});

describe("extractParens", () => {
  it("reads a weight in brackets", () => {
    expect(extractParens("1 block firm tofu (400 g)")).toEqual({
      text: "1 block firm tofu",
      weight: { amount: 400, measure: "g" },
      alternatives: [],
      notes: [],
    });
    expect(extractParens("2 chicken thighs (about 300 g)").weight).toEqual({ amount: 300, measure: "g" });
  });

  it("reads bracketed alternatives joined by plus signs", () => {
    expect(
      extractParens("3 tbsp yakisoba sauce (or 1 tbsp Worcestershire + 1 tbsp oyster + 1 tbsp ketchup)")
        .alternatives,
    ).toEqual(["1 tbsp Worcestershire", "1 tbsp oyster", "1 tbsp ketchup"]);
  });

  it("keeps other brackets as notes", () => {
    expect(extractParens("1 egg (poached or fried)")).toEqual({
      text: "1 egg",
      weight: null,
      alternatives: [],
      notes: ["poached or fried"],
    });
  });
});

describe("option and conjunction splits", () => {
  it("splits alternatives on or and on a slash between words", () => {
    expect(splitOptions("chicken/anchovy stock")).toEqual(["chicken", "anchovy stock"]);
    expect(splitOptions("pork ribs or chicken drumsticks")).toEqual(["pork ribs", "chicken drumsticks"]);
    expect(splitOptions("spam/pork or tofu")).toEqual(["spam", "pork", "tofu"]);
  });

  it("splits lists joined by and or in", () => {
    expect(splitConjunctions("salt and white pepper")).toEqual(["salt", "white pepper"]);
    expect(splitConjunctions("sliced chilli in soy sauce")).toEqual(["sliced chilli", "soy sauce"]);
  });

  it("strips a serving phrase at the end", () => {
    expect(stripServingPhrase("soy paste or sweet chilli to serve")).toBe("soy paste or sweet chilli");
  });
});

describe("nameKey and nameVariants", () => {
  it("matches singular and plural forms", () => {
    expect(nameKey("Chillies")).toBe(nameKey("chilli"));
    expect(nameKey("kaffir lime leaves")).toBe(nameKey("kaffir lime leaf"));
    expect(nameKey("pork & chive dumplings")).toBe(nameKey("pork and chive dumpling"));
    expect(nameKey("hard-boiled eggs")).toBe("hard boiled egg");
  });

  it("offers stripped names and a trailing measure", () => {
    expect(nameVariants("garlic cloves")).toEqual([
      { key: "garlic clove", impliedMeasure: null },
      { key: "garlic", impliedMeasure: "clove" },
    ]);
    expect(nameVariants("thinly sliced beef").map((variant) => variant.key)).toEqual([
      "thinly sliced beef",
      "sliced beef",
      "beef",
    ]);
  });
});
