import {
  around,
  blurred,
  closing,
  darker,
  depth,
  flood,
  grown,
  lighter,
  longest,
  median,
  not,
  opening,
  plane,
  resized,
  rounded,
  sealed,
  shapes,
  simpler,
  skeleton,
  strokes,
  unit,
  where,
  worn,
  type Plane,
  type Spot,
} from "./raster.ts";
import { straightWalls } from "./straight.ts";

/** Changes with the results, so that saved proposals tell who made them. */
export const engine = 2;
/** Side at which a square is examined. Every measure below comes from it. */
const square = 104,
  largest = 16_000_000;

export type Picture = {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
};
export type Found = { walls: [Spot, Spot][]; doors: [Spot, Spot][] };
type Door = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  short: number;
};

const percentile = (
  values: number[] | Float32Array | Uint16Array,
  p: number,
) => {
  const sorted = Float32Array.from(values).sort();
  const at = ((sorted.length - 1) * p) / 100,
    low = Math.floor(at);
  return sorted.length
    ? sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low)
    : 0;
};
const tally = (at: Int32Array, count: number, test: (i: number) => boolean) => {
  const out = new Int32Array(count);
  for (let i = 0; i < at.length; i++) if (at[i] && test(i)) out[at[i]]++;
  return out;
};
const half = (src: Plane) => {
  const w = src.w >> 1,
    h = src.h >> 1;
  return where({ w, h }, (i) => {
    const p = ((i / w) | 0) * 2 * src.w + (i % w) * 2;
    return !!(
      src.at[p] |
      src.at[p + 1] |
      src.at[p + src.w] |
      src.at[p + src.w + 1]
    );
  });
};
const double = (src: Plane, w: number, h: number) =>
  where({ w, h }, (i) => {
    const x = Math.min(src.w - 1, (i % w) >> 1),
      y = Math.min(src.h - 1, ((i / w) | 0) >> 1);
    return !!src.at[y * src.w + x];
  });

/** Pixels inside a rectangle turned like a door, with a margin. */
function* inside(
  door: Door,
  along: number,
  across: number,
  { w, h }: { w: number; h: number },
) {
  const r = Math.hypot(along, across);
  for (
    let y = Math.max(0, Math.floor(door.y - r));
    y <= Math.min(h - 1, door.y + r);
    y++
  )
    for (
      let x = Math.max(0, Math.floor(door.x - r));
      x <= Math.min(w - 1, door.x + r);
      x++
    ) {
      const u = (x - door.x) * door.dx + (y - door.y) * door.dy,
        v = (y - door.y) * door.dx - (x - door.x) * door.dy;
      if (Math.abs(u) <= along + 0.5 && Math.abs(v) <= across + 0.5)
        yield y * w + x;
    }
}

/** Titles: four or more shapes of like height, side by side on one line. */
function writing(s: Shapes, S: number) {
  const list: { n: number; x: number; base: number; w: number; h: number }[] =
    [];
  for (let n = 1; n < s.count; n++)
    if (s.high[n] > 0.2 * S && s.high[n] < 3 * S && s.wide[n] < 3 * S)
      list.push({
        n,
        x: s.left[n],
        base: s.top[n] + s.high[n],
        w: s.wide[n],
        h: s.high[n],
      });
  list.sort((a, b) => a.x - b.x);
  const word = Array.from({ length: s.count }, (_, n) => n);
  const root = (n: number) => {
    while (word[n] !== n) n = word[n] = word[word[n]];
    return n;
  };
  list.forEach((p, i) => {
    for (let j = i + 1; j < list.length; j++) {
      const q = list[j],
        gap = q.x - p.x - p.w;
      if (gap > 1.3 * S) break;
      if (
        gap <= 0.45 * Math.min(p.h, q.h) &&
        gap > -0.3 * p.w &&
        Math.abs(q.base - p.base) < 0.13 * Math.max(p.h, q.h) &&
        q.h / p.h > 0.55 &&
        q.h / p.h < 1.8
      )
        word[root(q.n)] = root(p.n);
    }
  });
  const letters = new Int32Array(s.count);
  for (const { n } of list) letters[root(n)]++;
  return where({ w: s.count, h: 1 }, (n) => letters[root(n)] >= 4).at;
}
type Shapes = ReturnType<typeof shapes>;

/** Takes titles and the frame of the page out of a mask. */
function onlyMap(ink: Plane, S: number) {
  const { w, h } = ink,
    small = Math.min(w, h);
  let s = shapes(ink);
  const word = writing(s, S);
  const text = where(ink, (i) => !!ink.at[i] && !word[s.at[i]]);
  s = shapes(text);
  const rim = (k: number) => (i: number) => {
    const x = i % w,
      y = (i / w) | 0;
    return x < k || y < k || x >= w - k || y >= h - k;
  };
  const border = rim(Math.floor(0.07 * small)),
    wide = rim(Math.floor(0.12 * small));
  const near = tally(s.at, s.count, border),
    within = tally(s.at, s.count, (i) => !wide(i));
  return where(text, (i) => {
    const n = s.at[i];
    if (!n) return false;
    // A frame that touches real walls loses only its part along the border.
    if (near[n] > 0.6 * s.area[n] && within[n] < 15 * S) return false;
    const whole = s.wide[n] > 0.8 * w && s.high[n] > 0.8 * h;
    return !((whole || near[n] > 0.3 * s.area[n]) && border(i));
  });
}

/** Where the lines of the squares can be seen, at half size. */
function squaresSeen(gray: Plane, value: Plane, S: number, u: number) {
  const { w, h } = gray,
    W = w >> 1,
    H = h >> 1;
  const reach = Math.max(2, Math.round(4 * u)),
    long = Math.round(45 * u);
  const window = Math.floor(0.65 * S) | 1;
  const evidence = (src: Plane) => {
    const sums = Array.from({ length: 4 }, () => new Float32Array(W * H));
    for (let i = 0; i < src.at.length; i++) if (src.at[i] > 40) src.at[i] = 40;
    for (const across of [false, true]) {
      const line = across ? opening(src, long, 1) : opening(src, 1, long);
      const n = across ? h : w;
      // 1 on the lines of the squares, 2 beside them.
      const kind = Uint8Array.from({ length: n }, (_, i) => {
        const d = Math.abs(((i + S / 2) % S) - S / 2);
        return d <= 3.5 * u ? 1 : d > 9 * u && d <= 16 * u ? 2 : 0;
      });
      for (let y = 0; y < H * 2; y++)
        for (let x = 0; x < W * 2; x++) {
          const k = kind[across ? y : x];
          const i = y * w + x;
          if (!k || value.at[i] <= 25) continue;
          const p = (y >> 1) * W + (x >> 1);
          sums[k + 1][p]++;
          if (line.at[i] >= 3) sums[k - 1][p]++;
        }
    }
    const [on, off, onAll, offAll] = sums.map((sum) =>
      blurred(sum, W, H, window),
    );
    return on.map(
      (v, i) =>
        v / Math.max(onAll[i], 4e-4) - off[i] / Math.max(offAll[i], 4e-4),
    );
  };
  const seen = evidence(darker(gray, reach, false)),
    light = evidence(lighter(gray, reach));
  return percentile(seen, 85) >= percentile(light, 85) ? seen : light;
}

/** White rectangles inside a dark outline. */
function whiteDoors(high: Plane, low: Plane, S: number, u: number) {
  const { w, h } = high;
  const white = opening(
    where(high, (i) => low.at[i] > 205 && high.at[i] - low.at[i] < 40),
    Math.max(2, Math.round(5 * u)),
  );
  const s = shapes(white, false),
    doors: Door[] = [];
  const pad = Math.round(16 * u);
  for (let n = 1; n < s.count; n++) {
    const area = s.area[n];
    if (area <= 0.012 * S * S || area >= 0.7 * S * S) continue;
    if (Math.max(s.wide[n], s.high[n]) >= 1.9 * S) continue;
    const x0 = Math.max(0, s.left[n] - pad),
      y0 = Math.max(0, s.top[n] - pad);
    const box = {
      w: Math.min(w, s.left[n] + s.wide[n] + pad) - x0,
      h: Math.min(h, s.top[n] + s.high[n] + pad) - y0,
    };
    const from = (i: number) => (y0 + ((i / box.w) | 0)) * w + x0 + (i % box.w);
    const shape = where(box, (i) => s.at[from(i)] === n);
    const points: Spot[] = [];
    shape.at.forEach(
      (v, i) => v && points.push({ x: i % box.w, y: (i / box.w) | 0 }),
    );
    const r = around(points);
    if (
      r.long <= 0.22 * S ||
      r.long >= 1.8 * S ||
      r.short <= 0.08 * S ||
      r.short >= 0.42 * S ||
      r.long / r.short <= 1.25 ||
      area / ((r.long + 1) * (r.short + 1)) <= 0.82
    )
      continue;
    const out = grown(shape, 8 * u),
      close = grown(shape, 2 * u);
    let ring = 0,
      dark = 0;
    out.at.forEach((v, i) => {
      if (!v || close.at[i]) return;
      ring++;
      if (high.at[from(i)] < 75) dark++;
    });
    if (dark < ring / 2) continue;
    doors.push({
      ...r,
      x: r.x + x0,
      y: r.y + y0,
      long: r.long / 2,
      short: r.short / 2,
    });
  }
  return doors;
}

/** How light the darkest long strokes of this map still are. */
function darkness(value: Plane, S: number, u: number) {
  const { w, h } = value;
  const fine = resized(value, w >> 1, h >> 1);
  const hat = darker(fine, Math.max(2, Math.round(11 * u)));
  const marks = double(
    opening(
      where(fine, (i) => hat.at[i] > 45),
      3,
    ),
    w,
    h,
  );
  const ink = onlyMap(marks, S),
    s = shapes(ink),
    size = longest(s),
    d = depth(ink);
  const pick = (test: (i: number) => boolean) => {
    const out: number[] = [];
    // The darkest pixel nearby: the middle of a stroke, not its border.
    const x = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => dy * w + dx));
    for (let i = w + 1; i < ink.at.length - w - 1; i++)
      if (d[i] >= 3 * u * unit && test(i))
        out.push(Math.min(...x.map((o) => value.at[i + o])));
    return out;
  };
  const strong = pick((i) => size[s.at[i]] > 3 * S);
  const all = strong.length < 500 * u * u ? pick(() => true) : strong;
  return all.length ? percentile(all, 30) : 20;
}

/** Floor is 1 and rock is 2, told apart by the squares drawn on the floor. */
function ground(
  ink: Plane,
  seen: Float32Array,
  W: number,
  S: number,
  q: number,
  low: number,
  high: number,
) {
  const w = Math.floor(ink.w / q),
    h = Math.floor(ink.h / q),
    s = S / q;
  const small = plane(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = 0; dy < q; dy++)
        for (let dx = 0; dx < q; dx++)
          n += ink.at[(y * q + dy) * ink.w + x * q + dx];
      if (n > (60 / 255) * q * q) small.at[y * w + x] = 1;
    }
  const d = depth(not(small)),
    k = q / 2;
  const E = (i: number) => seen[((i / w) | 0) * k * W + (i % w) * k];
  const marks = plane(w, h);
  for (const [name, test] of [
    [1, (e: number) => e > high],
    [2, (e: number) => e < low],
  ] as const) {
    const mask = where(marks, (i) => d[i] > 0.12 * s * unit && test(E(i)));
    const parts = shapes(mask, false);
    parts.at.forEach((n, i) => {
      if (n && parts.area[n] >= 0.25 * s * s) marks.at[i] = name;
    });
  }
  return { sides: flood(marks, d, Math.floor(0.5 * s * unit)), small };
}
/** Share of the borders between floor and rock where there is a wall drawn. */
function explained({ sides, small }: ReturnType<typeof ground>, s: number) {
  const { w, h, at } = sides,
    margin = Math.floor(0.05 * Math.min(w, h)),
    near = grown(small, 1);
  let all = 0,
    drawn = 0;
  for (let y = margin; y < h - margin; y++)
    for (let x = margin; x < w - margin; x++) {
      const i = y * w + x;
      if (!x || !y || !at[i] || (at[i] === at[i - 1] && at[i] === at[i - w]))
        continue;
      all++;
      drawn += near.at[i];
    }
  return all < 8 * s ? 0 : drawn / all;
}

/** Joins the ends of a stroke worn out by a light, where it is still visible. */
function bridged(ink: Plane, value: Plane, S: number, u: number) {
  const { w, h } = ink;
  const line = skeleton(ink),
    s = shapes(ink),
    size = longest(s),
    d = depth(ink);
  const middles: number[] = [],
    ends: Spot[] = [];
  line.at.forEach((v, i) => {
    if (!v) return;
    if (size[s.at[i]] > 2 * S) middles.push(d[i]);
    if (size[s.at[i]] <= 0.6 * S) return;
    let n = 0;
    const x = i % w,
      y = (i / w) | 0;
    for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++)
      for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++)
        n += line.at[b * w + a];
    if (n === 2) ends.push({ x, y });
  });
  const least = 0.6 * (middles.length ? percentile(middles, 60) : 3 * unit),
    r = Math.round(20 * u);
  const known = ends.flatMap((p) => {
    const mine = s.at[p.y * w + p.x],
      thick: number[] = [];
    let mx = 0,
      my = 0,
      n = 0;
    for (let y = Math.max(0, p.y - r); y <= Math.min(h - 1, p.y + r); y++)
      for (let x = Math.max(0, p.x - r); x <= Math.min(w - 1, p.x + r); x++) {
        const i = y * w + x;
        if (!line.at[i]) continue;
        thick.push(d[i]);
        if (s.at[i] !== mine) continue;
        mx += x;
        my += y;
        n++;
      }
    const dx = p.x - mx / n,
      dy = p.y - my / n,
      long = Math.hypot(dx, dy) || 1;
    return percentile(thick, 50) >= least
      ? [{ ...p, dx: dx / long, dy: dy / long }]
      : [];
  });
  if (known.length < 2) return ink;
  const reach = Math.max(2, Math.round(12 * u));
  const out = { w, h, at: ink.at.slice() },
    brush = 3 * u;
  known.forEach((p, i) => {
    for (const q of known.slice(i + 1)) {
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      if (long < 3 || long > 1.3 * S) continue;
      const ux = (q.x - p.x) / long,
        uy = (q.y - p.y) / long;
      if (ux * p.dx + uy * p.dy <= 0.85 || -ux * q.dx - uy * q.dy <= 0.85)
        continue;
      const n = Math.floor(long) + 1,
        margin = 2 * reach + Math.ceil(3 * u) + 1;
      const x0 = Math.max(0, Math.min(p.x, q.x) - margin),
        y0 = Math.max(0, Math.min(p.y, q.y) - margin);
      const part = plane(
        Math.min(w, Math.max(p.x, q.x) + margin + 1) - x0,
        Math.min(h, Math.max(p.y, q.y) + margin + 1) - y0,
      );
      for (let y = 0; y < part.h; y++) {
        const from = (y0 + y) * w + x0;
        part.at.set(value.at.subarray(from, from + part.w), y * part.w);
      }
      const faint = darker(part, reach);
      let hits = 0;
      for (let k = 0; k < n; k++) {
        const x = p.x + ux * k,
          y = p.y + uy * k;
        for (const side of [-3 * u, 0, 3 * u]) {
          const a = Math.max(0, Math.min(w - 1, Math.round(x - uy * side))),
            b = Math.max(0, Math.min(h - 1, Math.round(y + ux * side)));
          if (faint.at[(b - y0) * part.w + a - x0] <= 60) continue;
          hits++;
          break;
        }
      }
      if (hits <= 0.8 * n) continue;
      const middle = {
        x: (p.x + q.x) / 2,
        y: (p.y + q.y) / 2,
        dx: ux,
        dy: uy,
        long: 0,
        short: 0,
      };
      for (const at of inside(middle, long / 2 + brush, brush, ink))
        out.at[at] = 1;
    }
  });
  return out;
}

/** What has the colour of the walls pressed, and how thick they are. */
function coloured(planes: Plane[], points: Spot[], u: number) {
  const { w, h } = planes[0];
  const linear = Float32Array.from({ length: 256 }, (_, i) =>
    i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
  );
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const smooth = planes.map((p) => median3(p));
  const [red, green, blue] = smooth.map((p) => p.at);
  const colour = [0, 0, 0];
  // Runs on every pixel: it always fills the same three numbers.
  const measure = (i: number) => {
    const r = linear[red[i]],
      g = linear[green[i]],
      b = linear[blue[i]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505),
      y = f(0.2126 * r + 0.7152 * g + 0.0722 * b),
      z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    // Lightness counts less: a wall has its lights and shadows.
    colour[0] = 1.53 * (116 * y - 16);
    colour[1] = 650 * (x - y);
    colour[2] = 260 * (y - z);
  };
  const lab = (i: number) => {
    measure(i);
    return [...colour];
  };
  const mask = plane(w, h);
  let thick = 0;
  for (const point of points) {
    const px = Math.max(0, Math.min(w - 1, Math.round(point.x))),
      py = Math.max(0, Math.min(h - 1, Math.round(point.y)));
    const box = (r: number) => {
      const out: number[] = [];
      for (let y = Math.max(0, py - r); y <= Math.min(h - 1, py + r); y++)
        for (let x = Math.max(0, px - r); x <= Math.min(w - 1, px + r); x++)
          out.push(y * w + x);
      return out;
    };
    const near = box(Math.round(4 * u)).map(lab);
    const mine = [0, 1, 2].map((c) =>
      percentile(
        near.map((v) => v[c]),
        50,
      ),
    );
    const far = (i: number) => {
      measure(i);
      return Math.sqrt(
        (colour[0] - mine[0]) ** 2 +
          (colour[1] - mine[1]) ** 2 +
          (colour[2] - mine[2]) ** 2,
      );
    };
    const alike = box(Math.round(60 * u))
      .map(far)
      .filter((v) => v < 14);
    const most = Math.max(13, Math.min(26, 3 * percentile(alike, 50)));
    const found = closing(
      where(mask, (i) => far(i) < most),
      Math.round(7 * u) | 1,
    );
    const d = depth(found);
    for (const i of box(Math.round(15 * u)))
      thick = Math.max(thick, d[i] / unit);
    found.at.forEach((v, i) => v && (mask.at[i] = 1));
  }
  return { mask, thick };
}
const median3 = (p: Plane) => median(p, 3);

/** Whether straight walls tell this map better than its ink. */
function painted(straight: [Spot, Spot][], ink: [Spot, Spot][], S: number) {
  if (!straight.length) return false;
  const ends = straight.flat(),
    xs = ends.map((p) => p.x),
    ys = ends.map((p) => p.y);
  const [left, right, top, bottom] = [
    Math.min(...xs) - S,
    Math.max(...xs) + S,
    Math.min(...ys) - S,
    Math.max(...ys) + S,
  ];
  const along = (lines: [Spot, Spot][]) =>
    lines.flatMap(([a, b]) => {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (S / 4));
      return Array.from({ length: n }, (_, i) => ({
        x: a.x + ((b.x - a.x) * (i + 0.5)) / n,
        y: a.y + ((b.y - a.y) * (i + 0.5)) / n,
      }));
    });
  const drawn = along(ink),
    walls = along(straight);
  const within = drawn.filter(
    (p) => p.x > left && p.x < right && p.y > top && p.y < bottom,
  ).length;
  if (within < 0.9 * drawn.length) return false;
  if (drawn.length < 0.2 * walls.length) return true;
  const shared = walls.filter((p) =>
    drawn.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.4 * S),
  ).length;
  return shared > 0.25 * walls.length;
}

/**
 * Proposes walls and doors for a map whose first square starts at the corner.
 * `step` is the side of a square. `clicks` are points on walls whose colour is
 * not the usual black ink. The answer is in pixels of the picture.
 */
export function findWalls(
  picture: Picture,
  step: number,
  { clicks = [], limit = 1000 }: { clicks?: Spot[]; limit?: number } = {},
): Found {
  const scale = Math.min(
    square / step,
    Math.sqrt(largest / (picture.width * picture.height)),
  );
  const w = Math.round(picture.width * scale),
    h = Math.round(picture.height * scale);
  const S = step * scale,
    u = S / square;
  const area = picture.width * picture.height;
  const planes = [0, 1, 2].map((c) => {
    const src = plane(picture.width, picture.height);
    for (let i = 0; i < area; i++) src.at[i] = picture.data[i * 4 + c];
    return scale === 1 ? src : resized(src, w, h);
  });
  const [r, g, b] = planes.map((p) => p.at);
  const value = plane(w, h),
    low = plane(w, h),
    gray = plane(w, h);
  for (let i = 0; i < r.length; i++) {
    value.at[i] = Math.max(r[i], g[i], b[i]);
    low.at[i] = Math.min(r[i], g[i], b[i]);
    gray.at[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i] + 0.5;
  }
  const px = (n: number) => Math.max(1, Math.round(n * u));
  const W = w >> 1,
    H = h >> 1;
  const seen = squaresSeen(gray, value, S, u);
  const top = percentile(seen, 97);
  const floor = Math.max(0.12, 0.45 * top),
    rock = Math.max(0.05, 0.16 * top);
  const doors = whiteDoors(value, low, S, u);

  // 1. The ink of the walls: black enough for this map, or like the one pressed.
  let raw: Plane,
    pressed = 0;
  if (clicks.length) {
    const found = coloured(
      planes,
      clicks.map(({ x, y }) => ({ x: x * scale, y: y * scale })),
      u,
    );
    raw = found.mask;
    pressed = found.thick;
  } else {
    const most = Math.max(
      31,
      Math.min(115, Math.trunc(darkness(value, S, u)) + 20),
    );
    if (most > 40) {
      const tiny = resized(value, Math.ceil(w / 8), Math.ceil(h / 8));
      const light = resized(median(tiny, Math.floor((1.6 * S) / 8) | 1), w, h);
      raw = where(
        value,
        (i) => value.at[i] <= Math.min(most, 0.6 * Math.max(light.at[i], 60)),
      );
    } else raw = where(value, (i) => value.at[i] <= most);
  }
  const whole = closing(raw, 2 * px(2) + 1);
  let ink = opening(whole, 2 * px(1) + 1);
  {
    const thin = opening(whole, 2),
      s = shapes(thin),
      size = longest(s),
      d = depth(thin);
    const middles: number[] = [];
    skeleton(thin).at.forEach((v, i) => {
      if (v && size[s.at[i]] > 3.2 * S && d[i] >= 1.4 * unit)
        middles.push(d[i] / unit);
    });
    if (middles.length && percentile(middles, 50) < 2.6 * u) ink = thin;
  }
  const strong = ground(
    opening(ink, 2 * px(2) + 1),
    seen,
    W,
    S,
    4,
    rock,
    floor,
  );
  let trust = explained(strong, S / 4) > 0.6;
  ink = onlyMap(ink, S);
  if (!clicks.length) ink = bridged(ink, value, S, u);
  const fat = Math.max(0.19 * S, 1.7 * pressed);
  if (pressed > 8 * u) {
    ink = rounded(ink, 0.4 * pressed);
    trust = false;
  }

  // 2. Strokes, without the filled parts, and the sides they divide.
  const filled = rounded(ink, fat),
    beside = grown(filled, 0.12 * S);
  const line = where(ink, (i) => ink.at[i] > beside.at[i]);
  const parted = ground(ink, seen, W, S, 2, rock, floor).sides;
  const onFloor = double(
    where(parted, (i) => parted.at[i] === 1),
    w,
    h,
  );
  const toFloor = depth(not(onFloor)),
    toRock = depth(onFloor);
  const d = depth(ink),
    s = shapes(line),
    size = longest(s);
  const middle = skeleton(line);
  const close = Math.floor(0.2 * S) * unit;
  const between = where(line, (i) => toFloor[i] < close && toRock[i] < close);
  const long = where(
    { w: s.count, h: 1 },
    (n) => n > 0 && size[n] > (clicks.length ? 1.5 : 3.2) * S,
  ).at;
  // The closed outline of a room counts even when it is small.
  if (!trust) {
    const rooms = shapes(not(line), false);
    const first = new Int32Array(rooms.count).fill(-1);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const n = rooms.at[i];
        if (n && first[n] < 0 && x === rooms.left[n]) first[n] = i;
      }
    for (let n = 1; n < rooms.count; n++) {
      const x = rooms.left[n],
        y = rooms.top[n];
      if (!x || !y || x + rooms.wide[n] >= w || y + rooms.high[n] >= h)
        continue;
      if (
        rooms.area[n] > 2.5 * S * S &&
        Math.min(rooms.wide[n], rooms.high[n]) > 1.4 * S
      )
        long[s.at[first[n] - 1]] = 1;
    }
    long[0] = 0;
  }
  const border: number[] = [],
    usual: number[] = [];
  const alongBorder = new Int32Array(s.count);
  middle.at.forEach((v, i) => {
    if (!v) return;
    if (between.at[i]) {
      border.push(d[i] / unit);
      alongBorder[s.at[i]]++;
    }
    if (long[s.at[i]] && d[i] >= 1.9 * unit) usual.push(d[i] / unit);
  });
  const thick = pressed
    ? pressed
    : trust && border.length > S
      ? Math.max(2.6 * u, percentile(border, 50))
      : usual.length
        ? percentile(usual, 60)
        : 5 * u;
  // A stroke between two crossings is thick or thin as a whole.
  const solid = plane(W, H);
  for (const path of strokes(skeleton(half(line))).lines) {
    const widths = path.map((p) => d[p.y * 2 * w + p.x * 2] / unit + 0.35);
    const usual = percentile(widths, 50);
    const mean = widths.reduce((a, b) => a + b, 0) / widths.length;
    const spread = Math.sqrt(
      widths.reduce((a, b) => a + (b - mean) ** 2, 0) / widths.length,
    );
    if (
      usual >= 0.66 * thick ||
      (path.length > 0.75 * S && usual >= 0.55 * thick && spread < 0.25 * thick)
    )
      for (const p of path) solid.at[p.y * W + p.x] = 1;
  }
  const broad = double(grown(solid, thick / 2 + 1), w, h);
  let wall = where(line, (i) => {
    const n = s.at[i];
    if (!n) return false;
    if (long[n] && broad.at[i]) return true;
    return trust && !!between.at[i] && (!!long[n] || alongBorder[n] > 0.5 * S);
  });
  // Rock filled with black: its edge towards the floor is a wall.
  {
    const blocks = shapes(filled);
    const big = (n: number) => n > 0 && blocks.area[n] > 1.2 * S * S;
    let area = 0;
    blocks.area.forEach((a, n) => big(n) && (area += a));
    if (area > 0.05 * w * h) {
      const block = where(filled, (i) => big(blocks.at[i])),
        core = worn(block, 4 * u);
      block.at.forEach((v, i) => {
        if (v && !core.at[i] && toFloor[i] < 0.35 * S * unit) wall.at[i] = 1;
      });
    }
  }

  // 3. A door between two walls is first a piece of wall, then an opening.
  const kept = doors.filter((door) => {
    const ends = [1, -1].filter((side) => {
      const x = Math.trunc(door.x + side * door.dx * (door.long + 0.2 * S)),
        y = Math.trunc(door.y + side * door.dy * (door.long + 0.2 * S)),
        r = px(22);
      for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + r); b++)
        for (let a = Math.max(0, x - r); a <= Math.min(w - 1, x + r); a++)
          if (wall.at[b * w + a]) return true;
      return false;
    });
    const along = door.long + 11 * u,
      across = door.short + 8 * u;
    for (const i of inside(door, along + 0.12 * S, across + 0.12 * S, wall))
      wall.at[i] = 0;
    if (ends.length < 2) return false;
    for (const i of inside(door, along, across, wall)) wall.at[i] = 1;
    return true;
  });
  wall = sealed(wall, 0.17 * S);
  {
    const gaps = not(wall),
      holes = shapes(gaps, false),
      deep = depth(gaps);
    const deepest = new Uint16Array(holes.count);
    holes.at.forEach((n, i) => {
      if (n && deep[i] > deepest[n]) deepest[n] = deep[i];
    });
    holes.at.forEach((n, i) => {
      if (n && deepest[n] < 0.17 * S * unit) wall.at[i] = 1;
    });
  }

  // 4. From strokes to lines.
  let lines = skeleton(half(wall));
  for (let turn = 0; turn < 3; turn++) {
    const { lines: paths, ends } = strokes(lines);
    for (const path of paths) {
      if (path.length >= 0.2 * S) continue;
      const free = ends(path[0]) === 1,
        other = ends(path[path.length - 1]) === 1;
      if (free === other) continue;
      for (const p of free ? path.slice(0, -1) : path.slice(1))
        lines.at[p.y * W + p.x] = 0;
    }
    lines = skeleton(lines);
  }
  // Squares are drawn beside a wall, not beside a compass or a side view.
  if (top > 0.25) {
    const drawn = grown(
      where({ w: W, h: H }, (i) => seen[i] > 1.6 * rock),
      0.175 * S,
    );
    const s = shapes(lines),
      good = tally(s.at, s.count, (i) => !!drawn.at[i]);
    lines = where(
      lines,
      (i) => !!lines.at[i] && good[s.at[i]] > 0.25 * s.area[s.at[i]],
    );
  }
  for (const door of kept) {
    const small = { ...door, x: door.x / 2, y: door.y / 2 };
    for (const i of inside(
      small,
      door.long / 2 + 2.5 * u,
      door.short / 2 + 6 * u,
      lines,
    ))
      lines.at[i] = 0;
  }
  const parts = shapes(lines);
  lines = where(
    lines,
    (i) => parts.area[parts.at[i]] > 0.4 * S && !!lines.at[i],
  );
  const paths = strokes(lines).lines.map((path) =>
    path.map(({ x, y }) => ({ x: 2 * x + 0.5, y: 2 * y + 0.5 })),
  );
  let walls: [Spot, Spot][] = [];
  for (let slack = 4; slack <= 12; slack += 0.5) {
    walls = paths.flatMap((path) => {
      const line = simpler(path, slack * u);
      return line.slice(1).map((p, i): [Spot, Spot] => [line[i], p]);
    });
    if (walls.length + kept.length <= limit) break;
  }
  // A painted building has furniture as dark as its walls: there the ink is
  // all inside the straight walls, and follows only some of them. White doors
  // belong to the maps of the manuals, whose walls are ink.
  let doorways = kept.map(({ x, y, dx, dy, long }): [Spot, Spot] => [
    { x: x - dx * long, y: y - dy * long },
    { x: x + dx * long, y: y + dy * long },
  ]);
  if (!doors.length) {
    const straight = straightWalls(planes, S);
    if (painted(straight.walls, walls, S)) {
      walls = straight.walls;
      doorways = straight.doors;
    }
  }
  const out = ({ x, y }: Spot) => ({
    x: Math.max(0, Math.min(picture.width, Math.round((x / scale) * 10) / 10)),
    y: Math.max(0, Math.min(picture.height, Math.round((y / scale) * 10) / 10)),
  });
  return {
    walls: walls
      .map(([a, b]): [Spot, Spot] => [out(a), out(b)])
      .filter(([a, b]) => a.x !== b.x || a.y !== b.y),
    doors: doorways.map(([a, b]): [Spot, Spot] => [out(a), out(b)]),
  };
}
