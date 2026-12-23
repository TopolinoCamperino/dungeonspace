import {
  classes,
  backgrounds,
  speciesRules,
  startingScores,
  initialValues,
  checkBonus,
  calculated,
  rankKey,
  lookup,
  skills,
} from "../../packages/domain/creation";
import { test, expect } from "vitest";
import {
  adjustments,
  explain,
  rest,
  proficiency,
} from "../../packages/domain/sheet";
test("modificatori negativi, bonus duplicati e condizioni distinte", () => {
  expect(explain(7).total).toBe(-2);
  const b = { id: "a", amount: 2 };
  expect(explain(7, [b, b, { id: "b", amount: -1 }]).total).toBe(-1);
  expect(() => explain(10, [b, { id: "a", amount: 3 }])).toThrow();
  expect([proficiency(4), proficiency(5)]).toEqual([2, 3]);
});
test("riposo esplicito, conservazione delle altre risorse", () => {
  const f = { PF: "3", "PF massimi": "12", "PF temporanei": "4", Slot: "1" };
  expect(rest(f)).toMatchObject({ PF: "12", "PF temporanei": "0", Slot: "1" });
  expect(f.PF).toBe("3");
});
test("fonti persistenti al riposo e cambio livello, senza duplicare condizioni", () => {
  const key = "mod-v1/Forza";
  const initial = {
    Livello: "4",
    [key]: "Scudo sacro +2\n SCUDO  SACRO 2\nFatica -1",
  };
  const fields: Record<string, string> = { ...rest(initial), Livello: "5" };
  const mods = adjustments(fields[key]);
  expect(mods).toHaveLength(2);
  expect(explain(7, mods ?? [])).toMatchObject({ base: -2, total: -1 });
  expect(proficiency(Number(fields.Livello))).toBe(3);
  expect(adjustments("Fatica -1\nfatica -2")).toBeNull();
  expect(adjustments("Fatica 0.1")).toBeNull();
  expect(adjustments("")).toEqual([]);
});

test("la serie standard e le competenze sono coerenti per le tredici classi", () => {
  expect(classes).toHaveLength(13);
  for (const rule of classes) {
    expect([...rule.array].sort((a, b) => a - b)).toEqual([
      8, 10, 12, 13, 14, 15,
    ]);
    expect(rule.saves).toHaveLength(2);
    expect(rule.choices.every((name) => Object.hasOwn(skills, name))).toBe(
      true,
    );
    const seed = initialValues({ Costituzione: "14", Destrezza: "12" }, rule);
    expect(seed["PF massimi"]).toBe(String(rule.die + 2));
    expect(seed["Dado vita"]).toBe("d" + rule.die);
  }
});
test("mago nano, maestria, modifiche del master e riposo lungo", () => {
  const base = {
    Livello: "1",
    Intelligenza: "16",
    Costituzione: "14",
    Destrezza: "12",
    Saggezza: "8",
  };
  const fields = {
    ...base,
    ...initialValues(
      base,
      lookup(classes, "Wizard"),
      lookup(backgrounds, "Criminal"),
      "Dwarf",
    ),
  };
  expect(fields).toMatchObject({
    "PF massimi": "9",
    Iniziativa: "3",
    "Slot 1 totali": "2",
    Talento: "Allerta",
  });
  expect(checkBonus(fields, "TS Intelligenza", "Intelligenza")).toBe(5);
  expect(calculated({ ...fields, [rankKey("Percezione")]: "2" })).toMatchObject(
    {
      "Percezione passiva": "13",
      "CD incantesimi": "13",
      "Attacco magico": "5",
    },
  );
  expect(
    calculated({ ...fields, "Bonus · Percezione": "0" })["Percezione passiva"],
  ).toBe("10");
  expect(
    rest({ ...fields, "Slot 1 spesi": "2", "Dadi vita spesi": "1" }),
  ).toMatchObject({
    "Slot 1 spesi": "0",
    "Dadi vita spesi": "0",
    "Slot 1 totali": "2",
  });
});

test("i sedici background distribuiscono tre punti senza accumulare aumenti", () => {
  expect(backgrounds).toHaveLength(16);
  expect(speciesRules).toHaveLength(10);
  const fighter = lookup(classes, "Guerriero")!;
  for (const b of backgrounds) {
    expect(new Set(b.stats).size).toBe(3);
    expect(b.skills.every((skill) => Object.hasOwn(skills, skill))).toBe(true);
    expect(
      Object.values(startingScores(fighter, b.stats)).reduce(
        (sum, n) => sum + Number(n),
        0,
      ),
    ).toBe(75);
  }
  expect(
    startingScores(fighter, ["Forza", "Forza", "Costituzione"]),
  ).toMatchObject({ Forza: "17", Costituzione: "14" });
  expect(
    initialValues(
      { Costituzione: "14" },
      fighter,
      lookup(backgrounds, "Contadino"),
      "Nano",
    )["PF massimi"],
  ).toBe("15");
});
