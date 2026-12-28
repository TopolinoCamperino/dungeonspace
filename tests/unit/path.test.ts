import { expect, test } from "vitest";
import { reach, seat, towards } from "../../packages/domain/path";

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
  // One cell further the last corner is free: the diagonal counts as one.
  expect(to({ x: 3, y: 1 })).toHaveLength(4);
  expect(
    reach(ground, { x: 1, y: 0 }, [{ x: 1, y: 1 }])({ x: 0, y: 2 }),
  ).toEqual([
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

test("una creatura grande non passa dove non entra e non si ferma sui compagni", () => {
  const ground = { ...room, edges: [wall(20, 0, 10), wall(20, 20, 30)] };
  const start = { x: 0, y: 0 };
  expect(reach(ground, start, [])({ x: 2, y: 1 })).not.toEqual([]);
  expect(reach(ground, start, [], 2)({ x: 2, y: 1 })).toEqual([]);
  const open = { ...room, edges: [] };
  const friend = [{ x: 1, y: 0, companion: true }];
  const lane = { ...open, height: 10 };
  expect(reach(lane, start, friend)({ x: 2, y: 0 })).toHaveLength(2);
  expect(reach(lane, start, friend)({ x: 1, y: 0 })).toEqual([]);
  expect(reach(lane, start, [{ x: 1, y: 0 }])({ x: 2, y: 0 })).toEqual([]);
  expect(reach(open, start, [{ x: 2, y: 0, size: 3 }])({ x: 3, y: 1 })).toEqual(
    [],
  );
});

test("una pedina si aggancia dal centro, qualunque sia la taglia", () => {
  const at = (x: number, y: number, size?: number) => {
    const cell = seat(room, { x, y }, size);
    return [cell.x, cell.y];
  };
  // One cell: the one under its middle.
  expect(at(2.05, 1.95)).toEqual([2, 1]);
  // Two cells: the middle goes to the nearest crossing.
  expect(at(2.4, 1.6, 2)).toEqual([1, 1]);
  expect(at(2.6, 1.4, 2)).toEqual([2, 0]);
  // Three cells: the middle one is under the point.
  expect(at(2.9, 1.1, 3)).toEqual([1, 0]);
  // Near the border it stays inside.
  expect(at(0.1, 0.1, 3)).toEqual([0, 0]);
  expect(at(4.9, 2.9, 2)).toEqual([3, 1]);
});

test("premendo accanto a una pedina grande la si sposta di una casella", () => {
  const to = (x: number, y: number, size: number) => {
    const cell = towards(room, { x: 1, y: 0 }, { x, y }, size);
    return [cell.x, cell.y];
  };
  expect(to(3.9, 0.5, 2)).toEqual([2, 0]);
  expect(to(0.1, 2.9, 2)).toEqual([0, 1]);
  expect(to(4.9, 1.5, 3)).toEqual([2, 0]);
  // Further than that, its middle goes on the point.
  expect(to(4.6, 1.4, 2)).toEqual([3, 0]);
  // A small one goes on the cell pressed.
  expect(to(2.9, 1.9, 1)).toEqual([2, 1]);
  expect(to(4.1, 2.5, 1)).toEqual([4, 2]);
});
