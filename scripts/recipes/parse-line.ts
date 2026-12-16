import type { Measure } from "./catalog/types.ts";

export type Joiner = "start" | "," | "+";

export type RawPart = {
  readonly display: string;
  readonly body: string;
  readonly joiner: Joiner;
};

export type SplitLine = {
  readonly header: string | null;
  readonly parts: readonly RawPart[];
};

export type Quantity = {
  readonly amount: number;
  readonly measure: Measure | null;
};

export type ParsedQuantity = {
  readonly quantity: Quantity | null;
  readonly rest: string;
};

export type Parens = {
  readonly text: string;
  readonly weight: Quantity | null;
  readonly alternatives: readonly string[];
  readonly notes: readonly string[];
};

export type NameVariant = {
  readonly key: string;
  readonly impliedMeasure: Measure | null;
};

const MEASURE_WORDS: ReadonlyMap<string, Measure> = new Map<string, Measure>([
  ["g", "g"],
  ["gram", "g"],
  ["kg", "kg"],
  ["kilogram", "kg"],
  ["ml", "ml"],
  ["l", "l"],
  ["litre", "l"],
  ["liter", "l"],
  ["tsp", "tsp"],
  ["teaspoon", "tsp"],
  ["tbsp", "tbsp"],
  ["tablespoon", "tbsp"],
  ["cup", "cup"],
  ["clove", "clove"],
  ["slice", "slice"],
  ["pack", "pack"],
  ["packet", "packet"],
  ["can", "can"],
  ["tin", "tin"],
  ["block", "block"],
  ["sheet", "sheet"],
  ["stalk", "stalk"],
  ["cm", "cm"],
  ["pinch", "pinch"],
  ["handful", "handful"],
  ["serving", "serving"],
  ["portion", "portion"],
  ["piece", "piece"],
  ["sachet", "sachet"],
  ["tube", "tube"],
  ["head", "head"],
  ["bulb", "bulb"],
  ["stick", "stick"],
  ["leaf", "leaf"],
  ["fillet", "fillet"],
  ["floret", "floret"],
  ["strip", "strip"],
  ["bunch", "bunch"],
  ["sprig", "sprig"],
]);

const SIZE_WORDS = new Set(["small", "medium", "large", "big", "whole"]);

const NON_TRAILING_MEASURES = new Set<Measure>(["g", "kg", "ml", "l", "tsp", "tbsp", "cm"]);

const STRIP_WORDS = new Set([
  "optional",
  "fresh",
  "frozen",
  "dried",
  "thinly",
  "finely",
  "very",
  "sliced",
  "shredded",
  "chopped",
  "diced",
  "grated",
  "minced",
  "julienned",
  "cubed",
  "cooked",
  "warm",
  "cold",
  "hot",
  "small",
  "medium",
  "large",
  "big",
  "ripe",
  "whole",
  "toasted",
  "lightly",
  "steamed",
  "blanched",
  "peeled",
  "crushed",
  "aged",
  "raw",
  "thin",
  "thick",
  "coarse",
  "coarsely",
  "unsweetened",
  "shelled",
]);

const NOTE_WORDS = new Set([
  "and",
  "or",
  "in",
  "into",
  "cut",
  "sliced",
  "thinly",
  "thin",
  "finely",
  "diced",
  "chopped",
  "minced",
  "julienned",
  "cubed",
  "cube",
  "small",
  "chunk",
  "quartered",
  "halved",
  "half",
  "quarter",
  "moon",
  "wedge",
  "wedged",
  "round",
  "floret",
  "beaten",
  "lightly",
  "shredded",
  "rotisserie",
  "bite",
  "size",
  "baton",
  "strip",
  "slab",
  "drained",
  "crushed",
  "rinsed",
  "clove",
  "separated",
  "peeled",
  "piece",
  "smashed",
  "grated",
  "soaked",
  "min",
  "length",
  "torn",
  "bruised",
  "butterflied",
  "pounded",
  "optional",
  "charred",
  "unpeeled",
  "cm",
]);

const NOTE_PHRASES = new Set(["fried in oil"]);

const IRREGULAR_SINGULARS: ReadonlyMap<string, string> = new Map([
  ["leaves", "leaf"],
  ["chives", "chive"],
  ["halves", "half"],
  ["loaves", "loaf"],
]);

const FRACTIONS: ReadonlyMap<string, number> = new Map([
  ["½", 0.5],
  ["¼", 0.25],
  ["¾", 0.75],
  ["⅓", 1 / 3],
  ["⅔", 2 / 3],
  ["⅛", 0.125],
]);

const NUMBER_PATTERN = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])/;

const HEADER_PATTERN = /^([A-Za-z][A-Za-z' -]{0,30}):\s*/;

const SERVING_PHRASE_PATTERN = /\s+to\s+(?:serve|top|finish|garnish)$/i;

export function singular(word: string): string {
  const irregular = IRREGULAR_SINGULARS.get(word);
  let result = irregular ?? word;
  if (irregular === undefined) {
    if (result.length > 4 && result.endsWith("ies")) {
      result = `${result.slice(0, -3)}y`;
    } else if (result.length > 4 && /(?:oes|ches|shes|sses|xes)$/.test(result)) {
      result = result.slice(0, -2);
    } else if (result.length > 3 && result.endsWith("s") && !/(?:ss|us|is)$/.test(result)) {
      result = result.slice(0, -1);
    }
  }
  return result.endsWith("i") ? `${result.slice(0, -1)}y` : result;
}

export function nameKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/-/g, " ")
    .replace(/[^a-z0-9/ ]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map(singular)
    .join(" ");
}

export function measureFromWord(word: string): Measure | null {
  return MEASURE_WORDS.get(singular(word.toLowerCase())) ?? null;
}

function numberValue(token: string): number {
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(token);
  if (mixed !== null) {
    return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  }
  const fraction = /^(\d+)\/(\d+)$/.exec(token);
  if (fraction !== null) {
    return Number(fraction[1]) / Number(fraction[2]);
  }
  const last = token.slice(-1);
  const vulgar = FRACTIONS.get(last);
  if (vulgar !== undefined) {
    const whole = token.slice(0, -1);
    return (whole.length > 0 ? Number(whole) : 0) + vulgar;
  }
  return Number(token);
}

export function parseAmount(text: string): { readonly amount: number; readonly rest: string } | null {
  const first = NUMBER_PATTERN.exec(text);
  if (first === null) {
    return null;
  }
  let amount = numberValue(first[1] ?? "");
  let rest = text.slice(first[0].length);
  const range = /^\s*[–-]\s*/.exec(rest);
  if (range !== null) {
    const upper = NUMBER_PATTERN.exec(rest.slice(range[0].length));
    if (upper !== null) {
      amount = numberValue(upper[1] ?? "");
      rest = rest.slice(range[0].length + upper[0].length);
    }
  }
  return { amount, rest: rest.trim() };
}

function takeMeasure(text: string): { readonly measure: Measure; readonly rest: string } | null {
  const match = /^([A-Za-z]+)(?:\/([A-Za-z]+))?\.?(?:\s+|$)/.exec(text);
  if (match === null) {
    return null;
  }
  const measure = measureFromWord(match[1] ?? "");
  if (measure === null) {
    return null;
  }
  const second = match[2];
  if (second !== undefined && measureFromWord(second) === null) {
    return null;
  }
  return { measure, rest: text.slice(match[0].length).trim() };
}

export function parseQuantity(text: string): ParsedQuantity {
  const trimmed = text.trim();
  const few = /^a\s+few\s+/i.exec(trimmed);
  if (few !== null) {
    return { quantity: null, rest: trimmed.slice(few[0].length) };
  }
  const handful = /^a\s+handful\s+of\s+/i.exec(trimmed);
  if (handful !== null) {
    return { quantity: { amount: 1, measure: "handful" }, rest: trimmed.slice(handful[0].length) };
  }
  const pinch = /^(?:a\s+)?pinch(?:\s+of)?\s+/i.exec(trimmed);
  if (pinch !== null) {
    return { quantity: { amount: 1, measure: "pinch" }, rest: trimmed.slice(pinch[0].length) };
  }
  const parsed = parseAmount(trimmed);
  if (parsed === null) {
    return { quantity: null, rest: trimmed };
  }
  let rest = parsed.rest;
  const size = /^([A-Za-z]+)\s+/.exec(rest);
  if (size !== null && SIZE_WORDS.has((size[1] ?? "").toLowerCase())) {
    rest = rest.slice(size[0].length);
  }
  const measure = takeMeasure(rest);
  if (measure === null) {
    return { quantity: { amount: parsed.amount, measure: null }, rest };
  }
  return { quantity: { amount: parsed.amount, measure: measure.measure }, rest: measure.rest };
}

type Piece = {
  readonly text: string;
  readonly separator: string;
};

function splitTopLevel(text: string, separatorWidth: (rest: string) => number): Piece[] {
  const pieces: Piece[] = [];
  let depth = 0;
  let start = 0;
  let index = 0;
  let separator = "";
  while (index < text.length) {
    const char = text[index];
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0) {
      const width = separatorWidth(text.slice(index));
      if (width > 0) {
        pieces.push({ text: text.slice(start, index), separator });
        separator = text.slice(index, index + width).trim();
        index += width;
        start = index;
        continue;
      }
    }
    index += 1;
  }
  pieces.push({ text: text.slice(start), separator });
  return pieces;
}

function plusWidth(rest: string): number {
  return /^\s+\+\s+/.exec(rest)?.[0].length ?? 0;
}

function scanParens(text: string): { readonly outside: string; readonly groups: readonly string[] } {
  const groups: string[] = [];
  let depth = 0;
  let current = "";
  let outside = "";
  for (const char of text) {
    if (char === "(") {
      if (depth > 0) {
        current += char;
      }
      depth += 1;
    } else if (char === ")" && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        groups.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    } else if (depth > 0) {
      current += char;
    } else {
      outside += char;
    }
  }
  return { outside: outside.replace(/\s+/g, " ").trim(), groups };
}

export function parenGroups(text: string): readonly string[] {
  return scanParens(text).groups;
}

export function isNote(segment: string): boolean {
  const plain = nameKey(scanParens(segment).outside);
  if (plain.length === 0) {
    return true;
  }
  if (NOTE_PHRASES.has(plain)) {
    return true;
  }
  return plain.split(" ").every((word) => NOTE_WORDS.has(word) || /^\d+$/.test(word));
}

export function splitLine(line: string): SplitLine {
  const normalized = line.replace(/\s+/g, " ").trim();
  const header = HEADER_PATTERN.exec(normalized);
  const body = header === null ? normalized : normalized.slice(header[0].length);
  const segments = splitTopLevel(body, (rest) => (rest.startsWith(",") ? 1 : plusWidth(rest)));
  const parts: RawPart[] = [];
  for (const piece of segments) {
    const segment = piece.text.trim();
    const joiner: Joiner = piece.separator === "" ? "start" : piece.separator === "+" ? "+" : ",";
    const previous = parts[parts.length - 1];
    if (segment.length === 0) {
      continue;
    }
    if (previous !== undefined && isNote(segment)) {
      const glue = joiner === "+" ? " + " : ", ";
      const carried = parenGroups(segment)
        .map((group) => ` (${group})`)
        .join("");
      parts[parts.length - 1] = {
        ...previous,
        display: `${previous.display}${glue}${segment}`,
        body: `${previous.body}${carried}`,
      };
    } else {
      parts.push({ display: segment, body: segment, joiner });
    }
  }
  return { header: header === null ? null : (header[1] ?? null), parts };
}

export function extractParens(text: string): Parens {
  const { outside, groups } = scanParens(text);
  let weight: Quantity | null = null;
  const alternatives: string[] = [];
  const notes: string[] = [];
  for (const group of groups) {
    const orMatch = /^or\s+/i.exec(group);
    const weightMatch = /^(?:about\s+)?(.+?)\s*(g|kg|ml|l)$/i.exec(group);
    const weightAmount = weightMatch === null ? null : parseAmount(weightMatch[1] ?? "");
    const weightMeasure = weightMatch === null ? null : measureFromWord(weightMatch[2] ?? "");
    if (orMatch !== null) {
      for (const piece of splitTopLevel(group.slice(orMatch[0].length), plusWidth)) {
        if (piece.text.trim().length > 0) {
          alternatives.push(piece.text.trim());
        }
      }
    } else if (
      weight === null &&
      weightAmount !== null &&
      weightAmount.rest === "" &&
      weightMeasure !== null
    ) {
      weight = { amount: weightAmount.amount, measure: weightMeasure };
    } else {
      notes.push(group);
    }
  }
  return { text: outside.replace(/\s+/g, " ").trim(), weight, alternatives, notes };
}

export function stripServingPhrase(text: string): string {
  return text.replace(SERVING_PHRASE_PATTERN, "").trim();
}

export function splitOptions(text: string): string[] {
  return text
    .split(/\s+or\s+|(?<=[A-Za-z])\/(?=[A-Za-z])/i)
    .map((option) => option.trim())
    .filter((option) => option.length > 0);
}

export function splitConjunctions(text: string): string[] {
  return text
    .split(/\s+(?:and|in)\s+/i)
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0);
}

function trailingMeasure(word: string): Measure | null {
  const measure = MEASURE_WORDS.get(word) ?? null;
  return measure === null || NON_TRAILING_MEASURES.has(measure) ? null : measure;
}

export function strippedKeys(name: string): string[] {
  let words = nameKey(name)
    .split(" ")
    .filter((word) => word.length > 0);
  const keys: string[] = [];
  while (words.length > 0) {
    keys.push(words.join(" "));
    const first = words[0] ?? "";
    if (words.length > 1 && (STRIP_WORDS.has(first) || MEASURE_WORDS.has(first))) {
      words = words.slice(1);
    } else {
      break;
    }
  }
  return keys;
}

export function nameVariants(name: string): NameVariant[] {
  const variants: NameVariant[] = [];
  for (const key of strippedKeys(name)) {
    variants.push({ key, impliedMeasure: null });
    const words = key.split(" ");
    const measure = trailingMeasure(words[words.length - 1] ?? "");
    if (measure !== null && words.length > 1) {
      variants.push({ key: words.slice(0, -1).join(" "), impliedMeasure: measure });
    }
  }
  return variants;
}
