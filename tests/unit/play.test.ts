import { expect, test } from "vitest";
import {
  creature,
  harmOf,
  invented as written,
  skillsOf,
  spellMove,
} from "../../packages/domain/creature";
import {
  d20,
  harm,
  hitDice,
  isFormula,
  longRest,
  shortRest,
  spend,
  spendSlot,
} from "../../packages/domain/play";

test("dalla scheda si leggono dadi e tipo di danno", () => {
  expect(harm("1d8 + 3 taglienti")).toEqual({
    formula: "1d8+3",
    type: "taglienti",
  });
  expect(harm("2d6+1d4 fuoco (magico)")).toEqual({
    formula: "2d6+1d4",
    type: "fuoco magico",
  });
  expect(harm("speciale")).toBeNull();
  expect(harm("1d7")).toBeNull();
  expect(harm("5")?.formula).toBe("5");
  expect([d20(3), d20(0), d20(-1)]).toEqual(["1d20+3", "1d20", "1d20-1"]);
  expect(isFormula("8d6 + 2")).toBe(true);
  expect(isFormula("8d7")).toBe(false);
});

test("risorse, slot e dadi vita si consumano e tornano con il riposo giusto", () => {
  const Risorse =
    "Ira 2/3 · riposo lungo\nNota libera\nSlancio 0/1 · riposo breve";
  expect(spend(Risorse, 0, -1)).toContain("Ira 1/3 · riposo lungo");
  expect(spend(Risorse, 1, -1)).toBe(Risorse);
  expect(spend(Risorse, 2, -1)).toBe(Risorse);
  const fields = {
    Risorse,
    PF: "3",
    "PF massimi": "20",
    "Slot 1 totali": "2",
    "Slot 1 spesi": "1",
    "Dado vita": "d8",
    "Dadi vita massimi": "3",
    "Dadi vita spesi": "1",
    Costituzione: "14",
  };
  expect(spendSlot(fields, 1, -1)["Slot 1 spesi"]).toBe("2");
  expect(spendSlot(fields, 1, -5)["Slot 1 spesi"]).toBe("2");
  expect(hitDice(fields)).toEqual({ left: 2, total: 3, formula: "1d8+2" });
  const short = shortRest(fields);
  expect(short.Risorse).toBe(
    "Ira 2/3 · riposo lungo\nNota libera\nSlancio 1/1 · riposo breve",
  );
  expect([short.PF, short["Slot 1 spesi"]]).toEqual(["3", "1"]);
  expect(shortRest(fields, "Warlock")["Slot 1 spesi"]).toBe("0");
  const long = longRest(fields);
  expect(long.Risorse).toBe(
    "Ira 3/3 · riposo lungo\nNota libera\nSlancio 1/1 · riposo breve",
  );
  expect([long.PF, long["Dadi vita spesi"]]).toEqual(["20", "0"]);
});

test("dal blocco di una creatura nascono pedina, attacchi e tiri salvezza", () => {
  const invented = creature({
    size: ["L"],
    ac: [{ ac: 15 }],
    hp: { average: 45, formula: "6d10 + 12" },
    speed: { walk: 40, fly: { number: 60 } },
    str: 18,
    dex: 12,
    cr: "5",
    initiative: { proficiency: 1 },
    save: { con: "+6" },
    action: [
      { name: "Multiattack", entries: ["Two attacks."] },
      {
        name: "Test Claw",
        entries: [
          "{@atkr m} {@hit 7}, reach 5 ft. {@h}11 ({@damage 2d6 + 4}) Slashing damage plus 3 ({@damage 1d6}) Fire damage. Later 1 ({@damage 1d4}) Cold damage.",
        ],
      },
      {
        name: "Test Breath {@recharge 5}",
        entries: [
          "{@actSave dex} {@dc 14}, each creature. {@actSaveFail} 21 ({@damage 6d6}) Cold damage. {@actSaveSuccess} Half damage.",
        ],
      },
    ],
  });
  expect(invented).toMatchObject({
    hits: 45,
    ac: 15,
    init: 4,
    speed: 40,
    size: 2,
  });
  expect(invented.saves.find((s) => s.name === "Costituzione")?.bonus).toBe(6);
  expect(invented.saves[0]).toEqual({ name: "Forza", bonus: 4 });
  const [{ name, moves }] = invented.groups;
  expect(name).toBe("Azioni");
  expect(moves).toMatchObject([
    { name: "Multiattack", rolls: [], text: ["Two attacks."] },
    {
      name: "Test Claw",
      hit: 7,
      rolls: [
        { formula: "2d6+4+1d6", type: "taglienti, fuoco" },
        { formula: "1d4", type: "freddo" },
      ],
    },
    {
      name: "Test Breath (ricarica 5)",
      limit: { uses: 1, per: "ricarica", from: 5 },
      save: { ability: "Destrezza", dc: 14 },
      rolls: [{ formula: "6d6", type: "freddo", save: true }],
    },
  ]);
  expect(creature({})).toMatchObject({
    hits: 1,
    size: 1,
    init: 0,
    groups: [],
    castings: [],
  });
});

test("tratti, danni successivi, cure e usi vengono dal manuale", () => {
  const one = (name: string, text: string) => ({ name, entries: [text] });
  const made = creature({
    wis: 14,
    skill: { perception: "+5", "sleight of hand": "+3" },
    action: [
      one(
        "Bite",
        "{@atkr m} {@hit 7}, reach 5 ft. {@h}11 ({@damage 2d6 + 4}) Piercing damage. The target makes a {@dc 13} Constitution saving throw or takes 7 ({@damage 2d6}) Poison damage.",
      ),
      one(
        "Staff",
        "{@atk mw} {@hit 4} to hit. {@h}5 ({@damage 1d6 + 2}) bludgeoning damage, or 6 ({@damage 1d8 + 2}) bludgeoning damage if used with two hands, plus 3 ({@damage 1d6}) fire damage.",
      ),
      one("Howl", "{@actSave wis} {@dc 14}. {@actSaveFail} Frightened."),
      one("Mend (2/Day)", "It regains 10 ({@dice 3d6}) Hit Points."),
    ],
    legendary: [one("Swoop (Costs 2 Actions)", "It flies.")],
    trait: [
      one("Burst", "{@actSave dex} {@dc 11}. {@damage 2d4} Fire damage."),
    ],
  });
  expect(made.checks[4]).toEqual({ name: "Saggezza", bonus: 2 });
  expect(made.skills).toEqual([
    { name: "Percezione", bonus: 5 },
    { name: "Rapidità di mano", bonus: 3 },
  ]);
  expect(made.legendary).toBe(3);
  expect(made.groups.map(({ name }) => name)).toEqual([
    "Azioni",
    "Azioni leggendarie",
    "Tratti",
  ]);
  const [bite, staff, howl, mend] = made.groups[0].moves;
  expect(bite.rolls).toEqual([
    { formula: "2d6+4", type: "perforanti" },
    { formula: "2d6", type: "veleno", save: true },
  ]);
  expect(staff.rolls.map(({ formula }) => formula)).toEqual([
    "1d6+2",
    "1d8+2+1d6",
  ]);
  expect(howl).toMatchObject({
    save: { ability: "Saggezza", dc: 14 },
    rolls: [],
  });
  expect(mend).toMatchObject({
    limit: { uses: 2, per: "giorno" },
    rolls: [{ formula: "3d6", kind: "heal" }],
  });
  expect(made.groups[1].moves[0].cost).toBe(2);
  expect(made.groups[2].moves[0].rolls).toEqual([
    { formula: "2d4", type: "fuoco", save: true },
  ]);
});

test("gli incantesimi di una creatura tirano con i suoi valori", () => {
  const [casting] = creature({
    spellcasting: [
      {
        name: "Spellcasting",
        headerEntries: ["spell save {@dc 15}, {@hit 7} to hit"],
        will: ["{@spell Fire Bolt|XPHB}"],
        daily: { "1e": ["{@spell Fireball|XPHB} (level 5 version)"] },
      },
    ],
  }).castings;
  expect(casting).toMatchObject({ hit: 7, dc: 15 });
  expect(casting.groups).toMatchObject([
    { label: "A volontà", spells: [{ name: "Fire Bolt", source: "XPHB" }] },
    { uses: 1, each: true, spells: [{ name: "Fireball", level: 5 }] },
  ]);
  const ball = {
    level: 3,
    savingThrow: ["dexterity"],
    entries: ["Each creature takes {@damage 8d6} Fire damage."],
    entriesHigherLevel: [
      { entries: ["Increases by {@scaledamage 8d6|3-9|1d6} for each level."] },
    ],
  };
  expect(spellMove(ball, casting, casting.groups[1].spells[0])).toEqual({
    name: "Fireball",
    save: { ability: "Destrezza", dc: 15 },
    rolls: [{ formula: "8d6+2d6", type: "fuoco", save: true }],
  });
  const bolt = {
    level: 0,
    spellAttack: ["R"],
    entries: ["The target takes {@damage 1d10} Fire damage."],
    scalingLevelDice: { scaling: { 1: "1d10", 5: "2d10" } },
  };
  expect(spellMove(bolt, casting, casting.groups[0].spells[0])).toEqual({
    name: "Fire Bolt",
    hit: 7,
    rolls: [
      { formula: "1d10", type: "fuoco" },
      { formula: "2d10", type: "fuoco", note: "dal livello 5" },
    ],
  });
});

test("la scheda scritta dal master diventa tiri", () => {
  expect(harmOf("2d6+4 taglienti, 1d6 fuoco")).toEqual({
    formula: "2d6+4+1d6",
    type: "taglienti, fuoco",
  });
  expect(harmOf("tanti")).toBeNull();
  expect(skillsOf("Percezione +5, Rapidità di mano -1")).toEqual([
    { name: "Percezione", bonus: 5 },
    { name: "Rapidità di mano", bonus: -1 },
  ]);
  const made = written({
    scores: [18, 10, 10, 10, 10, 10],
    saves: [6, null, null, null, null, null],
    skills: "",
    legendary: 2,
    moves: [
      { group: "Tratti", name: "Olfatto", text: "Fiuta." },
      {
        group: "Azioni",
        name: "Soffio",
        harm: "4d6 acido",
        ability: "Destrezza",
        dc: 13,
        uses: 5,
        per: "ricarica",
      },
    ],
  });
  expect(made.checks[0].bonus).toBe(4);
  expect(made.saves.slice(0, 2).map(({ bonus }) => bonus)).toEqual([6, 0]);
  expect(made.legendary).toBe(0);
  expect(made.groups.map(({ name }) => name)).toEqual(["Azioni", "Tratti"]);
  expect(made.groups[0].moves[0]).toMatchObject({
    limit: { uses: 1, per: "ricarica", from: 5 },
    rolls: [{ formula: "4d6", type: "acido", save: true }],
  });
});
