import { test, expect } from "vitest";
import { selectBooks, verified } from "../../scripts/beta-books.mjs";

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
    "books.json": { book },
    ...Object.fromEntries(
      book.map(({ id }) => [
        "book/book-" + id.toLowerCase() + ".json",
        { bookData: [{ source: id, id, data: [{}] }] },
      ]),
    ),
    "items.json": { item: book },
    "spells/spells-xphb.json": { spell: book },
    "bestiary/bestiary-xmm.json": { monster: book },
  };
}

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
