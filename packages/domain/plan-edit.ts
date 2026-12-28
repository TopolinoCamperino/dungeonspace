/**
 * Walls, doors and signs while a master draws them. Here a square always
 * measures 60 units, whatever the picture: every distance below counts on it.
 */
export type Point = { x: number; y: number };
export type Line = { a: Point; b: Point };
export type Kind = "wall" | "door" | "secret" | "light" | "obstacle";
export type Edge = Line & {
  kind: Kind;
  height: number;
  width: number;
  material: string;
  hinge: boolean;
  /** False when pieces walk through it. */
  physical?: boolean;
  /** False when one sees through it. */
  visual?: boolean;
  /** For a light of an imported file, how far it reaches in squares. */
  range?: number;
};
/** A sign laid on the table with the scene. Its measures are squares. */
export type Sign = {
  layer: "map" | "master";
  x: number;
  y: number;
  w: number;
  h: number;
  body: string;
  drawing: {
    t: "note" | "pen" | "arrow" | "area";
    c: number;
    pts?: number[][];
  };
};
export type Plan = { step: number; edges: Edge[]; signs?: Sign[] };

export type Mark = {
  t: Sign["drawing"]["t"];
  pts: Point[];
  /** Which ink. */
  c: number;
  /** Everybody will see it, not only the masters. */
  all: boolean;
  text?: string;
};
/** What is being edited. The step stays in pixels of the picture. */
export type Draft = { step: number; edges: Edge[]; marks: Mark[] };

export const unit = 60;
/** What the database accepts in a draft. */
export const most = 1500;
/** The scene has room for sixty things, and some are added while playing. */
export const mostMarks = 40;
export const inks = ["#e2483d", "#efb850", "#5cc2e8", "#86b86b"];

// Kinds, as a master calls them.
export type Look = "wall" | "window" | "obstacle" | "door" | "secret";
export const lookOf = ({ kind, visual }: Edge): Look =>
  kind === "wall" && visual === false ? "window" : (kind as Look);
const materials: Record<Look, string> = {
  wall: "Pietra",
  window: "Vetro",
  obstacle: "Pietra",
  door: "Legno",
  secret: "Pietra",
};
export function dressed<T extends Line>(line: T, look: Look): Edge {
  const { a, b } = line;
  return {
    a,
    b,
    kind: look === "window" ? "wall" : look,
    height: look === "obstacle" ? 1 : 2,
    width: 0.1,
    material: materials[look],
    hinge: false,
    ...(look === "window" && { visual: false }),
  };
}
/** It becomes something else, and keeps the measures chosen by hand. */
export function turned(edge: Edge, look: Look): Edge {
  const next = dressed(edge, look),
    old = dressed(edge, lookOf(edge));
  return {
    ...next,
    hinge: edge.hinge,
    width: edge.width,
    height: edge.height === old.height ? next.height : edge.height,
    material: edge.material === old.material ? next.material : edge.material,
  };
}
export const isDoor = ({ kind }: { kind: Kind }) =>
  kind === "door" || kind === "secret";
export const isLight = ({ kind }: { kind: Kind }) => kind === "light";
/** Stops the eyes, until it is opened. */
export const hides = ({ kind, visual }: Edge) =>
  (kind === "wall" || isDoor({ kind })) && visual !== false;
export const stops = ({ kind, physical }: Edge) =>
  kind !== "light" && physical !== false;

// A light is kept as a segment, from its middle to where it ends.
export function radius({ a, b, range }: Edge) {
  const drawn = range ?? distance(a, b) / unit;
  return drawn < 0.5 ? 4 : Math.min(40, drawn);
}
export function lamp(a: Point, squares: number, size: Point): Edge {
  const far = squares * unit;
  const spots = [
    { x: a.x + far, y: a.y },
    { x: a.x - far, y: a.y },
    { x: a.x, y: a.y + far },
    { x: a.x, y: a.y - far },
  ];
  const b = spots.find(
    ({ x, y }) => x >= 0 && y >= 0 && x <= size.x && y <= size.y,
  );
  // On a small map no direction is long enough: the number says it.
  const near = { x: a.x > size.x / 2 ? a.x - unit : a.x + unit, y: a.y };
  return {
    ...dressed({ a, b: b ?? near }, "wall"),
    kind: "light",
    material: "Fiamma",
    physical: false,
    visual: false,
    ...(!b && { range: squares }),
  };
}

// From the draft of the database and back.
const shrunk = (p: Point, k: number) => ({ x: p.x * k, y: p.y * k });
export function opened({ step, edges, signs }: Plan): Draft {
  const k = unit / step;
  return {
    step,
    edges: edges.map((e) => ({ ...e, a: shrunk(e.a, k), b: shrunk(e.b, k) })),
    marks: (Array.isArray(signs) ? signs : []).flatMap((sign): Mark[] => {
      const { layer, x, y, w, h, body, drawing } = sign;
      if (!drawing) return [];
      const pts =
        drawing.t === "note"
          ? [{ x: (x + w / 2) * unit, y: (y + h / 2) * unit }]
          : (drawing.pts ?? []).map(([u, v]) => ({
              x: (x + u * w) * unit,
              y: (y + v * h) * unit,
            }));
      return [
        {
          t: drawing.t,
          c: drawing.c,
          all: layer !== "master",
          pts,
          ...(drawing.t === "note" && { text: body }),
        },
      ];
    }),
  };
}
const names = { pen: "Segno", arrow: "Freccia", area: "Zona", note: "Nota" };
const cents = (v: number) => Math.round(v * 100) / 100;
/** The box of a note, in squares, with the letters of the table. */
export const noteBox = (text: string) => ({
  w: Math.min(60, (text.length * 0.46 + 0.7) * 0.5),
  h: 0.75,
});
export function closed({ step, edges, marks }: Draft, size: Point): Plan {
  const k = step / unit;
  const held = ({ x, y }: Point) => ({
    x: Math.min(4096, cents(Math.max(0, Math.min(size.x, x)) * k)),
    y: Math.min(4096, cents(Math.max(0, Math.min(size.y, y)) * k)),
  });
  return {
    step,
    edges: edges
      .map((e) => ({ ...e, a: held(e.a), b: held(e.b) }))
      .filter(({ a, b }) => a.x !== b.x || a.y !== b.y),
    signs: marks.map(({ t, pts, c, all, text }): Sign => {
      const layer = all ? "map" : "master";
      if (t === "note") {
        const box = noteBox(text!);
        const [{ x, y }] = pts;
        return {
          layer,
          x: cents(x / unit - box.w / 2),
          y: cents(y / unit - box.h / 2),
          ...box,
          body: text!,
          drawing: { t, c },
        };
      }
      const xs = pts.map((p) => p.x / unit),
        ys = pts.map((p) => p.y / unit);
      const x = Math.min(...xs),
        y = Math.min(...ys),
        w = Math.max(0.3, Math.max(...xs) - x),
        h = Math.max(0.3, Math.max(...ys) - y);
      const part = (v: number) => Math.round(v * 1e4) / 1e4;
      return {
        layer,
        x: cents(x),
        y: cents(y),
        w: cents(w),
        h: cents(h),
        body: names[t],
        drawing: {
          t,
          c,
          pts: pts.map((p) => [
            part((p.x / unit - x) / w),
            part((p.y / unit - y) / h),
          ]),
        },
      };
    }),
  };
}
/** Other squares on the same picture: nothing moves on it. */
export function regrid(draft: Draft, step: number): Draft {
  const k = draft.step / step;
  return {
    step,
    edges: draft.edges.map((e) => ({
      ...e,
      a: shrunk(e.a, k),
      b: shrunk(e.b, k),
    })),
    marks: draft.marks.map((m) => ({
      ...m,
      pts: m.pts.map((p) => shrunk(p, k)),
    })),
  };
}

// Points and segments.
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const same = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < 0.8 && Math.abs(a.y - b.y) < 0.8;
export const tenth = (p: Point): Point => ({
  x: Math.round(p.x * 10) / 10,
  y: Math.round(p.y * 10) / 10,
});
export const middle = ({ a, b }: Line): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
export type Near = Point & { t: number; d: number };
export function near(p: Point, { a, b }: Line): Near {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  const x = a.x + t * dx,
    y = a.y + t * dy;
  return { x, y, t, d: Math.hypot(p.x - x, p.y - y) };
}
type Only = (edge: Edge, index: number) => boolean;
const any: Only = () => true;
/** The wall under a point. Lights are not walls. */
export function nearest(edges: Edge[], p: Point, reach: number, only = any) {
  let best: (Near & { i: number; e: Edge }) | undefined;
  edges.forEach((e, i) => {
    if (isLight(e) || !only(e, i)) return;
    const n = near(p, e);
    if (n.d <= (best?.d ?? reach)) best = { ...n, i, e };
  });
  return best;
}
export function corner(edges: Edge[], p: Point, reach: number, only = any) {
  let best: (Point & { d: number }) | undefined;
  edges.forEach((e, i) => {
    if (isLight(e) || !only(e, i)) return;
    for (const q of [e.a, e.b]) {
      const d = distance(p, q);
      if (d <= (best?.d ?? reach)) best = { ...q, d };
    }
  });
  return best;
}
/** Where two lines meet, however long. Nothing when almost parallel. */
export function meet(p: Line, q: Line): Point | undefined {
  const ux = p.b.x - p.a.x,
    uy = p.b.y - p.a.y,
    vx = q.b.x - q.a.x,
    vy = q.b.y - q.a.y;
  const d = ux * vy - uy * vx;
  if (Math.abs(d) < 0.35 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return;
  const t = ((q.a.x - p.a.x) * vy - (q.a.y - p.a.y) * vx) / d;
  return { x: p.a.x + t * ux, y: p.a.y + t * uy };
}
const turn = (a: Point, b: Point, p: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
export const cross = (a: Point, b: Point, c: Point, d: Point) =>
  turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;

// Drawing. New walls join those they touch, and none is drawn twice.
function split(list: Edge[], p: Point) {
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (isDoor(e) || isLight(e) || same(p, e.a) || same(p, e.b)) continue;
    if (near(p, e).d < 1)
      list.splice(i, 1, { ...e, b: tenth(p) }, { ...e, a: tenth(p) });
  }
}
function single(edges: Edge[]) {
  const seen = new Set<string>();
  return edges.filter((e) => {
    if (isLight(e)) return true;
    if (same(e.a, e.b)) return false;
    const key = [e.a, e.b]
      .map((p) => Math.round(p.x) + "," + Math.round(p.y))
      .sort()
      .join();
    return !seen.has(key) && seen.add(key);
  });
}
export function weld(edges: Edge[], more: Edge[]) {
  const list = more
    .filter((e) => distance(e.a, e.b) > 1)
    .map((e) => ({ ...e, a: tenth(e.a), b: tenth(e.b) }));
  const out = edges.slice();
  const walls = edges.filter((e) => !isLight(e));
  for (const p of list.flatMap((e) => [e.a, e.b])) split(out, p);
  for (const p of walls.flatMap((e) => [e.a, e.b])) split(list, p);
  return single([...out, ...list]);
}
export const cut = (edges: Edge[], i: number, p: Point) => {
  const e = edges[i],
    at = tenth(near(p, e));
  if (same(at, e.a) || same(at, e.b)) return edges;
  return edges.toSpliced(i, 1, { ...e, b: at }, { ...e, a: at });
};
/** A corner moves with every wall that ends there. */
export const pull = <T extends Line & { kind: Kind }>(
  edges: T[],
  from: Point,
  to: Point,
) =>
  edges.map((e) => {
    if (isLight(e)) return e;
    const a = same(e.a, from),
      b = same(e.b, from);
    if (!a && !b) return e;
    const spot = { x: to.x, y: to.y };
    return { ...e, ...(a && { a: spot }), ...(b && { b: spot }) };
  });
/** After a corner has moved: what has no length goes, what it touches joins. */
export function settled(edges: Edge[], at?: Point) {
  const out = edges.filter((e) => isLight(e) || !same(e.a, e.b));
  if (at) split(out, at);
  return single(out);
}
/** The chosen walls move, and the others follow with the corner they share. */
export function shift(edges: Edge[], chosen: number[], d: Point) {
  const by = (p: Point) => ({ x: p.x + d.x, y: p.y + d.y });
  const ends = chosen
    .filter((i) => !isLight(edges[i]))
    .flatMap((i) => [edges[i].a, edges[i].b]);
  return edges.map((e, i) => {
    if (isLight(e))
      return chosen.includes(i) ? { ...e, a: by(e.a), b: by(e.b) } : e;
    const a = ends.some((p) => same(p, e.a)),
      b = ends.some((p) => same(p, e.b));
    return a || b
      ? { ...e, ...(a && { a: by(e.a) }), ...(b && { b: by(e.b) }) }
      : e;
  });
}
/** The whole wall that a segment belongs to, up to the first crossing. */
export function chain(edges: Edge[], first: number) {
  const out = new Set([first]),
    look = lookOf(edges[first]),
    todo = [edges[first].a, edges[first].b];
  while (todo.length) {
    const p = todo.pop()!;
    const here = edges.flatMap((e, i) =>
      !isLight(e) && (same(e.a, p) || same(e.b, p)) ? [i] : [],
    );
    if (here.length !== 2) continue;
    for (const i of here)
      if (!out.has(i) && lookOf(edges[i]) === look) {
        out.add(i);
        todo.push(same(edges[i].a, p) ? edges[i].b : edges[i].a);
      }
  }
  return [...out];
}
/** Almost level becomes level. */
export function straightened(edges: Edge[], chosen: number[]) {
  let list = edges,
    count = 0;
  for (const i of chosen) {
    const e = list[i];
    if (isLight(e)) continue;
    const dx = Math.abs(e.a.x - e.b.x),
      dy = Math.abs(e.a.y - e.b.y);
    const k = dx < 0.12 * dy ? "x" : dy < 0.12 * dx ? "y" : undefined;
    if (!k || Math.abs(e.a[k] - e.b[k]) < 0.05) continue;
    const v = (e.a[k] + e.b[k]) / 2;
    const { a, b } = e;
    list = pull(list, a, { ...a, [k]: v });
    list = pull(list, b, { ...b, [k]: v });
    count++;
  }
  return { edges: list, count };
}
export const strokes = (line: Point[], look: Look) =>
  line.slice(1).map((b, i) => dressed({ a: line[i], b }, look));

// From a hand to a line.
export function simpler(line: Point[], slack: number): Point[] {
  if (line.length < 3) return line;
  const a = line[0],
    b = line[line.length - 1];
  let far = 0,
    at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const d = same(a, b) ? distance(a, line[i]) : near(line[i], { a, b }).d;
    if (d > far) {
      far = d;
      at = i;
    }
  }
  return far <= slack
    ? [a, b]
    : [
        ...simpler(line.slice(0, at + 1), slack).slice(0, -1),
        ...simpler(line.slice(at), slack),
      ];
}
/** Moves the points inside a line, never those already joined to a wall. */
export function squared(line: Point[], held: number[] = []) {
  const out = line.map((p) => ({ ...p }));
  const shut = line.length > 3 && same(line[0], line[line.length - 1]);
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1],
      b = out[i];
    const dx = Math.abs(a.x - b.x),
      dy = Math.abs(a.y - b.y);
    if (Math.max(dx, dy) < 25) continue;
    for (const k of ["x", "y"] as const) {
      if ((k === "x" ? dx : dy) >= 0.09 * (k === "x" ? dy : dx)) continue;
      const before = held.includes(i - 1);
      if (held.includes(i)) {
        if (!before) a[k] = b[k];
      } else if (before || i > 1) b[k] = a[k];
      else a[k] = b[k] = (a[k] + b[k]) / 2;
    }
  }
  if (shut) out[out.length - 1] = { ...out[0] };
  return out;
}
export const box = ({ a, b }: Line) => [
  a,
  { x: b.x, y: a.y },
  b,
  { x: a.x, y: b.y },
  a,
];
export function round({ a, b }: Line) {
  const sides = 24;
  const m = middle({ a, b });
  const line = Array.from({ length: sides }, (_, i) => {
    const turn = (i / sides) * 2 * Math.PI;
    return {
      x: m.x + (Math.cos(turn) * (b.x - a.x)) / 2,
      y: m.y + (Math.sin(turn) * (b.y - a.y)) / 2,
    };
  });
  return [...line, line[0]];
}

// Openings where nobody wanted one.
function loose(edges: Edge[]) {
  const ends = new Map<string, (Point & { i: number }) | undefined>();
  edges.forEach((e, i) => {
    if (isLight(e)) return;
    for (const p of [e.a, e.b]) {
      const key = Math.round(p.x) + "," + Math.round(p.y);
      ends.set(key, ends.has(key) ? undefined : { ...p, i });
    }
  });
  return [...ends.values()].filter((p) => p !== undefined);
}
export type Gap = Line & { d: number };
export function gaps(edges: Edge[]): Gap[] {
  const free = loose(edges),
    used = new Set<number>(),
    out: Gap[] = [];
  free.forEach((p, n) => {
    if (used.has(n)) return;
    let best: { d: number; q: Point; m?: number } | undefined;
    free.forEach((q, m) => {
      if (m === n || used.has(m) || q.i === p.i) return;
      const d = distance(p, q);
      if (d < 1.35 * unit && d < (best?.d ?? Infinity)) best = { d, q, m };
    });
    const wall = nearest(edges, p, 0.5 * unit, (_, i) => i !== p.i);
    if (wall && wall.d < (best?.d ?? Infinity) - 4)
      best = { d: wall.d, q: wall };
    if (!best) return;
    used.add(n);
    if (best.m !== undefined) used.add(best.m);
    out.push({
      a: { x: p.x, y: p.y },
      b: { x: best.q.x, y: best.q.y },
      d: best.d,
    });
  });
  return out;
}
export function mend(edges: Edge[], gap: Gap, look: "wall" | "door" = "wall") {
  if (look === "door")
    return [...edges, dressed({ a: tenth(gap.a), b: tenth(gap.b) }, "door")];
  return gap.d < 0.22 * unit
    ? settled(pull(edges, gap.a, gap.b), gap.b)
    : weld(edges, [dressed(gap, "wall")]);
}

// Doors open the wall they are laid on, or fill an opening.
export type Spot = Line & { i?: number };
export function doorAt(
  edges: Edge[],
  p: Point,
  /** Free: anywhere on the wall, not only by half squares. */
  {
    squares = 1,
    reach,
    free,
  }: { squares?: number; reach: number; free?: boolean },
): Spot | undefined {
  const ends = loose(edges);
  let best: (Spot & { r: number }) | undefined;
  ends.forEach((a, i) =>
    ends.slice(i + 1).forEach((b) => {
      const d = distance(a, b),
        r = distance(p, middle({ a, b }));
      if (a.i === b.i || d <= 0.3 * unit || d >= 2.6 * unit) return;
      if (r < d / 2 + 8 && r < (best?.r ?? Infinity))
        best = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, r };
    }),
  );
  if (best) return { a: best.a, b: best.b };
  const wall = nearest(edges, p, reach, (e) => !isDoor(e));
  if (!wall) return;
  const { a, b } = wall.e;
  const long = distance(a, b),
    want = unit * squares;
  if (long <= want * 1.1) return { a, b, i: wall.i };
  let c = wall.t * long;
  const flat =
    Math.abs(a.x - b.x) < 3 ? "y" : Math.abs(a.y - b.y) < 3 ? "x" : undefined;
  if (flat && !free) {
    const v = a[flat] + (b[flat] - a[flat]) * wall.t;
    c = Math.abs(Math.round(v / (unit / 2)) * (unit / 2) - a[flat]);
  }
  c = Math.max(want / 2, Math.min(long - want / 2, c));
  const on = (t: number) => ({
    x: a.x + ((b.x - a.x) * t) / long,
    y: a.y + ((b.y - a.y) * t) / long,
  });
  return { a: on(c - want / 2), b: on(c + want / 2), i: wall.i };
}
/** As wide as it was pulled, from one side to the other. */
export function doorBetween(
  edges: Edge[],
  { a, b }: Line,
  reach: number,
): Spot | undefined {
  if (distance(a, b) < 12) return;
  const wall = nearest(edges, a, reach, (e) => !isDoor(e));
  if (!wall) return;
  const p = near(a, wall.e),
    q = near(b, wall.e);
  if (distance(p, q) < 10) return;
  return p.t < q.t ? { a: p, b: q, i: wall.i } : { a: q, b: p, i: wall.i };
}
export function hang(edges: Edge[], { a, b, i }: Spot, look: Look) {
  const door = dressed({ a: tenth(a), b: tenth(b) }, look);
  if (i === undefined) return single([...edges, door]);
  const e = edges[i];
  return settled(
    edges.toSpliced(i, 1, { ...e, b: door.a }, door, { ...e, a: door.b }),
  );
}

/** Takes away only what the eraser touches. */
export function rub(edges: Edge[], p: Point, size: number) {
  return edges.flatMap((e) => {
    if (isLight(e)) return distance(e.a, p) > size + 6 ? [e] : [];
    if (near(p, e).d > size) return [e];
    if (isDoor(e)) return [];
    const long = distance(e.a, e.b);
    const c =
      ((p.x - e.a.x) * (e.b.x - e.a.x) + (p.y - e.a.y) * (e.b.y - e.a.y)) /
      long;
    const off = Math.abs(turn(e.a, e.b, p)) / long;
    const half = Math.sqrt(Math.max(0, size * size - off * off));
    const on = (t: number) =>
      tenth({
        x: e.a.x + ((e.b.x - e.a.x) * t) / long,
        y: e.a.y + ((e.b.y - e.a.y) * t) / long,
      });
    return [
      ...(c - half > 4 ? [{ ...e, b: on(c - half) }] : []),
      ...(c + half < long - 4 ? [{ ...e, a: on(c + half) }] : []),
    ];
  });
}
export const outline = ({ t, pts }: Mark) =>
  t === "area" ? box({ a: pts[0], b: pts[1] }) : pts;
export const strikes = (mark: Mark, p: Point, reach: number) => {
  if (mark.t === "note") {
    const { w, h } = noteBox(mark.text!);
    const [q] = mark.pts;
    return (
      Math.abs(p.x - q.x) < (w * unit) / 2 + reach &&
      Math.abs(p.y - q.y) < (h * unit) / 2 + reach
    );
  }
  const line = outline(mark);
  return line.slice(1).some((b, i) => near(p, { a: line[i], b }).d < reach);
};

/** What a search has found, without touching what the master had drawn. */
export const unseen = (edges: Edge[], found: Edge[]) =>
  found.filter(
    (e) =>
      ![e.a, e.b, middle(e)].every((p) =>
        nearest(edges, p, 14, (q) => e.kind === "wall" || q.kind !== "wall"),
      ),
  );
export function adopt(edges: Edge[], found: Edge[]) {
  const walls = found
    .filter((e) => !isDoor(e))
    .map((e) => {
      const held = (p: Point) => {
        const { x, y } = corner(edges, p, 16) ?? nearest(edges, p, 14) ?? p;
        return { x, y };
      };
      return { ...e, a: held(e.a), b: held(e.b) };
    });
  let list = weld(edges, walls);
  for (const door of found.filter(isDoor)) {
    const long = distance(door.a, door.b);
    const wall = nearest(
      list,
      middle(door),
      14,
      (e) => e.kind === "wall" && distance(e.a, e.b) > long,
    );
    if (wall) {
      const p = near(door.a, wall.e),
        q = near(door.b, wall.e);
      if (distance(p, q) < 4) continue;
      const [a, b] = p.t < q.t ? [p, q] : [q, p];
      const e = list[wall.i],
        hung = { ...door, a: tenth(a), b: tenth(b) };
      list = settled(
        list.toSpliced(wall.i, 1, { ...e, b: hung.a }, hung, {
          ...e,
          a: hung.b,
        }),
      );
      continue;
    }
    const ends = loose(list);
    const held = (p: Point) => {
      const best = ends
        .map((q) => ({ x: q.x, y: q.y, d: distance(p, q) }))
        .filter(({ d }) => d < 26)
        .sort((m, n) => m.d - n.d)[0];
      return best ? { x: best.x, y: best.y } : p;
    };
    list = single([...list, { ...door, a: held(door.a), b: held(door.b) }]);
  }
  return list;
}

/** What is lit, or seen, from a point: the corners of one area. */
export function sight(o: Point, walls: Line[], size: Point, far = Infinity) {
  const w = size.x,
    h = size.y;
  const frame = [
    [0, 0, w, 0],
    [w, 0, w, h],
    [w, h, 0, h],
    [0, h, 0, 0],
  ].map(([a, b, c, d]) => ({ a: { x: a, y: b }, b: { x: c, y: d } }));
  const all = [
    ...(far < Infinity ? walls.filter((e) => near(o, e).d < far) : walls),
    ...frame,
  ];
  const angles: number[] = [];
  for (const e of all)
    for (const p of [e.a, e.b]) {
      const angle = Math.atan2(p.y - o.y, p.x - o.x);
      angles.push(angle - 1e-4, angle, angle + 1e-4);
    }
  if (far < Infinity)
    for (let i = 0; i < 48; i++) angles.push((i / 48) * Math.PI * 2 - Math.PI);
  return angles
    .sort((a, b) => a - b)
    .map((angle) => {
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      let t = Math.min(far, 1e5);
      for (const { a, b } of all) {
        const ex = b.x - a.x,
          ey = b.y - a.y;
        const det = dx * ey - dy * ex;
        if (Math.abs(det) < 1e-9) continue;
        const wx = a.x - o.x,
          wy = a.y - o.y;
        const k = (wx * ey - wy * ex) / det,
          u = (wx * dy - wy * dx) / det;
        if (k > 0 && k < t && u >= -1e-6 && u <= 1 + 1e-6) t = k;
      }
      return { x: o.x + dx * t, y: o.y + dy * t };
    });
}
/** One step of the piece that tries the map. It tells what is in the way. */
export function walk(edges: Edge[], open: Set<number>, from: Point, to: Point) {
  const m = middle({ a: from, b: to });
  const passing = [...open].some(
    (i) => edges[i] && near(m, edges[i]).d < 0.15 * unit,
  );
  return passing
    ? undefined
    : edges.find(
        (e, i) => !open.has(i) && stops(e) && cross(from, to, e.a, e.b),
      );
}

/** Segments in a row become one. */
export function united(edges: Edge[], chosen: number[]) {
  const out = edges.slice() as (Edge | undefined)[];
  let count = 0;
  for (let again = true; again;) {
    again = false;
    for (const i of chosen)
      for (const j of chosen) {
        const e = out[i],
          f = out[j];
        if (i === j || !e || !f || isLight(e) || lookOf(e) !== lookOf(f))
          continue;
        const [from, mid] =
          same(e.b, f.a) || same(e.b, f.b) ? [e.a, e.b] : [e.b, e.a];
        const to = same(mid, f.a) ? f.b : same(mid, f.b) ? f.a : undefined;
        if (!to || same(from, to) || near(mid, { a: from, b: to }).d > 1)
          continue;
        out[i] = { ...e, a: from, b: to };
        out[j] = undefined;
        count++;
        again = true;
      }
  }
  return { edges: out.filter((e) => e !== undefined), count };
}
