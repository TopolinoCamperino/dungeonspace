import assert from "node:assert/strict";
import kinds from "../packages/domain/catalog-kinds.json" with { type: "json" };

export function indexRows(entries) {
  return entries.map(({ kind, source, id, label, page, record }) => {
    assert(
      (Number.isInteger(page) && page > 0) ||
        ["itemEntry", "languageScript", "table", "chapter"].includes(kind),
    );
    assert(kinds[kind]);
    const fields = [kinds[kind]];
    if (page) fields.push("p. " + page);
    if (record.set) fields.push(record.set);
    if (record.pantheon) fields.push(record.pantheon);
    if (record.rarity) fields.push("Rarità " + record.rarity);
    if (record.className) fields.push(record.className);
    if (record.subclassShortName) fields.push(record.subclassShortName);
    if (kind.endsWith("Feature")) fields.push("Livello " + record.level);
    if (kind === "spell") fields.push("Livello " + record.level);
    if (kind === "monster" && record.cr != null)
      fields.push("GS " + (record.cr.cr ?? record.cr));
    return {
      source,
      dm_only: source !== "XPHB",
      entry: id,
      label,
      description: fields.join(" · "),
      category: kind,
    };
  });
}
