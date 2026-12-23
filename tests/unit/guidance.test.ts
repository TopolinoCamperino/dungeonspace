import { characterOptions } from "../../packages/domain/character-options";
import { test, expect } from "vitest";
import { guidance, type Source } from "../../packages/domain/guidance";
import { checkMagic, modeKey, spellList } from "../../packages/domain/magic";
import { checkBonus, rankKey } from "../../packages/domain/creation";

const druid: Source = {
  category: "class",
  entry: "d",
  label: "Druid",
  progression: [{ slots: [2], cantrips: 2, prepared: 4 }],
  startingProficiencies: { armor: ["light", "shield"] },
  additionalSpells: [{ prepared: { "1": ["animal|xphb"] } }],
};
const race: Source = {
  category: "race",
  entry: "elf",
  label: "Elf",
  additionalSpells: [
    {
      name: "Drow",
      known: { "1": ["lights|xphb#c"] },
      innate: { "3": { daily: { "1": ["fire|xphb"] } } },
    },
    { name: "High Elf", known: { "1": [{ choose: "level=0|class=Wizard" }] } },
  ],
};
const feat: Source = {
  category: "feat",
  entry: "m",
  label: "Magic Initiate",
  additionalSpells: ["Cleric", "Wizard"].map((c) => ({
    name: c + " Spells",
    known: { _: [{ choose: "level=0|class=" + c, count: 2 }] },
    innate: { _: { daily: { "1": [{ choose: "level=1|class=" + c }] } } },
  })),
};
const fields = {
  Classe: "Druid",
  Specie: "Elf",
  Livello: "1",
  "Opzione · Elf": "High Elf",
  "Opzione · Magic Initiate": "Cleric Spells",
  "Slot 1 totali": "2",
  [modeKey]: "Guidata",
};
const spells = spellList(
  {},
  [
    { label: "Both", level: 0, classes: ["Wizard", "Druid"] },
    { label: "Wizard only", level: 0, classes: ["Wizard"] },
    { label: "Animal", level: 1, classes: ["Druid"] },
    { label: "Divine", level: 1, classes: ["Cleric"] },
  ],
  new Map(),
);

test("una magia condivisa libera il posto per la scelta esclusiva e non consuma due fonti", () => {
  const g = guidance([druid, race, feat], fields, spells);
  expect(g.assigned.get("both")).toBe("Classe");
  expect(g.assigned.get("wizard only")).toBe("Elf");
  expect(g.assigned.get("divine")).toBe("Magic Initiate");
  expect(g.assigned.get("animal")).toBe("Druid");
  expect(g.canAdd({ label: "Second", level: 1, classes: ["Cleric"] })).toBe(
    false,
  );
  expect(checkMagic(fields, spells, g).errors).toEqual([]);
  expect(g.assigned.size).toBe(4);
});
test("cambio di stirpe e talento conserva la bozza, ricalcola i limiti e rispetta la fonte esplicita", () => {
  const changed = guidance(
    [druid, race],
    { ...fields, "Opzione · Elf": "Drow" },
    spells,
  );
  expect(changed.invalid).toEqual(["Wizard only", "Divine"]);
  expect(changed.fixed.has("lights")).toBe(true);
  expect(changed.fixed.has("fire")).toBe(false);
  expect(
    guidance(
      [druid, race],
      { ...fields, Livello: "3", "Opzione · Elf": "Drow" },
      spells,
    ).fixed.has("fire"),
  ).toBe(true);
  expect(spells.size).toBe(4);
  const pinned = {
    ...fields,
    "Incantesimo preparato · righe": "1",
    "Incantesimo preparato 1 · Nome": "Both",
    "Incantesimo preparato 1 · Origine magia": "Specie",
  };
  expect(guidance([druid, race, feat], pinned, spells).invalid).toContain(
    "Wizard only",
  );
  expect(guidance([druid, race, feat], fields, spells).invalid).toEqual([]);
});
test("il background fissa la lista di Iniziato, senza estendere tutte le liste", () => {
  const bg = {
    category: "background",
    label: "Acolyte",
    entry: "a",
    grants: ["magic initiate; cleric|xphb"],
  };
  const g = guidance(
    [bg, feat],
    { ...fields, "Opzione · Magic Initiate": "Wizard Spells" },
    new Map(),
  );
  expect(g.variants).toEqual([]);
  expect(g.canAdd(spells.get("divine")!)).toBe(true);
  expect(g.canAdd(spells.get("wizard only")!)).toBe(false);
});
test("la sottoclasse attiva la progressione e la lista espansa al livello indicato", () => {
  const fighter: Source = {
    entry: "f",
    label: "Fighter",
    category: "class",
    subclassLevel: 5,
  };
  const sub: Source = {
    entry: "s",
    label: "Test",
    category: "subclass",
    className: "Fighter",
    additionalSpells: [
      { expanded: { "5": [{ all: "level=1|class=Cleric" }] } },
    ],
    subclassTableGroups: [{ rowsSpellProgression: [[], [], [], [], [2]] }],
    preparedSpellsProgression: [0, 0, 0, 0, 2],
  };
  const at = (n: number) =>
    guidance([fighter, sub], { Livello: String(n) }, new Map());
  expect(at(4).canAdd(spells.get("divine")!)).toBe(false);
  expect(at(5).canAdd(spells.get("divine")!)).toBe(true);
  expect(at(5).progress?.slots).toEqual([2]);
});
test("ordini, equipaggiamento e competenze restano distinti", () => {
  const f = {
    ...fields,
    Ordine: "Magician",
    Intelligenza: "10",
    Saggezza: "16",
    [rankKey("Arcano")]: "1",
    [rankKey("Natura")]: "1",
  };
  const g = guidance([druid], f, new Map(), ["Atletica"]);
  expect(checkBonus(f, "Arcano", "Intelligenza")).toBe(5);
  expect(g.progress?.cantrips).toBe(3);
  expect(g.untrained({ itemType: "MA|XPHB" })).toBe(true);
  expect(g.canTrain("Atletica")).toBe(true);
  expect(g.canTrain("Percezione")).toBe(false);
  expect(g.canMaster("Arcano")).toBe(false);
  const w = guidance([druid], { ...f, Ordine: "Warden" }, new Map());
  expect(w.untrained({ itemType: "MA|XPHB" })).toBe(false);
  expect(w.untrained({ weaponCategory: "martial" })).toBe(false);
  expect(w.untrained({ itemType: "HA|XPHB" })).toBe(true);
});
test("le scelte di specie rispettano la propria lista e la maestria già scelta resta correggibile", () => {
  const rogue = { entry: "r", category: "class", label: "Rogue" };
  const changeling = {
    entry: "c",
    category: "race",
    label: "Changeling",
    skillProficiencies: [
      { choose: { count: 2, from: ["performance", "persuasion"] } },
    ],
  };
  const g = guidance(
    [rogue, changeling],
    { Livello: "1", [rankKey("Furtività")]: "2", [rankKey("Inganno")]: "2" },
    new Map(),
  );
  expect(g.canTrain("Intrattenere")).toBe(true);
  expect(g.canTrain("Natura")).toBe(false);
  expect(g.canMaster("Inganno")).toBe(true);
  expect(g.canMaster("Furtività")).toBe(true);
  expect(g.canMaster("Percezione")).toBe(false);
});

test("requisiti di equipaggiamento e capacità dipendono da classe, ordine e livello", () => {
  const option = {
    category: "feat",
    label: "Test",
    source: "XPHB",
    featType: "G",
    featRequirements: [{ proficiency: [{ armor: "medium" }] }],
  };
  const cls = { category: "class", label: "Druid", source: "XPHB" };
  const options = (Ordine: string) =>
    characterOptions(
      [cls],
      "Druid",
      4,
      "",
      {},
      [],
      guidance([druid], { ...fields, Ordine }, new Map()),
    );
  expect(options("Warden").feat(option, true)).toBe(true);
  expect(options("Magician").feat(option, true)).toBe(false);
  expect(
    options("Warden").requirements({
      ...option,
      featRequirements: [{ className: "Warlock", level: 2 }],
    }),
  ).toBe(false);
  expect(
    options("Warden").requirements({
      ...option,
      featRequirements: [{ className: "Druid", level: 5 }],
    }),
  ).toBe(false);
});
