import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const clientDir = ".next/static";

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

function fail(message: string): never {
  console.log(`not ok S6.4 the production client bundle holds no server secret: ${message}`);
  process.exit(1);
}

if (secret.length < 20) {
  fail("SUPABASE_SECRET_KEY is not set, so there is nothing to search for");
}
if (!existsSync(clientDir)) {
  fail("no production build found, run pnpm build first");
}

const needles = [secret, "SUPABASE_SECRET_KEY", "sb_secret_", "service_role"];
const files = filesUnder(clientDir);
const hits = files.flatMap((file) => {
  const text = readFileSync(file, "latin1");
  return needles
    .filter((needle) => text.includes(needle))
    .map((needle) => `${file} contains ${needle.slice(0, 12)}`);
});

if (hits.length > 0) {
  fail(hits.join("; "));
}
console.log(`ok S6.4 the production client bundle holds no server secret (${files.length} files searched)`);
