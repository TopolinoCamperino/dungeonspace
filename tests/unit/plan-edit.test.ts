import { expect, test } from "vitest";
import {
  adopt,
  box,
  chain,
  closed,
  corner,
  cut,
  distance,
  doorAt,
  doorBetween,
  dressed,
  gaps,
  hang,
  hides,
  isDoor,
  lamp,
  lookOf,
  mend,
  opened,
  radius,
  regrid,
  rub,
  settled,
  pull,
  shift,
  sight,
  straightened,
  strokes,
  turned,
  united,
  unit,
  unseen,
  walk,
  weld,
  type Draft,
  type Edge,
  type Point,
} from "../../packages/domain/plan-edit";

const p = (x: number, y: number): Point => ({ x: x * unit, y: y * unit });
const wall = (a: Point, b: Point) => dressed({ a, b }, "wall");
const room = (x0: number, y0: number, x1: number, y1: number) =>
  strokes(box({ a: p(x0, y0), b: p(x1, y1) }), "wall");
const size = p(16, 10);
const sees = (area: Point[], { x, y }: Point) => {
  let inside = false;
  area.forEach((a, i) => {
    const b = area[(i || area.length) - 1];
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  });
  return inside;
};

test("due stanze vicine condividono il muro e non lasciano doppioni", () => {
  const one = weld([], room(2, 2, 8, 8));
  expect(one).toHaveLength(4);
  const two = weld(one, room(8, 3, 14, 7));
  // Three new sides, and the shared one cut in three.
  expect(two).toHaveLength(9);
  expect(gaps(two)).toEqual([]);
  expect(weld(two, room(8, 3, 14, 7))).toHaveLength(9);
});

test("una porta apre il muro su cui cade e la gomma toglie solo il pezzo toccato", () => {
  const edges = weld([], room(2, 2, 8, 8));
  const spot = doorAt(edges, p(4.6, 2.05), { reach: 20 })!;
  expect([spot.a, spot.b]).toEqual([p(4, 2), p(5, 2)]);
  const hung = hang(edges, spot, "door");
  expect(hung).toHaveLength(6);
  expect(hung.filter(isDoor)).toHaveLength(1);
  expect(gaps(hung)).toEqual([]);
  // As wide as it was pulled, in both directions.
  const wide = doorBetween(edges, { a: p(6, 8), b: p(3.5, 8.1) }, 20)!;
  expect(distance(wide.a, wide.b)).toBeCloseTo(2.5 * unit);
  // A short wall becomes the door, without crumbs beside it.
  const short = [wall(p(1, 1), p(1.9, 1))];
  expect(hang(short, doorAt(short, p(1.4, 1), { reach: 20 })!, "door")).toEqual(
    [expect.objectContaining({ kind: "door", a: p(1, 1), b: p(1.9, 1) })],
  );

  const rubbed = rub(edges, p(5, 2), 30);
  expect(rubbed).toHaveLength(5);
  const [gap, ...rest] = gaps(rubbed);
  expect(rest).toEqual([]);
  expect(gap.d).toBeCloseTo(60);
  expect(gaps(mend(rubbed, gap))).toEqual([]);
  expect(mend(rubbed, gap, "door").filter(isDoor)).toHaveLength(1);
  // On an opening the door takes its whole width.
  const filled = doorAt(rubbed, p(5, 2.1), { reach: 20 })!;
  expect(filled.i).toBeUndefined();
  expect(distance(filled.a, filled.b)).toBeCloseTo(60);
  // Rubbing a door takes all of it away.
  expect(rub(hung, p(4.5, 2), 10).filter(isDoor)).toHaveLength(0);
});

test("una fessura piccola si chiude unendo i capi", () => {
  const edges = [wall(p(1, 1), p(3, 1)), wall(p(3.1, 1.05), p(3.1, 4))];
  const [gap] = gaps(edges);
  const closed = mend(edges, gap);
  expect(closed).toHaveLength(2);
  expect(gaps(closed)).toEqual([]);
  // Far ends are where the map ends, not a mistake.
  expect(gaps([wall(p(1, 1), p(3, 1)), wall(p(6, 1), p(9, 1))])).toEqual([]);
});

test("spostare, piegare, raddrizzare e unire tengono insieme gli angoli", () => {
  const edges = weld([], room(2, 2, 8, 8));
  const moved = shift(edges, [0], p(0, 1));
  expect(gaps(moved)).toEqual([]);
  expect(corner(moved, p(2, 3), 1)).toBeTruthy();
  const bent = pull(cut(edges, 0, p(5, 2)), p(5, 2), p(5, 1));
  expect(bent).toHaveLength(5);
  expect(gaps(bent)).toEqual([]);
  // Dropped on another corner, what has no length goes.
  expect(settled(pull(bent, p(5, 1), p(2, 2)), p(2, 2))).toHaveLength(4);

  const crooked = pull(edges, p(8, 2), { x: 480, y: 128 });
  const { edges: level, count } = straightened(crooked, [0, 1, 2, 3]);
  expect(count).toBeGreaterThan(0);
  expect(gaps(level)).toEqual([]);
  expect(level[0].a.y).toBe(level[0].b.y);

  const three = [p(1, 1), p(2, 1), p(3, 1), p(3, 2)];
  const joined = united(strokes(three, "wall"), [0, 1, 2]);
  expect(joined.count).toBe(1);
  expect(joined.edges).toHaveLength(2);
  expect(chain(edges, 0)).toHaveLength(4);
});

test("ogni tratto diventa altro senza perdere le misure scelte a mano", () => {
  const thick: Edge = {
    ...wall(p(1, 1), p(3, 1)),
    width: 0.5,
    material: "Oro",
  };
  const window = turned(thick, "window");
  expect(lookOf(window)).toBe("window");
  expect(hides(window)).toBe(false);
  expect(window).toMatchObject({ kind: "wall", width: 0.5, material: "Oro" });
  const back = turned(window, "wall");
  expect(back.visual).toBeUndefined();
  expect(lookOf(turned(back, "obstacle"))).toBe("obstacle");
  // The objects of an imported file can be walked through until they change.
  const crate: Edge = { ...dressed(thick, "obstacle"), physical: false };
  expect(turned(crate, "wall").physical).toBeUndefined();
});

test("la ricerca non tocca ciò che c’è e salda le porte agli stipiti", () => {
  const mine = weld([], room(2, 2, 8, 8));
  const near = (q: Point) => ({ x: q.x + 5, y: q.y - 4 });
  const again = mine.map((e) => ({ ...e, a: near(e.a), b: near(e.b) }));
  expect(unseen(mine, again)).toEqual([]);
  const found = [
    wall(near(p(8, 3)), near(p(12, 3))),
    dressed({ a: { x: 484, y: 280 }, b: { x: 477, y: 330 } }, "door"),
  ];
  const fresh = unseen(mine, found);
  expect(fresh).toHaveLength(2);
  const all = adopt(mine, fresh);
  expect(all.filter(isDoor)).toHaveLength(1);
  // Only the far end of the new wall is loose.
  expect(gaps(all)).toEqual([]);
  expect(all.find(isDoor)!.a.x).toBe(480);
});

test("la vista si ferma ai muri e alle porte chiuse, non a finestre e muretti", () => {
  const edges = weld([], room(2, 2, 8, 8));
  const from = p(5, 5);
  const seen = (list: Edge[], at: Point) =>
    sees(sight(from, list.filter(hides), size), at);
  expect(seen(edges, p(7, 7))).toBe(true);
  expect(seen(edges, p(5, 1))).toBe(false);
  for (const [look, open] of [
    ["window", true],
    ["obstacle", true],
    ["door", false],
    ["secret", false],
  ] as const)
    expect(seen(edges.toSpliced(0, 1, turned(edges[0], look)), p(5, 1))).toBe(
      open,
    );
  // A light goes no further than its radius.
  expect(sees(sight(from, [], size, 2 * unit), p(8, 5))).toBe(false);

  const none = new Set<number>();
  expect(walk(edges, none, p(5.5, 2.5), p(5.5, 1.5))).toBe(edges[0]);
  expect(walk(edges, none, p(5.5, 2.5), p(5.5, 3.5))).toBeUndefined();
  const hung = hang(edges, doorAt(edges, p(5.5, 2), { reach: 20 })!, "door");
  const door = hung.findIndex(isDoor);
  expect(walk(hung, none, p(5.5, 2.5), p(5.5, 1.5))?.kind).toBe("door");
  expect(walk(hung, new Set([door]), p(5.5, 2.5), p(5.5, 1.5))).toBeUndefined();
});

test("una bozza va e torna dal database, con luci e segni", () => {
  const picture = { x: 1200, y: 750 };
  const plan = {
    step: 75,
    edges: [{ ...wall({ x: 75, y: 150 }, { x: 600, y: 150 }), hinge: true }],
  };
  const draft = opened(plan);
  expect(draft.edges[0].b).toEqual(p(8, 2));
  const place = { x: (picture.x * unit) / 75, y: (picture.y * unit) / 75 };
  expect(closed(draft, place)).toEqual({ ...plan, signs: [] });

  const light = lamp(p(15, 5), 6, place);
  expect(radius(light)).toBeCloseTo(6);
  expect(light.b.x).toBeLessThan(light.a.x);
  const small = lamp(p(2, 2), 12, p(5, 5));
  expect(
    radius(
      opened(closed({ step: 60, edges: [small], marks: [] }, p(5, 5))).edges[0],
    ),
  ).toBe(12);

  const full: Draft = {
    ...draft,
    marks: [
      { t: "note", pts: [p(4, 4)], c: 1, all: false, text: "Trappola" },
      { t: "arrow", pts: [p(6, 6), p(3, 6)], c: 0, all: true },
      { t: "pen", pts: [p(1, 1), p(2, 3), p(3, 1)], c: 2, all: true },
    ],
  };
  const { signs } = closed(full, place);
  expect(signs![0]).toMatchObject({ layer: "master", body: "Trappola" });
  expect(signs![1]).toMatchObject({ layer: "map", x: 3, w: 3 });
  const back = opened({ ...plan, signs }).marks;
  const bare = (marks: typeof back) => marks.map((m) => ({ ...m, pts: [] }));
  expect(bare(back)).toEqual(bare(full.marks));
  back.forEach((mark, i) =>
    mark.pts.forEach((q, n) =>
      expect(distance(q, full.marks[i].pts[n])).toBeLessThan(1),
    ),
  );
  // Outside the picture nothing can be kept.
  const out = closed(
    { ...draft, edges: [wall({ x: -9, y: 5 }, { x: 5000, y: 5 })] },
    place,
  );
  expect([out.edges[0].a.x, out.edges[0].b.x]).toEqual([0, 1200]);
  // Other squares do not move the walls on the picture.
  expect(closed(regrid(draft, 50), p(24, 15)).edges).toEqual(plan.edges);
});
