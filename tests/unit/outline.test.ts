import { expect, test } from "vitest";
import { onOutline } from "../../apps/web/board-map";

const from = { x: 5, y: 5 };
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
