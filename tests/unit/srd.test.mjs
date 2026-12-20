import { test, expect } from "vitest";
import { digest, project, credit } from "../../scripts/srd-projection.mjs";
import { prepare, rehearse } from "../../scripts/stage-beta.mjs";
import manifest from "../../sources.lock.json" with { type: "json" };

function fixture() {
  const pages = Array(364).fill("");
  pages[106] = "Lume\nLevel 2 Evocation (Test)\nCasting Time: Test";
  pages[208] = "Anello\nRing, Rare";
  pages[257] =
    "Sentinella\nTipo\nAC 14 Initiative +1\nHP 8 (1d8)\nCR 1/2 (XP 100)";
  const entries = [
    ["spell", "XPHB", { name: "Lume", level: 2, school: "V" }],
    ["item", "XDMG", { name: "Anello", rarity: "rare" }],
    [
      "monster",
      "XMM",
      { name: "Sentinella", ac: [14], hp: { average: 8 }, cr: "1/2" },
    ],
  ].map(([kind, source, record], index) => ({
    source,
    kind,
    id: kind + "-" + index,
    path: "synthetic.json",
    index,
    record: {
      ...record,
      source,
      srd52: true,
      entries: ["testo da escludere"],
      image: "privata",
    },
  }));
  return { entries, pages };
}

test("seleziona solo valori presenti nello stesso blocco e scarta le ambiguità", () => {
  const { entries, pages } = fixture();
  const { rows } = project(entries, pages);
  expect(rows.map((r) => r.fields)).toEqual([
    { level: 2, school: "Evocation" },
    { rarity: "rare" },
    { ac: 14, hp: 8, cr: "1/2" },
  ]);
  expect(JSON.stringify(rows)).not.toMatch(/escludere|privata/);
  pages[107] = pages[106];
  entries[1].record.rarity = "common";
  entries[2].record.hp.average = 80;
  expect(project(entries, pages).rows).toEqual([]);
});

test("rifiuta copie, dati senza indicatore, altre fonti e attribuzioni assenti", () => {
  const { entries, pages } = fixture();
  entries[0].record._copy = {};
  entries[1].record.srd52 = false;
  entries[2].record.source = "MM";
  expect(project(entries, pages).rows).toEqual([]);
  expect(() => credit("Test")).toThrow();
});

test("valida permessi e impronte prima di attivare e ritirare il pacchetto in memoria", async () => {
  const { entries, pages } = fixture();
  const { rows } = project(entries, pages);
  const notice = "SRD 5.2.1 · esempio sintetico";
  const lock = {
    ...manifest.beta,
    count: 3,
    projectionSha256: digest(JSON.stringify(rows)),
    attributionSha256: digest(notice),
  };
  for (const delta of [
    { scope: "test" },
    { revoked: true },
    { holder: "" },
    { expires: "2020-01-01" },
    { changes: "" },
    { revision: "main" },
  ]) {
    expect(() => prepare(rows, notice, { ...lock, ...delta })).toThrow();
  }
  expect(() => prepare(rows, notice)).toThrow();
  expect(() => prepare(rows, notice + "x", lock)).toThrow();
  expect(() => prepare(rows.slice().reverse(), notice, lock)).toThrow();
  const bundle = prepare(rows, notice, lock);
  expect(prepare(rows, notice, lock)).toEqual(bundle);
  await rehearse(bundle, rows);
}, 30000);
