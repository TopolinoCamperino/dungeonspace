import { test, expect } from "vitest";
import { toolChoices, toolKey } from "../../packages/domain/tools";
import { guidance, type Source } from "../../packages/domain/guidance";
import { rankKey } from "../../packages/domain/creation";
const catalog = [
  { category: "baseitem", itemType: "INS|XPHB", label: "Lute" },
  { category: "item", itemType: "INS|XDMG", label: "Horn of Blasting" },
  { category: "baseitem", itemType: "AT|XPHB", label: "Smith's Tools" },
  { category: "item", itemType: "GS|XPHB", label: "Dice Set" },
  { category: "itemGroup", itemType: "GS|XPHB", label: "Gaming Set" },
  { category: "item", itemType: "T|XPHB", label: "Thieves' Tools" },
];
test("le liste alternative concedono un solo strumento e i set da gioco escludono le categorie generiche", () => {
  const monk: Source = {
    category: "class",
    label: "Monk",
    entry: "m",
    startingProficiencies: {
      toolProficiencies: [{ anyArtisansTool: 1 }, { anyMusicalInstrument: 1 }],
    },
  };
  const soldier: Source = {
    category: "background",
    label: "Soldier",
    entry: "s",
    toolProficiencies: [{ anyGamingSet: 1 }],
  };
  const { slots } = toolChoices(catalog, [monk, soldier], {});
  expect(slots.map((s) => s.options.map((t) => t.name))).toEqual([
    ["Lute", "Smith's Tools"],
    ["Dice Set"],
  ]);
  expect(slots.every((s) => s.missing)).toBe(true);
});
test("le scelte di Skilled condividono il limite con gli strumenti e rispettano abilità fisse e liste di classe", () => {
  const skilled: Source = { category: "feat", label: "Skilled", entry: "s" };
  const sources: Source[] = [
    skilled,
    {
      category: "class",
      label: "Fighter",
      entry: "f",
      startingProficiencies: {
        skills: [{ choose: { count: 1, from: ["history", "athletics"] } }],
      },
    },
    {
      category: "background",
      label: "Soldier",
      entry: "b",
      skillProficiencies: [{ athletics: true }],
    },
  ];
  const fields = {
    [toolKey(skilled, 0)]: "Lute",
    [toolKey(skilled, 1)]: "Dice Set",
    [rankKey("Atletica")]: "1",
    [rankKey("Arcano")]: "1",
  };
  const tools = toolChoices(catalog, sources, fields);
  expect(tools.shared).toBe(2);
  const g = guidance(sources, fields, new Map(), [], tools.shared);
  expect(g.missingSkills).toBe(1);
  expect(g.canTrain("Storia")).toBe(true);
  expect(g.canTrain("Natura")).toBe(false);
  expect(
    toolChoices(catalog, sources, { ...fields, [toolKey(skilled, 2)]: "Lute" })
      .slots[2].missing,
  ).toBe(true);
});
