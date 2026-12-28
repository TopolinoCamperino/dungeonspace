import {
  corner,
  distance,
  meet,
  near,
  nearest,
  same,
  simpler,
  squared,
  unit,
  type Edge,
  type Line,
  type Point,
} from "./plan-edit";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };

/**
 * What the magnet feels under the pen. Walls may be plain dark ink, and then
 * their middle attracts, or painted, and then only their outlines are sure.
 */
export class Ink {
  readonly width: number;
  readonly height: number;
  readonly painted: boolean;
  private ridge: Float32Array;
  private tones: Float32Array[];
  /** Pixels of this picture for each unit of the drawing. */
  private scale: number;
  private trail?: Int32Array;

  constructor({ width, height, data }: Pixels, scale = 1) {
    this.width = width;
    this.height = height;
    this.scale = scale;
    const n = width * height;
    const dark = new Uint8Array(n);
    this.tones = [0, 1, 2].map(() => new Float32Array(n));
    let black = 0;
    for (let i = 0; i < n; i++) {
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      if (r + g + b < 150) {
        dark[i] = 1;
        black++;
      }
      this.tones[0][i] = r;
      this.tones[1][i] = g;
      this.tones[2][i] = b;
    }
    this.ridge = averaged(dark, width, height, 5);
    let full = 0;
    for (let i = 0; i < n; i++) if (dark[i] && this.ridge[i] > 0.7) full++;
    this.painted = full < 0.45 * black || !black;
    if (!this.painted) return;
    const soft = this.tones.map((tone) => averaged(tone, width, height, 2));
    const edge = new Float32Array(n);
    for (let y = 4; y < height - 4; y++)
      for (let x = 4; x < width - 4; x++) {
        const i = y * width + x;
        let across = 0,
          down = 0;
        for (const tone of soft) {
          across += Math.abs(tone[i + 3] - tone[i - 3]);
          down += Math.abs(tone[i + 3 * width] - tone[i - 3 * width]);
        }
        edge[i] = Math.min(1, Math.hypot(across, down) / 230);
      }
    this.ridge = edge;
  }

  /** The best point of the drawing around one. */
  pull(at: Point, reach: number): Point | undefined {
    const p = this.enter(at),
      far = Math.max(2, reach * this.scale);
    const least = this.painted ? 0.3 : 0.42;
    let best = 0.3,
      hit: Point | undefined;
    const x1 = Math.min(this.width - 1, p.x + far),
      y1 = Math.min(this.height - 1, p.y + far);
    for (let y = Math.max(0, Math.floor(p.y - far)); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(p.x - far)); x <= x1; x++) {
        const d = Math.hypot(x - p.x, y - p.y);
        const ink = this.ridge[y * this.width + x];
        if (d > far || ink < least) continue;
        const value = ink * 1.6 - (0.55 * d) / far;
        if (value > best) {
          best = value;
          hit = { x, y };
        }
      }
    return hit && this.leave(hit);
  }

  /** How clear the outline is along a line. What is only beside it cancels out. */
  crisp(from: Point, to: Point) {
    const a = this.enter(from),
      b = this.enter(to);
    const long = distance(a, b);
    if (!long) return 0;
    const n = Math.max(12, Math.min(90, Math.round(long / 5)));
    const nx = (-(b.y - a.y) / long) * 2,
      ny = ((b.x - a.x) / long) * 2;
    const sums = [0, 0, 0];
    let count = 0;
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n,
        y = a.y + ((b.y - a.y) * i) / n;
      const u = Math.round(x + nx),
        v = Math.round(y + ny),
        p = Math.round(x - nx),
        q = Math.round(y - ny);
      if (
        Math.min(u, v, p, q) < 0 ||
        Math.max(u, p) >= this.width ||
        Math.max(v, q) >= this.height
      )
        continue;
      count++;
      this.tones.forEach((tone, c) => {
        sums[c] += tone[v * this.width + u] - tone[q * this.width + p];
      });
    }
    return count ? sums.reduce((all, v) => all + Math.abs(v), 0) / count : 0;
  }

  /** Slides an almost right line onto the painted wall. */
  lock(a: Point, b: Point, reach = 24): Line | undefined {
    const long = distance(a, b);
    if (!this.painted || long < 40) return;
    const dx = Math.abs(a.x - b.x),
      dy = Math.abs(a.y - b.y);
    const p = { ...a },
      q = { ...b };
    const level = dy < 0.1 * dx,
      upright = !level && dx < 0.1 * dy;
    if (level) p.y = q.y = (a.y + b.y) / 2;
    if (upright) p.x = q.x = (a.x + b.x) / 2;
    const nx = -(q.y - p.y) / long,
      ny = (q.x - p.x) / long;
    const lean = level || upright ? 0 : 8;
    let best = 26,
      hit: Line | undefined;
    for (let o = -reach; o <= reach; o++)
      for (let k = -lean; k <= lean; k += 2) {
        const u = { x: p.x + nx * o, y: p.y + ny * o },
          v = { x: q.x + nx * (o + k), y: q.y + ny * (o + k) };
        const value = this.crisp(u, v) * (1 - (0.45 * Math.abs(o)) / reach);
        if (value > best) {
          best = value;
          hit = { a: u, b: v };
        }
      }
    return hit;
  }

  /** Every way that follows the drawing from a point. */
  start(at: Point) {
    const { width, height, ridge } = this;
    const w = Math.floor(width / 4),
      h = Math.floor(height / 4),
      n = w * h;
    const cost = new Float64Array(n).fill(Infinity);
    const trail = new Int32Array(n).fill(-1);
    const heap: number[] = [],
      keys: number[] = [];
    const push = (key: number, value: number) => {
      let i = heap.length;
      heap.push(value);
      keys.push(key);
      while (i) {
        const up = (i - 1) >> 1;
        if (keys[up] <= key) break;
        heap[i] = heap[up];
        keys[i] = keys[up];
        i = up;
      }
      heap[i] = value;
      keys[i] = key;
    };
    const pop = () => {
      const value = heap[0],
        key = keys[0];
      const last = heap.pop()!,
        lastKey = keys.pop()!;
      const m = heap.length;
      if (m) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= m) break;
          if (c + 1 < m && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= lastKey) break;
          heap[i] = heap[c];
          keys[i] = keys[c];
          i = c;
        }
        heap[i] = last;
        keys[i] = lastKey;
      }
      return [key, value];
    };
    const first = this.cell(at);
    cost[first] = 0;
    push(0, first);
    while (heap.length) {
      const [key, v] = pop();
      if (key > cost[v]) continue;
      const x = v % w,
        y = Math.floor(v / w);
      for (let dy = -1; dy < 2; dy++)
        for (let dx = -1; dx < 2; dx++) {
          const u = x + dx,
            t = y + dy;
          if ((!dx && !dy) || u < 0 || t < 0 || u >= w || t >= h) continue;
          const ink = Math.min(1, ridge[t * 4 * width + u * 4] / 0.75);
          const next = key + (dx && dy ? 1.414 : 1) * (1 + 16 * (1 - ink) ** 2);
          const i = t * w + u;
          if (next < cost[i]) {
            cost[i] = next;
            trail[i] = v;
            push(next, i);
          }
        }
    }
    this.trail = trail;
  }
  /** Along the drawing, from the point of the last start. */
  follow(from: Point, to: Point): Point[] {
    if (!this.trail) return [from, to];
    const w = Math.floor(this.width / 4);
    const out: Point[] = [];
    let v = this.cell(to);
    for (let n = 0; v >= 0 && n < 8000; n++) {
      const p = this.leave({ x: (v % w) * 4, y: Math.floor(v / w) * 4 });
      out.push(this.pull(p, 6) ?? p);
      v = this.trail[v];
    }
    out.reverse();
    if (out.length < 2) return [from, to];
    out[0] = from;
    out[out.length - 1] = to;
    if (this.painted) {
      const line = this.lock(from, to, 18);
      if (line && this.crisp(line.a, line.b) > 60) return [from, to];
      return simpler(out, 5);
    }
    const line = simpler(out, 3.6);
    return squared(line, [0, line.length - 1]);
  }

  private enter = (p: Point) => ({
    x: p.x * this.scale,
    y: p.y * this.scale,
  });
  private leave = (p: Point) => ({
    x: p.x / this.scale,
    y: p.y / this.scale,
  });
  private cell(at: Point) {
    const p = this.enter(at);
    const w = Math.floor(this.width / 4),
      h = Math.floor(this.height / 4);
    const x = Math.max(0, Math.min(w - 1, Math.round(p.x / 4))),
      y = Math.max(0, Math.min(h - 1, Math.round(p.y / 4)));
    return y * w + x;
  }
}

/** The mean around every pixel costs the same whatever the size. */
function averaged(
  value: ArrayLike<number>,
  width: number,
  height: number,
  r: number,
) {
  const w = width + 1;
  const sum = new Float64Array(w * (height + 1)),
    out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      line += value[y * width + x];
      sum[(y + 1) * w + x + 1] = sum[y * w + x + 1] + line;
    }
  }
  const n = (2 * r + 1) ** 2;
  for (let y = r; y < height - r; y++)
    for (let x = r; x < width - r; x++) {
      const top = (y - r) * w,
        low = (y + r + 1) * w;
      out[y * width + x] =
        (sum[low + x + r + 1] -
          sum[top + x + r + 1] -
          sum[low + x - r] +
          sum[top + x - r]) /
        n;
    }
  return out;
}

export type Hold = {
  edges: Edge[];
  /** Missing while the picture is read, or when its magnet is off. */
  ink?: Ink;
  walls: boolean;
  grid: boolean;
  /** Units for each pixel of the screen. */
  px: number;
  /** Alt: nothing attracts. */
  free?: boolean;
  /** Shift: by eighths of a turn. */
  square?: boolean;
  size: Point;
};
export type Held = Point & {
  why?: "Angolo" | "45°" | "Muro" | "Disegno" | "Griglia";
};
export function snap(
  at: Point,
  { edges, ink, walls, grid, px, free, square, size }: Hold,
  {
    from,
    only,
    wide = 1,
  }: {
    from?: Point;
    only?: (edge: Edge) => boolean;
    wide?: number;
  } = {},
): Held {
  const p = {
    x: Math.max(0, Math.min(size.x, at.x)),
    y: Math.max(0, Math.min(size.y, at.y)),
  };
  if (free) return p;
  const end = walls && corner(edges, p, 13 * px, only);
  if (end) return { x: end.x, y: end.y, why: "Angolo" };
  if (from && square) {
    const d = distance(from, p),
      eighth = Math.PI / 4;
    const angle =
      Math.round(Math.atan2(p.y - from.y, p.x - from.x) / eighth) * eighth;
    return {
      x: from.x + Math.cos(angle) * d,
      y: from.y + Math.sin(angle) * d,
      why: "45°",
    };
  }
  const wall = walls && nearest(edges, p, 9 * px, only);
  if (wall) return { x: wall.x, y: wall.y, why: "Muro" };
  if (ink && (!ink.painted || wide > 1)) {
    const q = ink.pull(p, Math.min(40, 16 * px * wide));
    if (q) {
      // Almost level with the point before: level.
      if (from)
        for (const [k, o] of [
          ["x", "y"],
          ["y", "x"],
        ] as const)
          if (Math.abs(q[k] - from[k]) < 5 && Math.abs(q[o] - from[o]) > 30)
            q[k] = from[k];
      return { ...q, why: "Disegno" };
    }
  }
  if (grid) {
    const half = unit / 2;
    const q = {
      x: Math.round(p.x / half) * half,
      y: Math.round(p.y / half) * half,
    };
    if (distance(p, q) < 16 * px) return { ...q, why: "Griglia" };
  }
  return p;
}

/** The end of a line near a wall reaches it, along its own direction. */
export function reach(edges: Edge[], line: Line, end: "a" | "b", far = 30) {
  const p = line[end];
  const c = corner(edges, p, 14);
  if (c && near(c, line).d < 6) return { x: c.x, y: c.y };
  const wall = nearest(edges, p, far);
  const x = wall && meet(line, wall.e);
  return x && distance(x, p) < far + 14 && near(x, wall.e).d < 6 ? x : p;
}

/**
 * The long sides find their wall, and the corners are where they cross. On a
 * map without painted walls only the corners rounded by the hand change.
 */
export function settle(line: Point[], ink?: Ink, span = 2.4 * unit) {
  if (line.length < 2) return line;
  const shut = line.length > 3 && distance(line[0], line[line.length - 1]) < 1;
  const wide = (ink ? 1.6 : 0.9) * unit;
  type Side = Line & { long?: boolean };
  const make = (a: Point, b: Point): Side =>
    distance(a, b) >= wide
      ? { a, b, long: true, ...ink?.lock(a, b) }
      : { a, b };
  let sides = line.slice(1).map((b, i) => make(line[i], b));
  for (let i = 0, turns = 0; i < sides.length && turns < 400; turns++) {
    const n = sides.length;
    if (!sides[i].long || n < 2) {
      i++;
      continue;
    }
    // Short sides between two long ones are a corner made by hand.
    let k = 1,
      gap = 0;
    while (k < n && !sides[(i + k) % n].long) {
      gap += distance(sides[(i + k) % n].a, sides[(i + k) % n].b);
      k++;
    }
    const j = (i + k) % n;
    if (k >= n || i + k > (shut ? n : n - 1) || gap > span) {
      i++;
      continue;
    }
    const p = sides[i],
      q = sides[j];
    const drop = (both: boolean) => {
      const gone = new Set(
        Array.from({ length: k - 1 }, (_, m) => (i + 1 + m) % n),
      );
      if (both) gone.add(j);
      sides = sides.filter((_, m) => !gone.has(m));
      if (j < i) i -= [...gone].filter((m) => m < i).length;
    };
    const ux = p.b.x - p.a.x,
      uy = p.b.y - p.a.y;
    const sin =
      Math.abs(ux * (q.b.y - q.a.y) - uy * (q.b.x - q.a.x)) /
      distance(p.a, p.b) /
      distance(q.a, q.b);
    const ahead = { a: p.a, b: { x: p.b.x + ux, y: p.b.y + uy } };
    const flat = ink || near(p.b, { a: p.a, b: q.b }).d < 10;
    if (sin < 0.2 && n > 3 && flat && near(q.a, ahead).d < 24) {
      sides[i] = make(p.a, q.b);
      drop(true);
      i = Math.min(i, sides.length - 1);
      continue;
    }
    const x = meet(p, q);
    if (x && distance(x, p.b) < span && distance(x, q.a) < span) {
      p.b = q.a = x;
      drop(false);
    }
    i++;
  }
  const mid = (p: Point, q: Point) => ({
    x: (p.x + q.x) / 2,
    y: (p.y + q.y) / 2,
  });
  const last = sides[sides.length - 1];
  const out = [
    sides[0].a,
    ...sides.map((side, i) =>
      side === last ? side.b : mid(side.b, sides[i + 1].a),
    ),
  ];
  if (shut) out[0] = out[out.length - 1] = mid(sides[0].a, last.b);
  return out.map((p) => ({ ...p }));
}

/** A line drawn by hand, as it was meant. Precision goes from 1 to 10. */
export function tidy(raw: Point[], hold: Hold, precision: number) {
  const { ink, free, px } = hold;
  let line = [raw[0]];
  for (const p of raw) if (distance(p, line[line.length - 1]) > 7) line.push(p);
  if (line.length < 2) return line;
  const shut =
    distance(line[0], line[line.length - 1]) < 24 * px && line.length > 8;
  const felt = !free && ink;
  const on =
    felt && !ink.painted
      ? line.map((p) => ink.pull(p, Math.min(36, 18 * px)))
      : [];
  if (on.length && on.filter(Boolean).length > 0.45 * line.length)
    line = line.map((p, i) => on[i] ?? p);
  else if (!on.length)
    // The tremble of the hand, not the corners of who draws with few points.
    line = line.map((p, i) => {
      const a = line[Math.max(0, i - 2)],
        b = line[Math.min(line.length - 1, i + 2)];
      return i && i < line.length - 1 && distance(a, b) < 44
        ? { x: (a.x + p.x + b.x) / 3, y: (a.y + p.y + b.y) / 3 }
        : p;
    });
  const held: number[] = [];
  if (!shut)
    for (const at of [0, line.length - 1]) {
      const s = snap(line[at], hold);
      if (s.why !== "Angolo" && s.why !== "Muro") continue;
      line[at] = { x: s.x, y: s.y };
      held.push(at);
    }
  if (shut) line.push({ ...line[0] });
  // A hand trembles by pixels of the screen, however large the map is.
  const shake =
    felt && ink.painted ? 3.4 : Math.min(2.5, Math.max(1.3, 1.3 * px));
  const slack = (12 - precision) * shake;
  const half = Math.floor(line.length / 2);
  const few = shut
    ? [
        ...simpler(line.slice(0, half + 1), slack).slice(0, -1),
        ...simpler(line.slice(half), slack),
      ]
    : simpler(line, slack);
  const level = (points: Point[]) =>
    squared(
      points,
      held.map((i) => (i ? points.length - 1 : 0)),
    );
  const neat = level(few);
  if (!felt || !ink.painted)
    return level(settle(neat, undefined, (12 - precision) * 18));
  const done = settle(neat, ink);
  if (!shut && done.length > 1) {
    const n = done.length - 1;
    done[0] = reach(hold.edges, { a: done[0], b: done[1] }, "a");
    done[n] = reach(hold.edges, { a: done[n - 1], b: done[n] }, "b");
  }
  return done;
}

/** Each side of a room goes on the wall already drawn there, or painted. */
export function room({ a, b }: Line, { ink, edges, walls }: Hold) {
  if (!ink?.painted) return { a, b, moved: false };
  const [x0, x1] = [a.x, b.x].sort((p, q) => p - q),
    [y0, y1] = [a.y, b.y].sort((p, q) => p - q);
  const side = (k: "x" | "y", v: number, from: number, to: number) => {
    const o = k === "x" ? "y" : "x";
    const drawn =
      walls &&
      edges
        .filter(
          (e) =>
            e.kind !== "light" &&
            Math.abs(e.a[k] - e.b[k]) < 2 &&
            Math.abs(e.a[k] - v) < 26 &&
            Math.min(e.a[o], e.b[o]) < to + 34 &&
            Math.max(e.a[o], e.b[o]) > from - 34,
        )
        .sort((p, q) => Math.abs(p.a[k] - v) - Math.abs(q.a[k] - v))[0];
    if (drawn) return drawn.a[k];
    const end = (at: number) => ({ [k]: v, [o]: at }) as Point;
    return ink.lock(end(from + 14), end(to - 14), 26)?.a[k] ?? v;
  };
  const p = { x: side("x", x0, y0, y1), y: side("y", y0, x0, x1) },
    q = { x: side("x", x1, y0, y1), y: side("y", y1, x0, x1) };
  return {
    a: p,
    b: q,
    moved: !same(p, { x: x0, y: y0 }) || !same(q, { x: x1, y: y1 }),
  };
}
