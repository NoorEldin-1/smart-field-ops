// Fails the build when any English key is missing or empty in Arabic (spec 2.4).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "messages");
const en = JSON.parse(readFileSync(join(dir, "en.json"), "utf8"));
const ar = JSON.parse(readFileSync(join(dir, "ar.json"), "utf8"));

const flat = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const arMap = new Map(flat(ar));
const problems = flat(en)
  .filter(([k]) => !arMap.has(k) || String(arMap.get(k)).trim() === "")
  .map(([k]) => k);
const extra = [...arMap.keys()].filter((k) => !new Map(flat(en)).has(k));

if (problems.length || extra.length) {
  if (problems.length) console.error(`Missing or empty Arabic strings (${problems.length}):\n  ${problems.join("\n  ")}`);
  if (extra.length) console.error(`Arabic keys with no English source (${extra.length}):\n  ${extra.join("\n  ")}`);
  process.exit(1);
}
console.log(`i18n ok: ${arMap.size} keys in English and Arabic`);
