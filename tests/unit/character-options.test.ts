import { expect, test } from "vitest";
import {
  campaignOrigin,
  characterOptions,
} from "../../packages/domain/character-options";
import { importChoice } from "../../packages/domain/sheet-library";

const rows = [
  { category: "class", source: "XPHB", label: "Wizard", subclassLevel: 3 },
  {
    category: "class",
    source: "XPHB",
    label: "Fighter",
    subclassLevel: 3,
    styleLevel: 1,
  },
  {
    category: "class",
    source: "XPHB",
    label: "Paladin",
    subclassLevel: 3,
    styleLevel: 2,
  },
  { category: "class", source: "Test", label: "Custode", subclassLevel: 5 },
  {
    category: "background",
    source: "EFA",
    label: "Heir",
    grants: ["mark of making|efa"],
  },
  {
    category: "background",
    source: "RHW",
    label: "Mist Wanderer",
    grants: ["DG"],
  },
];
const feat = (featType: string, minimumLevel?: number) => ({
  category: "feat",
  source: "XPHB",
  label: "Test",
  featType,
  minimumLevel,
});

test("la prima capacità di sottoclasse dipende dalla progressione della classe", () => {
  for (const [name, level] of [
    ["Mago", 3],
    ["Wizard", 3],
    ["Custode", 5],
  ] as const) {
    expect(characterOptions(rows, name, level - 1, "").subclass).toBe(false);
    expect(characterOptions(rows, name, level, "").subclass).toBe(true);
  }
  expect(characterOptions(rows, "", 3, "").subclass).toBe(false);
  const updated = importChoice(
    { Classe: "Wizard", Sottoclasse: "Manuale" },
    [],
    {
      category: "class",
      label: "Fighter",
      source: "XPHB",
      entry: "c",
      revision: "r",
    },
  );
  expect(updated.fields.Sottoclasse).toBeUndefined();
});

test("origine, stile di combattimento, talenti generali e doni epici", () => {
  const wizard = characterOptions(rows, "Mago", 1, "");
  expect(wizard.feat(feat("O"), false)).toBe(false);
  expect(wizard.feat(feat("O"), true)).toBe(false);
  expect(wizard.feat(feat("O", 4), false)).toBe(false);
  for (const kind of ["G", "EB", "FS", "D", "DG", "FS:P", "FS:R", "unknown"]) {
    expect(wizard.feat(feat(kind), false)).toBe(false);
    expect(wizard.feat(feat(kind), true)).toBe(false);
  }
  const fighter = characterOptions(rows, "Guerriero", 1, "");
  expect(fighter.feat(feat("FS"), true)).toBe(true);
  expect(fighter.feat(feat("FS"), false)).toBe(false);
  expect(fighter.feat(feat("FS:P"), true)).toBe(false);
  expect(characterOptions(rows, "Paladino", 1, "").feat(feat("FS"), true)).toBe(
    false,
  );
  expect(
    characterOptions(rows, "Paladino", 2, "").feat(feat("FS:P"), true),
  ).toBe(true);
  for (const [kind, level] of [
    ["G", 4],
    ["EB", 19],
  ] as const) {
    expect(
      characterOptions(rows, "Mago", level - 1, "").feat(feat(kind), true),
    ).toBe(false);
    expect(
      characterOptions(rows, "Mago", level, "").feat(feat(kind), true),
    ).toBe(true);
    expect(
      characterOptions(rows, "Mago", level, "").feat(feat(kind), false),
    ).toBe(false);
  }
  expect(campaignOrigin("Alert")).toBe(true);
  expect(campaignOrigin("Great Weapon Master")).toBe(false);
});

test("le eccezioni sono circoscritte al background e alla fonte", () => {
  const heir = characterOptions(rows, "Wizard", 1, "Heir");
  const mark = { ...feat("D"), label: "Mark of Making", source: "EFA" };
  expect(heir.feat(mark, false)).toBe(true);
  expect(heir.feat({ ...mark, source: "Other" }, false)).toBe(false);
  expect(heir.feat(mark, true)).toBe(false);
  expect(
    characterOptions(rows, "Wizard", 1, "Mist Wanderer").feat(
      feat("DG"),
      false,
    ),
  ).toBe(true);
});

test("i requisiti alternativi e i talenti collegati seguono la bozza", () => {
  const option = {
    ...feat("G"),
    featRequirements: [{ ability: [{ str: 13 }] }, { ability: [{ dex: 13 }] }],
  };
  const draft = (dex: string) =>
    characterOptions(rows, "Wizard", 4, "", { Forza: "8", Destrezza: dex });
  expect(draft("12").feat(option, true)).toBe(false);
  expect(draft("13").feat(option, true)).toBe(true);
  const dependent = {
    ...feat("G"),
    featRequirements: [{ feat: ["test|xphb"] }],
  };
  expect(draft("13").feat(dependent, true)).toBe(false);
  expect(
    characterOptions(rows, "Wizard", 4, "", {}, [feat("O")]).feat(
      dependent,
      true,
    ),
  ).toBe(true);
});

test("il background fissa talento, fonte e lista. Umano e Guerriero hanno scelte distinte", () => {
  const bg = {
    category: "background",
    label: "Guide",
    source: "XPHB",
    grants: ["magic initiate; druid|xphb"],
  };
  const fixed = { ...feat("O"), label: "Magic Initiate" };
  const bonus = { ...feat("O"), label: "Alert", additionalFeat: true };
  const style = { ...feat("FS"), label: "Defense", additionalFeat: true };
  const catalog = [...rows, bg, fixed, bonus, style];
  const options = (Specie: string, selected: (typeof bonus)[] = []) =>
    characterOptions(catalog, "Fighter", 1, "Guide", { Specie }, selected);
  expect(options("Elf").feat(fixed, false)).toBe(true);
  expect(options("Elf").feat({ ...fixed, source: "Other" }, false)).toBe(false);
  expect(options("Elf").feat(bonus, false)).toBe(false);
  expect(options("Elf").feat(bonus, true)).toBe(false);
  expect(options("Human").feat(bonus, true)).toBe(true);
  expect(options("Human", [bonus]).feat(feat("O"), true)).toBe(false);
  expect(options("Human", [bonus]).feat(style, true)).toBe(true);
  expect(options("Human", [bonus, style]).feat(feat("FS"), true)).toBe(false);
});
