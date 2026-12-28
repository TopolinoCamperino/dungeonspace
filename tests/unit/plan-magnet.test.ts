import { expect, test } from "vitest";
import {
  box,
  distance,
  round,
  strokes,
  unit,
  weld,
  type Edge,
  type Point,
} from "../../packages/domain/plan-edit";
import {
  Ink,
  room,
  snap,
  tidy,
  type Hold,
} from "../../packages/domain/plan-magnet";
import { dungeon } from "../support/dungeon";

const p = (x: number, y: number): Point => ({ x: x * unit, y: y * unit });
const size = p(16, 10);
const hold = (ink?: Ink, edges: Edge[] = []): Hold => ({
  edges,
  ink,
  walls: true,
  grid: false,
  px: 1,
  size,
});
/** A room of stone painted on snow, with furniture along a side. */
function painted() {
  const width = 960,
    height = 600;
  const data = new Uint8ClampedArray(width * height * 4);
  const fill = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    c: number[],
  ) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) data.set([...c, 255], (y * width + x) * 4);
  };
  fill(0, 0, width, height, [225, 230, 240]);
  fill(120, 120, 840, 480, [120, 105, 95]);
  for (let x = 160; x < 700; x += 60) fill(x, 140, x + 34, 170, [100, 60, 40]);
  return { width, height, data };
}
const wobble = (line: Point[], by: number) =>
  line.slice(1).flatMap((b, i) => {
    const a = line[i];
    const n = Math.round(distance(a, b) / 9);
    return Array.from({ length: n }, (_, k) => ({
      x: a.x + ((b.x - a.x) * k) / n + Math.sin(k * 1.7 + i) * by,
      y: a.y + ((b.y - a.y) * k) / n + Math.cos(k * 1.3 + i) * by,
    }));
  });

test("l’aggancio trova angoli, muri, inchiostro e griglia, e Alt lo spegne", () => {
  const ink = new Ink(dungeon());
  expect(ink.painted).toBe(false);
  const near = { x: 485, y: 200 };
  const drawn = snap(near, hold(ink));
  expect(drawn.why).toBe("Disegno");
  expect(Math.abs(drawn.x - 480)).toBeLessThan(4);
  const edges = weld([], strokes([p(8, 3), p(8, 7)], "wall"));
  expect(snap(p(8.1, 3.05), hold(ink, edges))).toMatchObject({
    ...p(8, 3),
    why: "Angolo",
  });
  expect(snap(p(8.1, 5.2), hold(ink, edges)).why).toBe("Muro");
  expect(snap(near, { ...hold(ink), free: true })).toEqual(near);
  expect(snap(p(5.05, 5.1), { ...hold(), grid: true }).why).toBe("Griglia");
  const turned = snap(
    p(7, 5.2),
    { ...hold(), square: true },
    { from: p(5, 5) },
  );
  expect(turned.y).toBeCloseTo(300);
});

test("un rettangolo a mano libera diventa quattro muri chiusi", () => {
  const line = wobble(box({ a: p(2, 2), b: p(6, 5) }), 3);
  const neat = tidy(line, hold(), 7);
  expect(neat).toHaveLength(5);
  expect(neat[0]).toEqual(neat[4]);
  for (const [i, want] of box({ a: p(2, 2), b: p(6, 5) }).entries())
    expect(distance(neat[i], want)).toBeLessThan(12);
  // A round room stays round, and a niche as deep as a square stays.
  const ring = round({ a: p(2, 2), b: p(8, 8) });
  expect(tidy(wobble(ring, 2), hold(), 7).length).toBeGreaterThan(7);
  const niche = [p(2, 5), p(5, 5), p(5, 4), p(6, 4), p(6, 5), p(9, 5)];
  const kept = tidy(wobble(niche, 2), hold(), 7);
  expect(Math.min(...kept.map((q) => q.y))).toBeLessThan(250);
});

test("la linea segue il muro disegnato attorno a un angolo", () => {
  const ink = new Ink(dungeon());
  ink.start(p(2, 5));
  const line = ink.follow(p(2, 5), p(5, 2));
  expect(line.some((q) => distance(q, p(2, 2)) < 8)).toBe(true);
});

test("su una mappa dipinta stanza e mano libera vanno sul muro", () => {
  const ink = new Ink(painted());
  expect(ink.painted).toBe(true);
  // By eye, a fifth of a square away.
  const { a, b, moved } = room(
    { a: { x: 131, y: 112 }, b: { x: 828, y: 489 } },
    hold(ink),
  );
  expect(moved).toBe(true);
  expect([a.x, a.y, b.x, b.y].map((v) => Math.round(v / 4) * 4)).toEqual([
    120, 120, 840, 480,
  ]);
  const by = [
    { x: 128, y: 126 },
    { x: 832, y: 113 },
    { x: 846, y: 486 },
    { x: 114, y: 474 },
    { x: 128, y: 126 },
  ];
  const neat = tidy(wobble(by, 3), hold(ink), 7);
  expect(neat).toHaveLength(5);
  for (const corner of [
    { x: 120, y: 120 },
    { x: 840, y: 120 },
    { x: 840, y: 480 },
    { x: 120, y: 480 },
  ])
    expect(Math.min(...neat.map((q) => distance(q, corner)))).toBeLessThan(6);
  // The picture may be read smaller than it is drawn.
  expect(ink.lock(p(4, 5), p(9, 5))).toBeUndefined();
});
