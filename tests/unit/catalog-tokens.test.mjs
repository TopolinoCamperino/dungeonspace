import { test, expect } from "vitest";
import { associateTokens } from "../../scripts/catalog-tokens.mjs";

test("token e varianti restano legati alla fonte e alla magia di evocazione", () => {
  const monster = {
    category: "monster",
    name: 'Wolf "Grey"',
    source: "A",
    summonedBySpell: "Call|A",
    altArt: [{ name: "Hunter", source: "A" }],
  };
  const other = { category: "monster", name: "Wolf Grey", source: "B" };
  const spell = { category: "spell", label: "Call", source: "A" };
  const files = [
    "bestiary/tokens/A/Wolf Grey.webp",
    "bestiary/tokens/A/Wolf Grey (Air).webp",
    "bestiary/tokens/A/Hunter.webp",
    "bestiary/A/Wolf Grey.webp",
    "bestiary/tokens/B/Wolf Grey.webp",
  ];
  associateTokens(
    [monster, other, spell],
    (r) => r,
    Object.fromEntries(files.map((f) => [f, true])),
  );
  expect(monster.art).toEqual(files.slice(0, 4));
  expect(spell.art).toEqual(files.slice(0, 3));
  expect(other.art).toEqual(files.slice(4));
});
test("segnala token senza associazione", () => {
  expect(() =>
    associateTokens([], (r) => r, { "bestiary/tokens/A/Orphan.webp": true }),
  ).toThrow(/Orphan/);
});
