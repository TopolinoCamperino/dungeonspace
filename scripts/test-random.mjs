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
        : ".local/books/" + url.slice("/catalog-data/".length) + ".json",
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
// Every failure is listed at once: the manuals are at hand only in the CI.
const failures = [];
for (let seed = 1; seed <= total; seed++)
  try {
    const made = await randomCharacter(
      { rows, rules, read },
      { "Unità di misura": "ft" },
      seeded(seed),
    );
    const { fields } = made;
    const found = problems(made, rows);
    if (found.length)
      failures.push(
        [seed, fields.Classe, fields.Specie, fields.Background, ...found].join(
          " · ",
        ),
      );
    for (const [name, values] of Object.entries(seen)) values.add(fields[name]);
  } catch (error) {
    failures.push(seed + " · " + error.stack);
  }
console.log(failures.slice(0, 40).join("\n"));
assert.equal(failures.length, 0, "Personaggi casuali da correggere");
assert.equal(seen.Classe.size, 13);
assert.equal(seen.Specie.size, 10);
assert.equal(seen.Background.size, 16);
console.log("OK personaggi casuali", total);
