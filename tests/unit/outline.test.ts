import { expect, test } from "vitest";
import {
  extent,
  isOver,
  lengthen,
  onOutline,
  type Cell,
} from "../../apps/web/board-map";

const from = { x: 5, y: 5 };
const at = (x: number, y: number) => ({ x, y });
const down = { x: 5, y: 9 };

test("un disegno si prende dal contorno e dall’origine, non dall’interno", () => {
  for (const [shape, to, on, off] of [
    ["Raggio", undefined, [9, 5], [7, 5]],
    ["Cubo", undefined, [7, 6], [6, 6]],
    ["Cono", down, [6, 7], [5, 7]],
    ["Linea", down, [5.5, 7], [6, 7]],
    ["Misura", down, [5, 7], [6, 7]],
  ] as const) {
    const sketch = { shape, length: 4, from, to };
    const hit = ([x, y]: readonly [number, number]) =>
      onOutline(sketch, { x, y });
    expect([shape, hit([5, 5]), hit(on), hit(off)]).toEqual([
      shape,
      true,
      true,
      false,
    ]);
  }
});

test("una misura continua a ogni punto e finisce ripetendo l’ultimo", () => {
  let points: Cell[] = [];
  const press = (x: number, y: number) => (points = lengthen(points, at(x, y)));
  press(1, 1);
  // Twice on the first point there is no line to end yet.
  expect(press(1, 1)).toEqual([at(1, 1)]);
  press(4, 1);
  press(4, 6);
  // Going back to a point that is not the last one goes on.
  expect(press(1, 1)).toHaveLength(4);
  expect(isOver(points)).toBe(false);
  expect(isOver(press(1, 1))).toBe(true);
  expect(press(7, 7)).toEqual([at(7, 7)]);
  for (let i = 0; i < 40 && !isOver(points); i++) press(i % 2, i % 3);
  // Thirty turns between the first point and the last are the most that is kept.
  expect(new Set(points.slice(-2).map((p) => JSON.stringify(p))).size).toBe(1);
  expect(points.length - 1).toBeLessThanOrEqual(32);
});

test("una misura a più punti somma i tratti e si prende da ognuno", () => {
  const sketch = {
    shape: "Misura" as const,
    length: 0,
    from,
    via: [at(5, 9)],
    to: at(12, 10),
  };
  expect(extent(sketch)).toBe(4 + 7);
  expect(extent({ from })).toBe(0);
  expect(onOutline(sketch, at(5, 7))).toBe(true);
  expect(onOutline(sketch, at(8.5, 9.5))).toBe(true);
  // Not from the straight way between the two ends.
  expect(onOutline(sketch, at(8.5, 7.5))).toBe(false);
});
