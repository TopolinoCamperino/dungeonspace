import { expect, test } from "vitest";
import { creature } from "../../packages/domain/creature";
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
  expect(invented.moves).toEqual([
    {
      name: "Test Claw",
      hit: 7,
      harm: "2d6+4+1d6",
      type: "taglienti, fuoco",
    },
    {
      name: "Test Breath (ricarica 5)",
      harm: "6d6",
      type: "freddo",
      save: { ability: "Destrezza", dc: 14 },
    },
  ]);
  expect(creature({})).toMatchObject({ hits: 1, size: 1, init: 0, moves: [] });
});
