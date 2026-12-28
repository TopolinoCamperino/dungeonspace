import { expect, test, vi } from "vitest";
import {
  around,
  depth,
  shapes,
  simpler,
  skeleton,
  strokes,
  unit,
  where,
  type Spot,
} from "../../packages/domain/raster";
import { findWalls } from "../../packages/domain/walls";
import { dungeon } from "../support/dungeon";
import { cottage } from "../support/cottage";

// Each search looks at more than a million pixels.
vi.setConfig({ testTimeout: 30000 });

const rooms = [
  [2, 2, 8, 2],
  [2, 8, 8, 8],
  [2, 2, 2, 8],
  [8, 2, 8, 4.4],
  [8, 5.6, 8, 8],
  [8, 3, 14, 3],
  [8, 7, 14, 7],
  [14, 3, 14, 7],
];
/** Distance of a point from a segment. */
function away(p: Spot, [a, b]: [Spot, Spot]) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
const along = ([a, b]: [Spot, Spot], n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / n,
    y: a.y + ((b.y - a.y) * i) / n,
  }));

function check(found: [Spot, Spot][], step: number) {
  const real = rooms.map(([x0, y0, x1, y1]): [Spot, Spot] => [
    { x: x0 * step, y: y0 * step },
    { x: x1 * step, y: y1 * step },
  ]);
  const far = (p: Spot, list: [Spot, Spot][]) =>
    Math.min(...list.map((s) => away(p, s))) / step;
  const missed = real
    .flatMap((s) => along(s))
    .filter((p) => far(p, found) > 0.25);
  const extra = found
    .flatMap((s) => along(s))
    .filter((p) => far(p, real) > 0.25);
  return { missed: missed.length, extra: extra.length };
}

test.each([60, 104, 150])(
  "trova muri e porta con caselle da %i pixel, senza tavoli né bussole",
  (step) => {
    const map = dungeon(undefined, step);
    const { walls, doors } = findWalls(map, step);
    expect(check(walls, step)).toEqual({ missed: 0, extra: 0 });
    expect(doors).toHaveLength(1);
    const [[a, b]] = doors;
    expect(Math.abs(a.x / step - 8)).toBeLessThan(0.1);
    expect(Math.abs((a.y + b.y) / 2 / step - 5)).toBeLessThan(0.1);
    expect(Math.abs(a.y - b.y) / step).toBeGreaterThan(0.7);
  },
);

test("un clic basta per i muri di un altro colore", () => {
  const map = dungeon([224, 122, 30]);
  expect(findWalls(map, map.step).walls).toHaveLength(0);
  const { walls } = findWalls(map, map.step, {
    clicks: [{ x: 4 * map.step, y: 2 * map.step }],
  });
  expect(check(walls, map.step)).toEqual({ missed: 0, extra: 0 });
});

test("una casa dipinta ha i suoi muri, non quelli dei mobili", () => {
  const map = cottage();
  const { walls, doors } = findWalls(map, map.step);
  const real = map.walls.map((s): [Spot, Spot] => s);
  const far = (p: Spot, list: [Spot, Spot][]) =>
    Math.min(...list.map((s) => away(p, s))) / map.step;
  const found = [...walls, ...doors];
  for (const p of real.flatMap((s) => along(s)))
    expect(far(p, found)).toBeLessThan(0.4);
  for (const p of found.flatMap((s) => along(s)))
    expect(far(p, real)).toBeLessThan(0.4);
  const [gate] = doors.filter(([a, b]) => far(map.gate, [[a, b]]) < 0.4);
  expect(gate).toBeDefined();
});

test("una mappa vuota non ha muri", () => {
  const data = new Uint8ClampedArray(400 * 300 * 4).fill(200);
  expect(findWalls({ width: 400, height: 300, data }, 50)).toEqual({
    walls: [],
    doors: [],
  });
});

const drawing = (...rows: string[]) =>
  where({ w: rows[0].length, h: rows.length }, (i) => rows.join("")[i] !== ".");
test("forme, distanze e linee", () => {
  const two = shapes(drawing("##...", ".#..#", "....#"));
  expect(two.count - 1).toBe(2);
  expect(Array.from(two.area).slice(1)).toEqual([3, 2]);
  expect(two.left[2]).toBe(4);
  expect(depth(drawing(".....", ".###.", ".###.", ".###.", "....."))[12]).toBe(
    2 * unit,
  );
  const cross = drawing("..#..", "..#..", "#####", "..#..", "..#..");
  expect(strokes(cross).lines).toHaveLength(4);
  const loop = drawing("####", "#..#", "#..#", "####");
  expect(strokes(loop).lines.map((l) => l.length)).toEqual([13]);
  const bar = skeleton(where({ w: 40, h: 9 }, () => true));
  expect(bar.at.reduce((a, b) => a + b, 0)).toBeLessThan(45);
  const bend = [0, 1, 2, 3, 4, 5, 6].map((x) => ({ x, y: x < 3 ? 0 : x - 3 }));
  expect(simpler(bend, 0.5)).toEqual([bend[0], bend[3], bend[6]]);
  const { long, short } = around([
    { x: 0, y: 0 },
    { x: 4, y: 4 },
    { x: 5, y: 3 },
    { x: 1, y: -1 },
    { x: 2, y: 1 },
  ]);
  expect(long / short).toBeCloseTo(4);
});
