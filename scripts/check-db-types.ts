import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const committed = readFileSync("lib/database.types.ts", "utf8");
const generated = execFileSync("supabase", ["gen", "types", "typescript", "--local"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});

if (generated.trim() === "") {
  console.error(
    "db types check: supabase returned no types. Is the local stack running? Run: supabase start",
  );
  process.exit(1);
}
if (generated !== committed) {
  console.error("db types check: lib/database.types.ts is out of date. Run: pnpm db:types");
  process.exit(1);
}
console.log("database types are up to date");
