import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runnerImport } from "vite";

// Many random characters from the real manuals, without a browser. Each of
// them has to pass the checks that the guided creation makes before saving.
globalThis.fetch = async (url) =>
  new Response(
    readFileSync(
      url === "/catalog.json"
        ? "dist/catalog.json"
        : ".local/books/" + url.slice("/catalog-data/".length),
    ),
  );
const load = async (path) => (await runnerImport(path)).module;
const books = await load("./apps/web/static-catalog.ts");
const { randomCharacter } = await load("./packages/domain/random-character.ts");
const { problems } = await load("./tests/random-problems.ts");
books.configureBooks(async () => "test");

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The manuals do not change, so each entry is read once.
const memo = (load) => {
  const seen = new Map();
  return (key) => {
    if (!seen.has(key)) seen.set(key, load(key));
    return seen.get(key);
  };
};
const rows = await books.sheetIndex();
const read = memo(async (entry) => (await books.readDetail(entry)).record);
const rule = memo((key) => books.characterRules([JSON.parse(key)]));
const rules = async (links) =>
  (await Promise.all(links.map((l) => rule(JSON.stringify(l))))).flat();
const total = Number(process.argv[2] ?? 200);
const seen = { Classe: new Set(), Specie: new Set(), Background: new Set() };
for (let seed = 1; seed <= total; seed++) {
  const made = await randomCharacter(
    { rows, rules, read },
    { "Unità di misura": "ft" },
    seeded(seed),
  );
  const { fields } = made;
  const who = [seed, fields.Classe, fields.Specie, fields.Background].join(" ");
  assert.deepEqual(problems(made, rows), [], who);
  for (const [name, values] of Object.entries(seen)) values.add(fields[name]);
}
assert.equal(seen.Classe.size, 13);
assert.equal(seen.Specie.size, 10);
assert.equal(seen.Background.size, 16);
console.log("OK personaggi casuali", total);
