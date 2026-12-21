import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { fetchBooks, revision, hashes } from "./beta-books.mjs";
import { completeEntries, loadLore } from "./catalog-details.mjs";
import { indexRows } from "./catalog-index.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };

const entries = completeEntries(await fetchBooks(), await loadLore());
const rows = indexRows(entries)
  .map(({ source, entry, label, description, category }, i) => {
    const { path, index, detail } = entries[i];
    return {
      source,
      entry,
      label,
      description,
      category,
      path,
      index,
      classes: detail.classes,
      features: detail.features,
      lore: detail.lore,
    };
  })
  .sort(
    (a, b) =>
      a.label.localeCompare(b.label, "en") ||
      a.entry.localeCompare(b.entry, "en"),
  );
assert.equal(rows.length, 3450);
assert.equal(new Set(rows.map((r) => r.entry)).size, rows.length);
assert.equal(
  rows.filter((r) => r.category === "subclass").flatMap((r) => r.features)
    .length,
  309,
);
assert.equal(rows.filter((r) => r.lore).length, 541);
await writeFile(
  "dist/catalog.json",
  JSON.stringify({ revision, hashes: { ...hashes, ...fluff }, rows }),
);
console.log("Indice statico verificato", rows.length);
