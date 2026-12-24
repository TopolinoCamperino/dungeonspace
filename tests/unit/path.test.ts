import { expect, test } from "vitest";
import { reach } from "../../packages/domain/path";

const wall = (x: number, y1: number, y2: number, kind = "wall") => ({
  kind,
  a: { x, y: y1 },
  b: { x, y: y2 },
});
const room = { width: 50, height: 30, step: 10, opened: [] as number[] };

test("il percorso gira attorno a muri e pedine", () => {
  const ground = { ...room, edges: [wall(20, 0, 20)] };
  const to = reach(ground, { x: 1, y: 0 }, []);
  expect(to({ x: 2, y: 0 })).toEqual([
    { x: 1, y: 1 },
    { x: 1, y: 2 },
    { x: 2, y: 2 },
    { x: 2, y: 1 },
    { x: 2, y: 0 },
  ]);
  expect(
    reach(ground, { x: 1, y: 0 }, [{ x: 1, y: 1 }])({ x: 0, y: 2 }),
  ).toEqual([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: 2 },
  ]);
  expect(to({ x: 1, y: 0 })).toEqual([]);
  expect(to({ x: 9, y: 0 })).toEqual([]);
});

test("una porta chiusa ferma, aperta lascia passare", () => {
  const edges = [wall(20, 0, 30, "door")];
  const goal = { x: 2, y: 1 };
  expect(reach({ ...room, edges }, { x: 1, y: 1 }, [])(goal)).toEqual([]);
  expect(
    reach({ ...room, edges, opened: [0] }, { x: 1, y: 1 }, [])(goal),
  ).toEqual([goal]);
});
