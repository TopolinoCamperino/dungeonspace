import { expect, test } from "vitest";
import type { Source } from "../../packages/domain/guidance";
import {
  randomCharacter,
  type IndexRow,
} from "../../packages/domain/random-character";
import { problems } from "../random-problems";

const rows: IndexRow[] = [];
const records = new Map<string, Record<string, unknown>>();
function entry(
  category: string,
  label: string,
  row: Partial<IndexRow> = {},
  record: Record<string, unknown> = {},
) {
  const id = category + "/" + label;
  rows.push({
    source: "XPHB",
    revision: "a",
    category,
    label,
    entry: id,
    ...row,
  });
  records.set(id, record);
}
const casting = { slots: [2], cantrips: 3, prepared: 4 };
entry(
  "class",
  "Fighter",
  { styleLevel: 1 },
  {
    startingProficiencies: {
      armor: ["light", "medium", "heavy", "shield"],
      weapons: ["simple", "martial"],
    },
    startingEquipment: {
      defaultData: [
        {
          A: [{ item: "chain mail|xphb" }, { item: "greatsword|xphb" }],
          B: [
            { item: "leather armor|xphb" },
            { item: "shortsword|xphb" },
            { item: "scimitar|xphb" },
          ],
          C: [{ value: 15500 }],
        },
      ],
    },
  },
);
entry(
  "class",
  "Wizard",
  { progression: [casting] },
  {
    startingProficiencies: { armor: [], weapons: ["simple"] },
    startingEquipment: {
      defaultData: [
        { A: [{ item: "dagger|xphb", quantity: 2 }], B: [{ value: 5500 }] },
      ],
    },
  },
);
entry("race", "Dwarf");
entry("race", "Dragonborn");
entry(
  "race",
  "Human",
  {},
  { size: ["S", "M"], skillProficiencies: [{ any: 1 }] },
);
entry(
  "background",
  "Sage",
  { grants: ["magic initiate; wizard|xphb"] },
  {
    startingEquipment: [{ A: [{ item: "robe|xphb" }, { value: 800 }] }],
    skillProficiencies: [{ arcana: true, history: true }],
  },
);
entry(
  "background",
  "Soldier",
  { grants: ["alert|xphb"] },
  {
    startingEquipment: [{ A: [{ equipmentType: "setGaming" }] }],
    skillProficiencies: [{ athletics: true, intimidation: true }],
    toolProficiencies: [{ anyGamingSet: 1 }],
  },
);
entry("feat", "Alert", { featType: "O" });
entry("feat", "Tough", { featType: "O" });
for (const name of ["Archery", "Dueling", "Great Weapon Fighting"])
  entry("feat", name, { featType: "FS" });
entry("feat", "Two-Weapon Fighting", { featType: "FS" });
entry(
  "feat",
  "Magic Initiate",
  { featType: "O" },
  {
    additionalSpells: ["Cleric", "Wizard"].map((name) => ({
      name: name + " Spells",
      known: { _: [{ choose: "level=0|class=" + name, count: 2 }] },
      innate: { _: { daily: { 1: [{ choose: "level=1|class=" + name }] } } },
    })),
  },
);
entry("item", "Dice Set", { itemType: "GS|XPHB" });
entry("item", "Robe");
entry(
  "baseitem",
  "Chain Mail",
  { itemType: "HA|XPHB" },
  { ac: 16, strength: "13" },
);
entry("baseitem", "Leather Armor", { itemType: "LA|XPHB" }, { ac: 11 });
for (const [label, weaponCategory, dmg1, ...properties] of [
  ["Greatsword", "martial", "2d6", "H", "2H"],
  ["Shortsword", "martial", "1d6", "F", "L"],
  ["Scimitar", "martial", "1d6", "F", "L"],
  ["Dagger", "simple", "1d4", "F", "L"],
])
  entry(
    "baseitem",
    label,
    { itemType: "M|XPHB", weaponCategory, properties },
    { weaponCategory, dmg1, dmgType: "S", property: properties },
  );
for (let i = 0; i < 9; i++)
  for (const [level, name] of ["Trucchetto", "Magia"].entries())
    entry("spell", name + " " + i, {
      level,
      classes: ["Wizard", "Cleric"],
    });

function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const books = {
  rows,
  read: async (id: string) => records.get(id) ?? {},
  rules: async (links: { entry: string }[]) =>
    links.map(({ entry: id }) => ({
      ...records.get(id),
      ...rows.find((r) => r.entry === id)!,
    })) as Source[],
};

test("ogni personaggio casuale è completo, coerente e pronto a giocare", async () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const made = await randomCharacter(books, {}, seeded(seed * 7919));
    expect(problems(made, rows), "seme " + seed).toEqual([]);
    const { Classe, Specie, Background } = made.fields;
    seen.add(Classe).add(Specie).add(Background);
    // The background always raises the ability the class relies on.
    expect(Classe + Background).not.toBe("WizardSoldier");
    if (made.fields["Armi impugnate"] === "Greatsword")
      expect(made.fields["Talenti aggiuntivi"]).toContain("Great Weapon");
  }
  expect([...seen].sort()).toEqual([
    "Dragonborn",
    "Dwarf",
    "Fighter",
    "Human",
    "Sage",
    "Soldier",
    "Wizard",
  ]);
});

test("lo stesso caso produce lo stesso personaggio, uno diverso lo cambia", async () => {
  const one = await randomCharacter(books, {}, seeded(5));
  const same = await randomCharacter(books, {}, seeded(5));
  const other = await randomCharacter(books, {}, seeded(6));
  expect(same.fields).toEqual(one.fields);
  expect(other.fields).not.toEqual(one.fields);
});

test("un set da gioco dato senza competenza entra nella dotazione", async () => {
  const soldier = records.get("background/Soldier")!;
  const { toolProficiencies } = soldier;
  delete soldier.toolProficiencies;
  const made = await randomCharacter(
    {
      ...books,
      rows: rows.filter((r) => r.label !== "Sage" && r.label !== "Wizard"),
    },
    {},
    seeded(4),
  );
  soldier.toolProficiencies = toolProficiencies;
  expect(made.fields.Equipaggiamento).toContain("Dice Set");
  expect(made.fields.Strumenti).toBe("");
  expect(made.fields["Oggetto dotazione · background"]).toBe("Dice Set");
});

test("un mago ha libro, preparazioni e trucchetti al completo", async () => {
  const onlyWizard = {
    ...books,
    rows: rows.filter((r) => r.label !== "Fighter"),
  };
  const { fields, library } = await randomCharacter(onlyWizard, {}, seeded(3));
  const spells = library.filter((l) => l.category === "spell");
  // Three cantrips and six spells of the class, then two and one of the feat.
  expect(spells.filter((l) => l.level === 0)).toHaveLength(5);
  expect(spells.filter((l) => l.level === 1)).toHaveLength(7);
  expect(fields["Incantesimo preparato · righe"]).toBe("4");
  expect(fields["Slot 1 totali"]).toBe("2");
});
