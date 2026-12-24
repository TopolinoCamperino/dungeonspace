import { expect, test } from "vitest";
import { automaticMagic, campaignLevels, checkMagic, modeKey, spellList } from "../../packages/domain/magic";
import { classes, type Fields } from "../../packages/domain/creation";

const mage = {
  Classe: "Mago", Livello: "1", [modeKey]: "Guidata", "Slot 1 totali": "2",
};
function prepare(...levels: number[]) {
  const fields: Fields = { ...mage, "Incantesimo preparato · righe": String(levels.length) };
  levels.forEach((level, i) => {
    const prefix = "Incantesimo preparato " + (i + 1) + " · ";
    fields[prefix + "Nome"] = "Magia " + i;
    fields[prefix + "Livello"] = String(level);
  });
  return fields;
}

test("tutte le classi accettano i propri slot e bloccano quelli extra", () => {
  for (const rule of classes) {
    const f = { ...mage, Classe: rule.names[0], "Slot 1 totali": String(rule.slots ?? 0) };
    expect(checkMagic(f, new Map()).errors).toEqual([]);
    expect(checkMagic({ ...f, "Slot 1 totali": "99" }, new Map()).errors.length).toBe(1);
    expect(checkMagic({ ...f, "Slot 2 totali": "1" }, new Map()).errors.length).toBe(1);
    expect(checkMagic({ ...f, "Slot 1 spesi": "3" }, new Map()).errors.length).toBe(1);
  }
});

test("il mago separa libro, trucchetti e preparazioni, senza contare due volte", () => {
  const list = spellList({}, Array.from({ length: 6 }, (_, i) =>
    ({ label: "Magia " + i, level: 1, classes: ["Wizard"] })), new Map());
  const full = checkMagic(prepare(1,1,1,1,0,0,0), new Map());
  expect(full.errors).toEqual([]);
  expect(full.counters).toContain("Trucchetti 3/3");
  expect(checkMagic(prepare(1,1,1,1), list).counters).toContain("Libro 6/6");
  expect(checkMagic(prepare(1,1,1,1,1), list).errors.join()).toContain("Preparati 5/4");
  list.set("extra", { label: "Extra", level: 1 });
  expect(checkMagic(mage, list).errors.join()).toContain("Libro 7/6");
  expect(checkMagic(prepare(0,0,0,0), new Map()).errors.join()).toContain("Trucchetti 4/3");
});

test("il cambio di modalità non altera le righe e rileva duplicati e livelli", () => {
  const f = prepare(9,9);
  f["Incantesimo preparato 2 · Nome"] = " MAGIA  0 ";
  const before = { ...f };
  const free = { ...f, [modeKey]: "Libera" };
  expect(checkMagic(free, new Map()).errors).toEqual([]);
  const result = checkMagic({ ...free, [modeKey]: "Guidata" }, new Map());
  expect(result.errors.join()).toContain("già preparato");
  expect(result.errors.join()).toContain("livello massimo 1");
  expect(f).toEqual(before);
  expect(checkMagic({ Classe: "Wizard", Livello: "1" }, new Map()).guided).toBe(false);
  expect(checkMagic({ ...mage, Livello: "2" }, new Map()).guided).toBe(false);
});

test("campagna e R2 usano lo stesso riepilogo, le note non valgono come preparazioni", () => {
  const levels = campaignLevels([{ version: "a", entry: "x", description: "Incantesimo · Livello 0 · Luce" }]);
  const a = spellList({ a: { x: "Luce" } }, [], levels);
  const b = spellList({}, [{ label: "Luce", level: 0 }], new Map());
  expect(a.get("luce")?.level).toBe(0);
  expect(checkMagic(mage, a)).toEqual(checkMagic(mage, b));
  expect(checkMagic({ ...mage, Incantesimi: "nota" }, b).review).toContain("Preparati 0/4");
  const wrong = spellList({}, [{ label: "Magia 0", level: 1, classes: ["Bard"] }], new Map());
  const errors = checkMagic(prepare(0), wrong).errors.join();
  expect(errors).toContain("lista di classe");
  expect(errors).toContain("livello del manuale");
});

test("specie, talento e Marchio non consumano preparazioni di classe", () => {
  const f = prepare(0,0,1,0);
  f.Talento = "Magic Initiate";
  f.Specie = "Aasimar";
  for (let i = 1; i <= 3; i++)
    f["Incantesimo preparato " + i + " · Origine magia"] = "Iniziato alla magia";
  f["Incantesimo preparato 4 · Origine magia"] = "Specie";
  f["Incantesimo preparato 4 · Nome"] = "Luce";
  expect(checkMagic(f, new Map()).errors).toEqual([]);
  expect(checkMagic(f, new Map()).counters).toContain("Preparati 0/4");
  expect(checkMagic({ ...f, Talento: "" }, new Map()).errors.length).toBe(2);
  const ranger = { ...prepare(1,1,1), Classe: "Ranger", "Incantesimo preparato 3 · Nome": "Hunter’s Mark" };
  expect(checkMagic(ranger, new Map()).errors).toEqual([]);
});

test("il wizard rimanda le preparazioni ordinarie e conta separatamente quelle automatiche", () => {
  const wizard = {
    Classe: "Wizard",
    Livello: "1",
    [modeKey]: "Guidata",
    "Slot 1 totali": "2",
  };
  expect(checkMagic(wizard, new Map(), undefined, true).review).not.toContain(
    "Preparati 0/4",
  );
  expect(checkMagic(wizard, new Map()).review).toContain("Preparati 0/4");
  const druid = {
    ...wizard,
    Classe: "Druid",
    "Incantesimo preparato · righe": "1",
    "Incantesimo preparato 1 · Nome": "Speak with Animals",
    "Incantesimo preparato 1 · Livello": "1",
  };
  expect(checkMagic(druid, new Map()).counters).toContain("Preparati 0/4");
  expect(
    automaticMagic({ Classe: "Ranger", Livello: "1" }, new Map()).get(
      "hunter's mark",
    ),
  ).toBe("Hunter's Mark");
  expect(
    automaticMagic({ Classe: "Paladin", Livello: "1" }, new Map()).has(
      "divine smite",
    ),
  ).toBe(false);
  expect(
    automaticMagic({ Classe: "Paladin", Livello: "2" }, new Map()).has(
      "divine smite",
    ),
  ).toBe(true);
});
