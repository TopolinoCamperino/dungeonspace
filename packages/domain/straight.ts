import { resized, shapes, where, type Plane, type Spot } from "./raster.ts";

/** Side at which a square is examined. Every measure below comes from it. */
const S = 40;

/** A wall along y at a given x, or the other way round when it is `flat`. */
type Wall = {
  flat: boolean;
  x: number;
  from: number;
  to: number;
  strength: number;
};
type Field = { w: number; h: number; at: Float32Array };
const field = (w: number, h: number): Field => ({
  w,
  h,
  at: new Float32Array(w * h),
});

/** Mean of a window along x (`step` 1) or along y (`step` the width). */
function mean(src: Field, size: number, along: "x" | "y"): Field {
  const out = field(src.w, src.h),
    r = size >> 1;
  const [step, next, long, count] =
    along === "x" ? [1, src.w, src.w, src.h] : [src.w, 1, src.h, src.w];
  for (let k = 0; k < count; k++) {
    const at = (i: number) =>
      src.at[k * next + Math.max(0, Math.min(long - 1, i)) * step];
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < long; i++) {
      out.at[k * next + i * step] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
  }
  return out;
}
/** Three means in a row are close to a soft brush. */
const soft = (src: Field, size: number) => {
  let out = src;
  for (let i = 0; i < 3; i++) out = mean(mean(out, size, "x"), size, "y");
  return out;
};
const middle = (values: number[]) =>
  values.length ? [...values].sort((a, b) => a - b)[values.length >> 1] : 0;
const turned = (src: Field): Field => {
  const out = field(src.h, src.w);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      out.at[x * src.h + y] = src.at[y * src.w + x];
  return out;
};

/** How long an edge keeps its side: a wall does, a floor or a bush does not. */
function edges(channels: Field[], clear: number): Field {
  const { w, h } = channels[0],
    out = field(w, h);
  for (const c of channels) {
    const g = field(w, h);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const d =
          c.at[i + 1 - w] -
          c.at[i - 1 - w] +
          2 * (c.at[i + 1] - c.at[i - 1]) +
          c.at[i + 1 + w] -
          c.at[i - 1 + w];
        g.at[i] = Math.max(-1, Math.min(1, d / clear));
      }
    const m = mean(g, 3 * S + 1, "y");
    for (let i = 0; i < m.at.length; i++)
      out.at[i] = Math.max(out.at[i], Math.abs(m.at[i]));
  }
  // What is left by chance is taken off.
  for (let i = 0; i < out.at.length; i++)
    out.at[i] = Math.max(0, out.at[i] - 0.3) / 0.7;
  return out;
}

/** Bands of long parallel edges: the two faces, the snow and the stones. */
function bands(e: Field, flat: boolean): Wall[] {
  const { w, h } = e;
  const band = soft(mean(e, S / 2 + 1, "x"), 3);
  const peak = where({ w, h }, (i) => {
    const v = band.at[i],
      x = i % w;
    if (v <= 0.2) return false;
    for (let a = Math.max(0, x - 14); a <= Math.min(w - 1, x + 14); a++)
      if (band.at[i - x + a] > v) return false;
    return true;
  });
  const near = field(w, h);
  near.at.set(peak.at);
  const joined = mean(mean(near, 7, "x"), 33, "y");
  const s = shapes(where({ w, h }, (i) => joined.at[i] > 1e-4));
  const found = Array.from({ length: s.count }, () => ({
    x: [] as number[],
    from: h,
    to: 0,
    sum: 0,
  }));
  peak.at.forEach((v, i) => {
    if (!v) return;
    const f = found[s.at[i]],
      y = (i / w) | 0;
    f.x.push(i % w);
    f.from = Math.min(f.from, y);
    f.to = Math.max(f.to, y);
    f.sum += band.at[i];
  });
  return found.flatMap(({ x, from, to, sum }) =>
    to - from >= 3 * S && sum / x.length >= 0.42
      ? [{ flat, x: middle(x), from, to, strength: sum / x.length }]
      : [],
  );
}

/** Pieces of one wall become one, in the middle of its band. */
function whole(walls: Wall[], e: Field): Wall[] {
  const weight = (g: Wall) => (g.to - g.from) * g.strength;
  const join = (list: Wall[], apart: number) => {
    const out: Wall[] = [];
    for (const q of [...list].sort((a, b) => weight(b) - weight(a))) {
      const g = out.find(
        (g) =>
          Math.abs(g.x - q.x) < apart * S &&
          q.from < g.to + 2.2 * S &&
          g.from < q.to + 2.2 * S,
      );
      if (!g) {
        out.push({ ...q });
        continue;
      }
      const a = weight(g),
        b = weight(q);
      g.x = (g.x * a + q.x * b) / (a + b);
      g.from = Math.min(g.from, q.from);
      g.to = Math.max(g.to, q.to);
    }
    return out;
  };
  const smooth = mean(e, S / 2 + 1, "x");
  const out = join(walls, 0.75);
  for (const g of out) {
    let sum = 0,
      all = 0;
    const x = Math.trunc(g.x);
    for (let y = g.from; y < g.to; y++)
      for (
        let a = Math.max(0, x - S / 2);
        a <= Math.min(e.w - 1, x + S / 2);
        a++
      ) {
        const v = e.at[y * e.w + a];
        sum += v * a;
        all += v;
      }
    if (all) g.x = sum / all;
    // Beside furniture a wall is fainter, but it goes on.
    const seen = (y: number) => {
      const x = Math.round(g.x);
      for (let a = Math.max(0, x - 14); a <= Math.min(e.w - 1, x + 14); a++)
        if (smooth.at[y * e.w + a] > 0.22) return true;
      return false;
    };
    for (const step of [-1, 1])
      for (
        let y = step < 0 ? g.from : g.to, missing = 0;
        y >= 0 && y < e.h && missing < 0.8 * S;
        y += step
      )
        if (seen(y)) {
          missing = 0;
          if (step < 0) g.from = y;
          else g.to = y;
        } else missing++;
  }
  // Two faces of a thick wall: a room is never this narrow.
  return join(out, 0.95);
}

/** Only walls that go from one wall to another: a table or a rug does not. */
function closed(walls: Wall[], w: number, h: number): Wall[] {
  const reach = 1.9 * S;
  for (;;) {
    const kept = walls.flatMap((g) => {
      const [a, b] = [g.from, g.to].map(
        (end) =>
          walls
            .filter(
              (o) =>
                o.flat !== g.flat &&
                Math.abs(o.x - end) < reach &&
                o.from - reach < g.x &&
                g.x < o.to + reach,
            )
            .sort((p, q) => Math.abs(p.x - end) - Math.abs(q.x - end))[0],
      );
      // A building may go on beyond the picture.
      const size = g.flat ? w : h;
      const from = a ? a.x : g.from < S ? 0 : -1,
        to = b ? b.x : g.to > size - S ? size : -1;
      return from >= 0 && to >= 0 && a !== b ? [{ g, from, to }] : [];
    });
    if (kept.length === walls.length)
      return kept.map(({ g, from, to }) => ({
        ...g,
        from: Math.min(from, to),
        to: Math.max(from, to),
      }));
    walls = kept.map(({ g }) => g);
  }
}

/** Where a wall stops looking like itself for about the width of a door. */
function openings(wall: Wall, across: Wall[], channels: Field[]) {
  const { w, h } = channels[0],
    r = 12;
  const first = Math.max(0, Math.round(wall.from)),
    last = Math.min(h - 1, Math.round(wall.to));
  const off = new Float32Array(last - first + 1);
  for (const c of channels)
    for (let o = -r; o <= r; o++) {
      const x = Math.max(0, Math.min(w - 1, Math.round(wall.x) + o));
      const line = Array.from(off, (_, i) => {
        let sum = 0;
        for (let k = -6; k <= 6; k++)
          sum += c.at[Math.max(0, Math.min(h - 1, first + i + k)) * w + x] / 13;
        return sum;
      });
      const usual = middle(line);
      line.forEach((v, i) => (off[i] += Math.abs(v - usual)));
    }
  const usual = middle([...off]);
  const crossed = across.map((o) => o.x);
  const out: { from: number; to: number }[] = [];
  let start = -1,
    sum = 0;
  for (let i = 0; i <= off.length; i++) {
    const y = first + i;
    const odd =
      i < off.length &&
      off[i] > 1.6 * usual &&
      crossed.every((x) => Math.abs(x - y) > 0.45 * S);
    if (odd) {
      if (start < 0) {
        start = i;
        sum = 0;
      }
      sum += off[i];
    } else if (start >= 0) {
      const long = i - start;
      if (long >= 0.8 * S && long <= 3 * S && sum / long >= 1.8 * usual)
        out.push({ from: first + start, to: y });
      start = -1;
    }
  }
  return out;
}

/**
 * Straight walls of a painted building, drawn without black ink. They are told
 * from furniture because they are long, made of parallel edges, and closed.
 * The answer is in pixels of the picture; it is empty when no rooms are seen.
 */
export function straightWalls(colours: Plane[], step: number) {
  const z = S / step,
    w = Math.round(colours[0].w * z),
    h = Math.round(colours[0].h * z);
  const none = { walls: [] as [Spot, Spot][], doors: [] as [Spot, Spot][] };
  if (w < 6 * S || h < 6 * S) return none;
  const upright = colours.map((c) => {
    const small: Plane = resized(c, w, h);
    const f = field(w, h);
    f.at.set(small.at);
    return f;
  });
  const flat = upright.map(turned);
  // A map drawn at night has the same walls with less light on them.
  const sample = upright[1].at.filter((_, i) => i % 97 === 0).sort();
  const spread =
    sample[Math.floor(sample.length * 0.95)] -
    sample[Math.floor(sample.length * 0.05)];
  const clear = Math.max(16, Math.min(48, spread / 4));
  let walls = [upright, flat].flatMap((channels, i) => {
    const e = edges(
      channels.map((c) => soft(c, 3)),
      clear,
    );
    return whole(bands(e, i === 1), e);
  });
  // The frame of a page is made of long straight edges too.
  walls = walls.filter(({ flat, x }) => {
    const size = flat ? h : w;
    return x > 0.05 * size && x < 0.95 * size;
  });
  walls = closed(walls, w, h);
  if (walls.length < 4) return none;
  const out = { walls: [] as [Spot, Spot][], doors: [] as [Spot, Spot][] };
  for (const wall of walls) {
    const spot = (y: number): Spot =>
      wall.flat ? { x: y / z, y: wall.x / z } : { x: wall.x / z, y: y / z };
    const across = walls.filter(
      (o) => o.flat !== wall.flat && o.from - 1 <= wall.x && wall.x <= o.to + 1,
    );
    const doors = openings(wall, across, wall.flat ? flat : upright);
    for (const { from, to } of doors) out.doors.push([spot(from), spot(to)]);
    // Walls are cut at doors and where they meet.
    const cuts = [
      wall.from,
      wall.to,
      ...across.map((o) => o.x).filter((x) => x > wall.from && x < wall.to),
      ...doors.flatMap(({ from, to }) => [from, to]),
    ].sort((a, b) => a - b);
    cuts.slice(1).forEach((to, i) => {
      const from = cuts[i],
        half = (from + to) / 2;
      if (to - from > 1 && !doors.some((d) => d.from < half && half < d.to))
        out.walls.push([spot(from), spot(to)]);
    });
  }
  return out;
}
