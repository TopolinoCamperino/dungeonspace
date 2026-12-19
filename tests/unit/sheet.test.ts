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
