import { expect, test } from "vitest";
import { groupResults } from "../../apps/web/catalog-groups";

test("ordina le categorie per frequenza e conserva l'ordine delle voci", () => {
  const rows = [
    "language",
    "monster",
    "card",
    "monster",
    "card",
    "monster",
  ].map((category, index) => ({ category, index }));
  const groups = groupResults(rows);
  expect(groups.map((g) => [g.title, g.count])).toEqual([
    ["Mostri", 3],
    ["Carte", 2],
    ["Lingue", 1],
  ]);
  expect(groups[0].entries.map((r) => r.index)).toEqual([1, 3, 5]);
});
test("la pagina successiva mantiene ordine e conteggi della ricerca completa", () => {
  const rows = [
    { category: "monster" },
    { category: "card" },
    { category: "card" },
  ];
  expect(
    groupResults(rows, { monster: 26, card: 2 }).map((g) => [g.title, g.count]),
  ).toEqual([
    ["Mostri", 26],
    ["Carte", 2],
  ]);
  expect(groupResults(rows.slice(0, 2)).map((g) => g.title)).toEqual([
    "Carte",
    "Mostri",
  ]);
});
