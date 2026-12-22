import { characterOptions } from "./character-options.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { fetchBooks, revision, hashes } from "./beta-books.mjs";
import { completeEntries, loadLore } from "./catalog-details.mjs";
import { indexRows } from "./catalog-index.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };

const library = await fetchBooks();
const entries = completeEntries(library, await loadLore());
const targets = new Map(entries.map((e) => [e.id, e]));
const references = {};
for (const { type, uid, target, location } of library.references.links) {
  if (
    !target ||
    !/\/(optionalfeature|feat|classFeature|subclassFeature)$/.test(location)
  )
    continue;
  const { id, label, record } = targets.get(target.id);
  references[type + "|" + uid] = {
    entry: id,
    label,
    requirements:
      type === "optfeature"
        ? record.prerequisite
            ?.map((p) =>
              [
                p.level && p.level.class.name + " · Livello " + p.level.level,
                ...(p.spell?.map((s) => s.entrySummary) ?? []),
                ...(p.optionalfeature?.map((s) =>
                  s.split("|")[0].replace(/\b\w/g, (c) => c.toUpperCase()),
                ) ?? []),
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join(" / ")
        : undefined,
  };
}
const rows = indexRows(entries)
  .map(({ source, entry, label, description, category }, i) => {
    const { path, index, detail, record } = entries[i];
    return {
      source,
      entry,
      label: category === "itemProperty" ? record.entries[0].name : label,
      code: record.abbreviation,
      group: record.set ?? record.pantheon,
      itemType: ["item", "baseitem", "itemGroup"].includes(category)
        ? record.type
        : undefined,
      script: category === "language" ? record.script : undefined,
      description,
      category,
      path,
      index,
      ...characterOptions(category, record),
      className: category === "subclass" ? record.className : undefined,
      level: category === "spell" ? record.level : undefined,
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
for (const cls of rows.filter((r) => r.category === "class")) {
  assert.equal(rows.filter((r) => r.className === cls.label).length, 4);
  assert(
    rows.some(
      (r) =>
        r.category === "classFeature" && r.label === cls.label + " Subclass",
    ),
  );
  if (rows.some((r) => r.classes?.includes(cls.label))) {
    const feature = cls.label === "Warlock" ? "Pact Magic" : "Spellcasting";
    assert(
      rows.some(
        (r) =>
          r.path === cls.path &&
          r.category === "classFeature" &&
          r.label === feature,
      ),
    );
  }
}
assert.equal(new Set(rows.map((r) => r.entry)).size, rows.length);
assert.equal(
  rows.filter((r) => r.category === "subclass").flatMap((r) => r.features)
    .length,
  309,
);
assert.equal(rows.filter((r) => r.lore).length, 541);
await mkdir(".local", { recursive: true });
await writeFile(
  ".local/catalog-base.json",
  JSON.stringify({
    revision,
    hashes: { ...hashes, ...fluff },
    rows,
    references,
  }),
);
console.log("Indice statico verificato", rows.length);
