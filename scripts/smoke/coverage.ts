import { existsSync, readFileSync, writeFileSync } from "node:fs";

type Outcome = {
  readonly id: string;
  readonly title: string;
  readonly passed: boolean;
  readonly seam: string;
};

const EXPECTED: Readonly<Record<string, number>> = { S1: 5, S2: 4, S3: 10, S4: 5, S5: 3, S6: 5 };
const ID = /\bS[1-6]\.\d{1,2}\b/g;

function idsIn(title: string): string[] {
  return [...new Set(title.match(ID) ?? [])];
}

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function tapOutcomes(text: string, seam: string): Outcome[] {
  return text.split("\n").flatMap((line) => {
    const match = /^(ok|not ok)\b(.*)$/.exec(line.trim());
    if (match === null) {
      return [];
    }
    const title = (match[2] ?? "").replace(/^\s*\d*\s*-?\s*/, "");
    return idsIn(title).map((id) => ({ id, title, passed: match[1] === "ok", seam }));
  });
}

function vitestOutcomes(text: string): Outcome[] {
  if (text === "") {
    return [];
  }
  const report: unknown = JSON.parse(text);
  const files = isRecord(report) ? list(report.testResults) : [];
  return files.flatMap((file) =>
    list(isRecord(file) ? file.assertionResults : []).flatMap((result) => {
      if (!isRecord(result)) {
        return [];
      }
      const title = String(result.fullName ?? result.title ?? "");
      return idsIn(title).map((id) => ({ id, title, passed: result.status === "passed", seam: "Vitest" }));
    }),
  );
}

function playwrightOutcomes(text: string): Outcome[] {
  if (text === "") {
    return [];
  }
  const report: unknown = JSON.parse(text);
  const walk = (suite: unknown): Outcome[] => {
    if (!isRecord(suite)) {
      return [];
    }
    const own = list(suite.specs).flatMap((spec) => {
      if (!isRecord(spec)) {
        return [];
      }
      const title = String(spec.title ?? "");
      const runs = list(spec.tests).flatMap((test) => list(isRecord(test) ? test.results : []));
      const ran = runs.length > 0 && runs.every((run) => isRecord(run) && run.status === "passed");
      return idsIn(title).map((id) => ({ id, title, passed: spec.ok === true && ran, seam: "Playwright" }));
    });
    return [...own, ...list(suite.suites).flatMap(walk)];
  };
  return list(isRecord(report) ? report.suites : []).flatMap(walk);
}

const outcomes: Outcome[] = [
  ...tapOutcomes(read(".smoke/clean-clone.txt"), "Shell"),
  ...tapOutcomes(read(".smoke/bundle.txt"), "Shell"),
  ...tapOutcomes(read(".smoke/pgtap.txt"), "pgTAP"),
  ...vitestOutcomes(read(".smoke/vitest.json")),
  ...playwrightOutcomes(read(".smoke/playwright.json")),
];

const expectedIds = Object.entries(EXPECTED).flatMap(([group, count]) =>
  Array.from({ length: count }, (_, index) => `${group}.${index + 1}`),
);

const lines = ["| ID | Result | Tests | Seams |", "| --- | --- | --- | --- |"];
const problems: string[] = [];
for (const id of expectedIds) {
  const mine = outcomes.filter((outcome) => outcome.id === id);
  const failing = mine.filter((outcome) => !outcome.passed);
  const seams = [...new Set(mine.map((outcome) => outcome.seam))].join(", ");
  if (mine.length === 0) {
    problems.push(`${id} has no automated test`);
    lines.push(`| ${id} | MISSING | 0 | |`);
  } else if (failing.length > 0) {
    problems.push(`${id} failed: ${failing.map((outcome) => outcome.title).join("; ")}`);
    lines.push(`| ${id} | FAILED | ${mine.length} | ${seams} |`);
  } else {
    lines.push(`| ${id} | passed | ${mine.length} | ${seams} |`);
  }
}
const unknown = [...new Set(outcomes.map((outcome) => outcome.id))].filter((id) => !expectedIds.includes(id));
for (const id of unknown) {
  problems.push(`${id} is not a smoke test in the build plan`);
}

const report = `${lines.join("\n")}\n`;
writeFileSync(".smoke/coverage.md", report);
console.log(report);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\nsmoke coverage: ${problems.length} problem(s) across ${expectedIds.length} smoke tests`);
  process.exit(1);
}
console.log(`smoke coverage: all ${expectedIds.length} smoke tests have a passing automated test`);
