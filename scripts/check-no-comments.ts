import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import ts from "typescript";

type Finding = { readonly file: string; readonly line: number; readonly text: string };

const SCRIPT_KINDS: Readonly<Record<string, ts.ScriptKind>> = {
  ".ts": ts.ScriptKind.TS,
  ".mts": ts.ScriptKind.TS,
  ".tsx": ts.ScriptKind.TSX,
  ".js": ts.ScriptKind.JS,
  ".mjs": ts.ScriptKind.JS,
  ".cjs": ts.ScriptKind.JS,
  ".jsx": ts.ScriptKind.JSX,
};

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

function firstLine(text: string): string {
  return (text.split("\n")[0] ?? "").slice(0, 80);
}

function scriptComments(file: string, text: string, kind: ts.ScriptKind): Finding[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const seen = new Map<number, Finding>();
  const record = (ranges: readonly ts.CommentRange[] | undefined) => {
    for (const range of ranges ?? []) {
      seen.set(range.pos, {
        file,
        line: lineOf(text, range.pos),
        text: firstLine(text.slice(range.pos, range.end)),
      });
    }
  };
  const visit = (node: ts.Node) => {
    if (node.kind !== ts.SyntaxKind.JsxText) {
      record(ts.getLeadingCommentRanges(text, node.getFullStart()));
      record(ts.getTrailingCommentRanges(text, node.getEnd()));
    }
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  return [...seen.values()];
}

function blankOut(text: string, pattern: RegExp): string {
  return text.replace(pattern, (match) => match.replace(/[^\n]/g, " "));
}

function markerComments(file: string, text: string, bare: string, marker: RegExp): Finding[] {
  return [...bare.matchAll(marker)].map((match) => ({
    file,
    line: lineOf(text, match.index),
    text: firstLine(text.slice(match.index)),
  }));
}

function sqlComments(file: string, text: string): Finding[] {
  const bare = blankOut(blankOut(text, /'(?:[^']|'')*'/g), /"(?:[^"]|"")*"/g);
  return markerComments(file, text, bare, /--|\/\*/g);
}

function cssComments(file: string, text: string): Finding[] {
  const bare = blankOut(blankOut(text, /"(?:[^"\\]|\\.)*"/g), /'(?:[^'\\]|\\.)*'/g);
  return markerComments(file, text, bare, /\/\*/g);
}

function hashComments(file: string, text: string): Finding[] {
  return text.split("\n").flatMap((line, index) => {
    const isShebang = index === 0 && line.startsWith("#!");
    if (isShebang) {
      return [];
    }
    const unescaped = line.replace(/\\./g, "  ");
    const bare = blankOut(blankOut(unescaped, /"[^"]*"/g), /'[^']*'/g);
    return /(^|\s)#(\s|$|[A-Za-z])/.test(bare)
      ? [{ file, line: index + 1, text: line.trim().slice(0, 80) }]
      : [];
  });
}

const HASH_COMMENT_EXTENSIONS = [".sh", ".toml", ".yaml", ".yml"];
const HASH_COMMENT_NAMES = [".gitignore", ".prettierignore", ".editorconfig", ".env.example", ".nvmrc"];

function commentsIn(file: string): Finding[] {
  const extension = extname(file);
  const kind = SCRIPT_KINDS[extension];
  const usesHash =
    HASH_COMMENT_EXTENSIONS.includes(extension) ||
    HASH_COMMENT_NAMES.includes(basename(file)) ||
    (file.startsWith(".husky/") && extension === "");
  if (kind === undefined && ![".sql", ".css"].includes(extension) && !usesHash) {
    return [];
  }
  const text = readFileSync(file, "utf8");
  if (kind !== undefined) {
    return scriptComments(file, text, kind);
  }
  if (extension === ".sql") {
    return sqlComments(file, text);
  }
  if (extension === ".css") {
    return cssComments(file, text);
  }
  return hashComments(file, text);
}

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file !== "");

const findings = files.flatMap(commentsIn);
for (const finding of findings) {
  console.error(`${finding.file}:${finding.line}: comment found: ${finding.text}`);
}
if (findings.length > 0) {
  console.error(`\n${findings.length} comment(s) in code files. Notes belong in GLOSSARY.md or docs/adr/.`);
  process.exit(1);
}
console.log(`no comments in ${files.length} files`);
