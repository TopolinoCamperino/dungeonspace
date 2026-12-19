import { test, expect } from "vitest";
import {
  calibrate,
  calibrate3D,
  route,
  crypt,
  geometry,
} from "../../packages/domain/geometry";
test("geometria v1 e conversione millesimi", () => {
  const c = calibrate({ x: -2, y: 14 }, 63.25),
    p = { x: 1250, y: 3125 };
  expect(c.units(c.pixels(p))).toEqual(p);
  expect(() => geometry({ ...crypt, gate: 8 })).toThrow();
  expect(() => calibrate(p, 0)).toThrow();
});
test("costo, ostacoli intermedi, spigoli e ingombro", () => {
  const from = { x: 4, y: 4 },
    path = [
      { x: 5, y: 4 },
      { x: 6, y: 4 },
    ];
  expect(() => route(crypt, from, path, [], false)).toThrow("chiusa");
  expect(() => route(crypt, from, path, [], true, { size: 2 })).toThrow("muro");
  expect(() =>
    route(crypt, from, [{ x: 5, y: 5 }], [path[0]], true, { diagonal: true }),
  ).toThrow("occupata");
  const options = { difficult: new Set(["5,4"]), budget: 10 };
  expect(() => route(crypt, from, path, [], true, options)).toThrow(
    "insufficiente",
  );
  expect(
    route(crypt, from, path, [], true, { ...options, override: "Scatto" }).cost,
  ).toBe(15);
});
test("quota e coordinate v1 restano reversibili su dieci celle e al bordo", () => {
  const c = calibrate3D({ x: 17.5, y: -1, z: 32 }, 64.25);
  for (const p of [
    { x: 10000, y: 0, z: -500 },
    { x: 12000, y: 8000, z: 2400 },
  ])
    expect(c.units(c.pixels(p))).toEqual(p);
  expect(() => c.pixels({ x: 0, y: 0, z: 0.1 })).toThrow();
  expect(() => c.units({ x: 0, y: 0, z: Infinity })).toThrow();
});
