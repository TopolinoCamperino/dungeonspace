import { test, expect } from "vitest";
import { selectBooks, verified } from "../../scripts/beta-books.mjs";
import extra from "../../scripts/beta-entries.json" with { type: "json" };

function fixture() {
  const book = ["XPHB", "XDMG", "XMM", "PHB", "MM", "DMG", "OTHER"].map(
    (id) => ({
      id,
      source: id,
      name: id,
      contents: [{}],
      published: id === "XMM" ? "2025-02-18" : "2024-01-01",
    }),
  );
  return {
    ...Object.fromEntries(
      Object.entries(extra).map(([path, spec]) => [
        path,
        Object.fromEntries(spec.kinds.map((k) => [k, []])),
      ]),
    ),
    "books.json": { book },
    ...Object.fromEntries(
      book.map(({ id }) => [
        "book/book-" + id.toLowerCase() + ".json",
        { bookData: [{ source: id, id, data: [{}] }] },
      ]),
    ),
    "items.json": { item: book, itemGroup: [] },
    "spells/spells-xphb.json": { spell: book },
    "bestiary/bestiary-xmm.json": { monster: book },
  };
}

test("indicizza le copie locali e distingue mazzi, pantheon e gruppi di tabelle", () => {
  const f = fixture();
  const source = "XDMG";
  const deck = { name: "Mazzo", source, page: 5 };
  const copy = { name: "Variante", source, _copy: { name: deck.name, source } };
  f["decks.json"].deck.push(deck, copy);
  f["decks.json"].card.push({ name: "Carta", set: deck.name, source });
  f["deities.json"].deity.push({ name: "Sole", pantheon: "Est", source });
  f["generated/gendata-tables.json"].tableGroup.push({ name: "Tiri", source });
  f["book/book-xdmg.json"].bookData[0].data[0] = {
    entries: [
      "{@card Carta|Mazzo|XDMG} {@deity Sole|Est|XDMG} {@table Tiri|XDMG} {@card Carta|Altro|XDMG}",
    ],
  };
  const { entries, references } = selectBooks(f);
  expect(entries.find((e) => e.label === copy.name).page).toBe(5);
  expect(references.counts).toMatchObject({ resolved: 3, missing: 1 });
  copy._copy.source = "DMG";
  expect(() => selectBooks(f)).toThrow(/Dipendenza/);
});

test("isola i tre manuali revisionati e conserva i riferimenti di origine", () => {
  const files = fixture();
  const result = selectBooks(files);
  expect(result).toEqual(selectBooks(files));
  expect(result.scope).toBe("private-review");
  expect(result.books.map((b) => b.source)).toEqual(["XPHB", "XDMG", "XMM"]);
  expect(result.books[2]).toMatchObject({
    published: "2025-02-18",
    edition: 2024,
  });
  expect(result.entries.map((e) => e.source)).toEqual([
    "XPHB",
    "XMM",
    "XPHB",
    "XDMG",
    "XMM",
  ]);
  for (const entry of result.entries)
    expect(files[entry.path][entry.kind][entry.index]).toEqual(entry.record);
});

test("rifiuta dati alterati, capitoli mancanti e fonti discordanti", () => {
  expect(() => verified("books.json", Buffer.from("{}"))).toThrow(/inatteso/);
  const files = fixture();
  files["book/book-xphb.json"].bookData[0].source = "PHB";
  expect(() => selectBooks(files)).toThrow(/XPHB/);
  const partial = fixture();
  partial["book/book-xmm.json"].bookData[0].data = [];
  expect(() => selectBooks(partial)).toThrow(/XMM/);
});

test("distingue gli indici tra file e risolve capacità con nome, classe e livello", () => {
  const f = fixture();
  for (const name of ["bard", "wizard"]) {
    const file = f["class/class-" + name + ".json"];
    file.class.push({
      name,
      source: "XPHB",
      classFeatures: [
        "Test|" + name + "|XPHB|2",
        { classFeature: "Test|" + name + "|XPHB|3|XPHB" },
      ],
    });
    for (const level of [2, 3])
      file.classFeature.push({
        name: "Test",
        source: "XPHB",
        classSource: "XPHB",
        className: name,
        level,
      });
  }
  const { references, entries } = selectBooks(f);
  expect(new Set(references.links.map((l) => l.target.id)).size).toBe(4);
  expect(entries[0].id).toBe("spell-0");
  f["class/class-bard.json"].classFeature[0].classSource = "PHB";
  expect(() => selectBooks(f)).toThrow(/Dipendenza/);
});

test("traccia i rimandi nei capitoli senza usare fonti implicite o esterne", () => {
  const f = fixture();
  f["book/book-xphb.json"].bookData[0].data[0] = {
    entries: [
      "{@spell XPHB|XPHB} {@spell XPHB|PHB} {@spell XPHB} {@item assente|XDMG} {@table test|XMM}",
      "{@item prova|XDMG} {@creature XMM|XMM}",
    ],
  };
  f["magicvariants.json"].magicvariant.push(
    { name: "prova", inherits: { source: "XDMG", page: 1 } },
    { name: "extra", inherits: { source: "DMG" } },
  );
  const { references, entries } = selectBooks(f);
  expect(entries.filter((e) => e.kind === "magicvariant")).toHaveLength(1);
  expect(references.counts).toEqual({
    resolved: 3,
    external: 1,
    unqualified: 1,
    missing: 1,
    unsupported: 1,
    ambiguous: 0,
  });
  expect(references.links[0]).toMatchObject({
    from: "XPHB",
    location: "/bookData/0/data/0/entries/0",
    target: { source: "XPHB", id: "spell-0" },
  });
  for (const link of references.links.filter((l) => l.status !== "resolved"))
    expect(link).not.toHaveProperty("target");
  f["items.json"].itemGroup.push({ name: "prova", source: "XDMG" });
  expect(selectBooks(f).references.counts.ambiguous).toBe(1);
  f["magicvariants.json"].magicvariant[0].source = "DMG";
  expect(() => selectBooks(f)).toThrow(/incoerente/);
});
