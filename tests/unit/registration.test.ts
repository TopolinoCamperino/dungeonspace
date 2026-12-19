import { test, expect } from "vitest";
import { joined, registration } from "../../packages/domain/registration";
test("riunisce muri contigui senza assorbire porte o pieghe", () => {
  const a = { x: 1, y: 0 },
    b = { x: 2, y: 0 },
    end = { x: 3, y: 0 };
  const wall = {
    kind: "wall",
    a,
    b,
    width: 0.1,
    height: 2,
    material: "Pietra",
  };
  expect(joined(wall, { ...wall, a: end, b })).toEqual({ ...wall, b: end });
  expect(joined(wall, { ...wall, a: b, b: end, kind: "door" })).toBeNull();
  expect(joined(wall, { ...wall, a: b, b: { x: 3, y: 1 } })).toBeNull();
});
test("allinea due riferimenti dopo scala, rotazione e traslazione", () => {
  const [a, b, c, d, e, f] = registration(2, 90, 480, 32);
  expect(a * 100 + c * 20 + e).toBeCloseTo(440);
  expect(b * 100 + d * 20 + f).toBeCloseTo(232);
  expect(() => registration(0, 0, 0, 0)).toThrow();
});
