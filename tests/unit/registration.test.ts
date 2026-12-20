import { test, expect } from "vitest";
import {
  joined,
  moved,
  registration,
} from "../../packages/domain/registration";

test("sposta una porta o un estremo senza alterare la bozza precedente", () => {
  const a = { x: 10, y: 30 },
    b = { x: 25, y: 20 };
  const door = {
    a,
    b,
    kind: "secret",
    hinge: true,
    height: 2,
    width: 0.1,
    material: "Legno",
  };
  const size = { x: 100, y: 80 };
  const point = { x: 85, y: 10 };
  expect(moved(door, "segment", point, size)).toEqual({
    ...door,
    a: point,
    b: { x: 100, y: 0 },
  });
  expect(moved(door, "a", point, size)).toEqual({ ...door, a: point, b });
  expect(moved(door, "b", point, size)).toEqual({ ...door, a, b: point });
  expect(moved(door, "segment", size, size)).toBeNull();
  expect(moved(door, "a", b, size)).toBeNull();
  expect(moved(door, "b", a, size)).toBeNull();
  expect(door.a).toEqual({ x: 10, y: 30 });
  expect(door.b).toEqual({ x: 25, y: 20 });
});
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
