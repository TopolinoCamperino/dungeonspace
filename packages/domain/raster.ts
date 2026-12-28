/** Work on small planes of pixels, one byte each. Nothing here knows of maps. */
export type Plane = { w: number; h: number; at: Uint8Array };
export type Spot = { x: number; y: number };

export const plane = (w: number, h: number): Plane => ({
  w,
  h,
  at: new Uint8Array(w * h),
});
export const where = (
  { w, h }: { w: number; h: number },
  test: (i: number) => boolean,
) => {
  const out = plane(w, h);
  for (let i = 0; i < out.at.length; i++) if (test(i)) out.at[i] = 1;
  return out;
};

/** Smallest or largest value in a run of `size` pixels, along one side. */
function run(
  src: Plane,
  size: number,
  across: boolean,
  most: boolean,
  late = false,
): Plane {
  if (size < 2) return src;
  const { w, h } = src;
  // Even runs lean to one side when closing and to the other when opening.
  const before = late ? size - 1 - (size >> 1) : size >> 1;
  const wide = across ? w + before : w,
    high = across ? h : h + before;
  const at = new Uint8Array(wide * high).fill(most ? 0 : 255);
  for (let y = 0; y < h; y++)
    at.set(
      src.at.subarray(y * w, (y + 1) * w),
      across ? y * wide + before : (y + before) * wide,
    );
  // Runs of one pixel become runs of two, four and so on, up to the size.
  for (let long = 1; long < size;) {
    const by = Math.min(long, size - long);
    long += by;
    const step = across ? by : by * wide,
      line = across ? wide : at.length;
    for (let start = 0; start < at.length; start += line) {
      const end = start + line - step;
      if (most) {
        for (let i = start; i < end; i++) {
          const v = at[i + step];
          if (v > at[i]) at[i] = v;
        }
      } else
        for (let i = start; i < end; i++) {
          const v = at[i + step];
          if (v < at[i]) at[i] = v;
        }
    }
  }
  if (!across) return { w, h, at: at.subarray(0, w * h) };
  const out = plane(w, h);
  for (let y = 0; y < h; y++)
    out.at.set(at.subarray(y * wide, y * wide + w), y * w);
  return out;
}
const shrink = (src: Plane, x: number, y: number) =>
  run(run(src, x, true, false), y, false, false);
const swell = (src: Plane, x: number, y: number) =>
  run(run(src, x, true, true, true), y, false, true, true);
/** Drops what is thinner than a rectangle. */
export const opening = (src: Plane, x: number, y = x) =>
  swell(shrink(src, x, y), x, y);
/** Fills what is thinner than a rectangle. */
export const closing = (src: Plane, x: number, y = x) =>
  shrink(swell(src, x, y), x, y);

/** Smallest or largest value in a disc. */
function disc(src: Plane, r: number, most: boolean) {
  const { w, h } = src;
  const out = plane(w, h).at.fill(most ? 0 : 255);
  for (let dy = 0; dy <= r; dy++) {
    const half = Math.round(r * Math.sqrt(1 - (dy / r) ** 2));
    const wide = run(src, 2 * half + 1, true, most).at;
    for (const shift of dy ? [-dy, dy] : [0]) {
      const from = Math.max(0, shift) * w,
        to = (h + Math.min(0, shift)) * w;
      for (let i = from, j = from - shift * w; i < to; i++, j++) {
        const v = wide[j];
        if (most ? v > out[i] : v < out[i]) out[i] = v;
      }
    }
  }
  return { w, h, at: out };
}
/** How much darker than its surroundings each pixel is, up to a width. */
export function darker(src: Plane, r: number, round = true) {
  const full = round
    ? disc(disc(src, r, true), r, false)
    : closing(src, 2 * r + 1);
  return minus(full, src);
}
export function lighter(src: Plane, r: number) {
  return minus(src, opening(src, 2 * r + 1));
}
function minus(a: Plane, b: Plane) {
  const out = plane(a.w, a.h);
  for (let i = 0; i < out.at.length; i++) out.at[i] = a.at[i] - b.at[i];
  return out;
}

/** Units of a distance in one pixel. */
export const unit = 64;
/** Distance of each pixel from the nearest one that is not in the mask. */
export function depth({ w, h, at }: Plane) {
  const wide = w + 4;
  const d = new Uint16Array(wide * (h + 4)).fill(65535);
  const [a, b, c] = [64, 90, 141];
  const near = [
    [-1, a],
    [-wide, a],
    [-wide - 1, b],
    [-wide + 1, b],
    [-wide - 2, c],
    [-wide + 2, c],
    [-2 * wide - 1, c],
    [-2 * wide + 1, c],
  ];
  const [o0, o1, o2, o3, o4, o5, o6, o7] = near.map(([o]) => o);
  for (let y = 0; y < h; y++)
    for (let x = 0, i = y * w, p = (y + 2) * wide + 2; x < w; x++, i++, p++) {
      if (!at[i]) {
        d[p] = 0;
        continue;
      }
      let v = 65535 - c;
      let t = d[p + o0] < d[p + o1] ? d[p + o0] : d[p + o1];
      if (t + a < v) v = t + a;
      t = d[p + o2] < d[p + o3] ? d[p + o2] : d[p + o3];
      if (t + b < v) v = t + b;
      t = d[p + o4] < d[p + o5] ? d[p + o4] : d[p + o5];
      if (d[p + o6] < t) t = d[p + o6];
      if (d[p + o7] < t) t = d[p + o7];
      if (t + c < v) v = t + c;
      d[p] = v;
    }
  const out = new Uint16Array(w * h);
  for (let y = h - 1; y >= 0; y--)
    for (
      let x = w - 1, i = y * w + x, p = (y + 2) * wide + 2 + x;
      x >= 0;
      x--, i--, p--
    ) {
      let v = d[p];
      if (v) {
        let t = d[p - o0] < d[p - o1] ? d[p - o0] : d[p - o1];
        if (t + a < v) v = t + a;
        t = d[p - o2] < d[p - o3] ? d[p - o2] : d[p - o3];
        if (t + b < v) v = t + b;
        t = d[p - o4] < d[p - o5] ? d[p - o4] : d[p - o5];
        if (d[p - o6] < t) t = d[p - o6];
        if (d[p - o7] < t) t = d[p - o7];
        if (t + c < v) v = t + c;
        d[p] = v;
      }
      out[i] = v;
    }
  return out;
}
export const not = (src: Plane) => where(src, (i) => !src.at[i]);
/** The mask with a margin of `r` pixels around it. */
export function grown(src: Plane, r: number) {
  const d = depth(not(src)),
    most = (r + 0.3) * unit;
  return where(src, (i) => d[i] <= most);
}
/** The mask without its margin of `r` pixels. */
export function worn(src: Plane, r: number) {
  const d = depth(src),
    least = (r + 0.3) * unit;
  return where(src, (i) => d[i] > least);
}
export const rounded = (src: Plane, r: number) => grown(worn(src, r), r);
export const sealed = (src: Plane, r: number) => worn(grown(src, r), r);

export type Shapes = {
  /** The number of the shape on each pixel, from 1, or 0. */
  at: Int32Array;
  count: number;
  left: Int32Array;
  top: Int32Array;
  wide: Int32Array;
  high: Int32Array;
  area: Int32Array;
};
/** Numbers the shapes of a mask. */
export function shapes({ w, h, at }: Plane, corners = true): Shapes {
  const out = new Int32Array(w * h);
  const parent = [0];
  const root = (n: number) => {
    while (parent[n] !== n) n = parent[n] = parent[parent[n]];
    return n;
  };
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (!at[i]) continue;
      let mine = 0;
      const meet = (n: number) => {
        if (!n) return;
        n = root(n);
        if (!mine) mine = n;
        else if (n !== mine) {
          const low = Math.min(n, mine);
          parent[Math.max(n, mine)] = low;
          mine = low;
        }
      };
      if (x) meet(out[i - 1]);
      if (y) {
        meet(out[i - w]);
        if (corners) {
          if (x) meet(out[i - w - 1]);
          if (x < w - 1) meet(out[i - w + 1]);
        }
      }
      if (!mine) parent.push((mine = parent.length));
      out[i] = mine;
    }
  const names = new Int32Array(parent.length);
  let count = 1;
  for (let n = 1; n < parent.length; n++)
    names[n] = parent[n] === n ? count++ : names[root(n)];
  const ints = () => new Int32Array(count);
  const right = ints(),
    bottom = ints();
  const all = {
    at: out,
    count,
    left: ints().fill(w),
    top: ints().fill(h),
    wide: ints(),
    high: ints(),
    area: ints(),
  };
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const n = (out[i] = names[out[i]]);
      if (!n) continue;
      all.area[n]++;
      if (x < all.left[n]) all.left[n] = x;
      if (x >= right[n]) right[n] = x + 1;
      if (y < all.top[n]) all.top[n] = y;
      bottom[n] = y + 1;
    }
  for (let n = 1; n < count; n++) {
    all.wide[n] = right[n] - all.left[n];
    all.high[n] = bottom[n] - all.top[n];
  }
  all.left[0] = all.top[0] = 0;
  return all;
}
export const longest = (s: Shapes) =>
  s.wide.map((n, i) => Math.max(n, s.high[i]));

/** Thins every stroke down to a line one pixel wide (Zhang and Suen). */
export function skeleton(src: Plane) {
  const wide = src.w + 2;
  const at = new Uint8Array(wide * (src.h + 2));
  let left: number[] = [];
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      if (src.at[y * src.w + x]) {
        const p = (y + 1) * wide + x + 1;
        at[p] = 1;
        left.push(p);
      }
  const around = [-wide, -wide + 1, 1, wide + 1, wide, wide - 1, -1, -wide - 1];
  // For each arrangement of the eight neighbours: may go in the first or second turn.
  const rule = new Uint8Array(256);
  for (let k = 0; k < 256; k++) {
    const bit = (n: number) => (k >> (n % 8)) & 1;
    let filled = 0,
      turns = 0;
    for (let n = 0; n < 8; n++) {
      filled += bit(n);
      turns += bit(n + 1) && !bit(n) ? 1 : 0;
    }
    if (filled < 2 || filled > 6 || turns !== 1) continue;
    const [up, right, down, west] = [bit(0), bit(2), bit(4), bit(6)];
    if (!(up && right && down) && !(right && down && west)) rule[k] |= 1;
    if (!(up && right && west) && !(up && down && west)) rule[k] |= 2;
  }
  for (let removed = true; removed;) {
    removed = false;
    for (const turn of [1, 2]) {
      const gone: number[] = [];
      for (const p of left) {
        let k = 0;
        for (let n = 0; n < 8; n++) k |= at[p + around[n]] << n;
        if (rule[k] & turn) gone.push(p);
      }
      for (const p of gone) at[p] = 0;
      removed ||= gone.length > 0;
    }
    if (removed) left = left.filter((p) => at[p]);
  }
  const out = plane(src.w, src.h);
  for (const p of left)
    out.at[(Math.floor(p / wide) - 1) * src.w + (p % wide) - 1] = 1;
  return out;
}

/** The lines of a skeleton, each between two ends or crossings. */
export function strokes({ w, h, at }: Plane) {
  const steps = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && at[y * w + x] > 0;
  // A corner is passed only when there is no way around it.
  const ways = (i: number) => {
    const x = i % w,
      y = (i / w) | 0;
    const out: number[] = [];
    steps.forEach(([dx, dy], n) => {
      if (on(x + dx, y + dy) && (n < 4 || (!on(x + dx, y) && !on(x, y + dy))))
        out.push(n);
    });
    return out;
  };
  const points: number[] = [];
  at.forEach((v, i) => v && points.push(i));
  const next = new Map(points.map((i) => [i, ways(i)]));
  const opposite = [1, 0, 3, 2, 7, 6, 5, 4];
  const done = new Set<number>();
  const out: Spot[][] = [];
  function walk(a: number, first: number) {
    const line = [a];
    for (let here = a, n = first; ;) {
      const [dx, dy] = steps[n];
      const to = here + dy * w + dx;
      done.add(here * 8 + n).add(to * 8 + opposite[n]);
      line.push(to);
      const on = next.get(to)!;
      if (to === a || on.length !== 2) break;
      n = on[0] === opposite[n] ? on[1] : on[0];
      here = to;
    }
    out.push(line.map((i) => ({ x: i % w, y: (i / w) | 0 })));
  }
  for (const loops of [false, true])
    for (const i of points) {
      const on = next.get(i)!;
      if ((on.length === 2) !== loops) continue;
      for (const n of on) if (!done.has(i * 8 + n)) walk(i, n);
    }
  return {
    lines: out,
    ends: (p: Spot) => next.get(p.y * w + p.x)?.length ?? 0,
  };
}

/** The same line with fewer points, none further away than `slack`. */
export function simpler(line: Spot[], slack: number) {
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const parts = [[0, line.length - 1]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [from, to] = part;
    const a = line[from],
      dx = line[to].x - a.x,
      dy = line[to].y - a.y;
    const long = Math.hypot(dx, dy);
    let far = slack,
      at = 0;
    for (let i = from + 1; i < to; i++) {
      const x = line[i].x - a.x,
        y = line[i].y - a.y;
      const off = long ? Math.abs(x * dy - y * dx) / long : Math.hypot(x, y);
      if (off > far) [far, at] = [off, i];
    }
    if (at) {
      keep[at] = 1;
      parts.push([from, at], [at, to]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

/** A plane at another size: averaged when smaller, blended when larger. */
export function resized(src: Plane, w: number, h: number): Plane {
  const along = (n: number, m: number) =>
    Array.from({ length: m }, (_, i) => {
      const k = n / m;
      if (k <= 1) {
        const c = Math.min(n - 1, Math.max(0, (i + 0.5) * k - 0.5)),
          a = Math.floor(c);
        return [
          [a, 1 - (c - a)],
          [Math.min(n - 1, a + 1), c - a],
        ];
      }
      const from = i * k,
        to = Math.min(n, from + k);
      const parts: number[][] = [];
      for (let p = Math.floor(from); p < to; p++)
        parts.push([
          p,
          (Math.min(p + 1, to) - Math.max(p, from)) / (to - from),
        ]);
      return parts;
    });
  const lay = (parts: number[][][]) => {
    const start = new Int32Array(parts.length + 1);
    parts.forEach((p, i) => (start[i + 1] = start[i] + p.length));
    return {
      start,
      from: Int32Array.from(parts.flatMap((p) => p.map(([n]) => n))),
      share: Float32Array.from(parts.flatMap((p) => p.map(([, s]) => s))),
    };
  };
  const xs = lay(along(src.w, w)),
    ys = lay(along(src.h, h));
  const out = plane(w, h);
  // Lines already narrowed, by their place in the source.
  const ready = new Map<number, Float32Array>();
  const row = (y: number) => {
    let line = ready.get(y);
    if (!line) {
      line = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = xs.start[x]; k < xs.start[x + 1]; k++)
          sum += src.at[y * src.w + xs.from[k]] * xs.share[k];
        line[x] = sum;
      }
      ready.set(y, line);
      ready.delete(y - 8 - Math.ceil(src.h / h));
    }
    return line;
  };
  const sum = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    sum.fill(0);
    for (let k = ys.start[y]; k < ys.start[y + 1]; k++) {
      const line = row(ys.from[k]),
        share = ys.share[k];
      for (let x = 0; x < w; x++) sum[x] += line[x] * share;
    }
    for (let x = 0; x < w; x++) out.at[y * w + x] = sum[x] + 0.5;
  }
  return out;
}

/** Average over a square of side `size`, without what is outside. */
export function blurred(src: Float32Array, w: number, h: number, size: number) {
  const out = new Float32Array(src.length),
    half = size >> 1;
  const pass = (
    from: Float32Array,
    to: Float32Array,
    n: number,
    lines: number,
    stride: number,
    next: number,
  ) => {
    for (let l = 0; l < lines; l++) {
      const start = l * next;
      let sum = 0;
      for (let i = 0; i < Math.min(half, n); i++)
        sum += from[start + i * stride];
      for (let i = 0; i < n; i++) {
        if (i + half < n) sum += from[start + (i + half) * stride];
        if (i > half) sum -= from[start + (i - half - 1) * stride];
        to[start + i * stride] = sum / size;
      }
    }
  };
  pass(src, out, w, h, 1, w);
  const last = new Float32Array(src.length);
  pass(out, last, h, w, w, 1);
  return last;
}

/** The middle value around each pixel, in a square of side `size`. */
export function median(src: Plane, size: number) {
  const { w, h } = src,
    out = plane(w, h),
    r = size >> 1;
  const clamp = (n: number, m: number) => Math.max(0, Math.min(m - 1, n));
  const seen = new Int32Array(256),
    half = (size * size) >> 1;
  for (let y = 0; y < h; y++) {
    seen.fill(0);
    const rows = Array.from(
      { length: size },
      (_, k) => clamp(y - r + k, h) * w,
    );
    for (const row of rows)
      for (let dx = -r; dx <= r; dx++) seen[src.at[row + clamp(dx, w)]]++;
    for (let x = 0; x < w; x++) {
      if (x)
        for (const row of rows) {
          seen[src.at[row + clamp(x - r - 1, w)]]--;
          seen[src.at[row + clamp(x + r, w)]]++;
        }
      let count = 0,
        v = 0;
      while ((count += seen[v]) <= half) v++;
      out.at[y * w + x] = v;
    }
  }
  return out;
}

/**
 * Every pixel joins the mark it is reached from, going first where the ground
 * is deep. Marks are numbers from 1.
 */
export function flood(marks: Plane, deep: Uint16Array, top: number) {
  const { w, h } = marks,
    out = marks.at.slice();
  const waiting: number[][] = Array.from({ length: top + 1 }, () => []);
  const heads = new Int32Array(top + 1);
  const level = (i: number) => (deep[i] < top ? deep[i] : top);
  out.forEach((v, i) => v && waiting[level(i)].push(i));
  for (let at = top; at >= 0;) {
    const line = waiting[at];
    if (heads[at] >= line.length) {
      waiting[at] = [];
      heads[at] = 0;
      at--;
      continue;
    }
    const i = line[heads[at]++];
    const x = i % w;
    const reach = (n: number) => {
      if (out[n]) return;
      out[n] = out[i];
      const l = level(n);
      waiting[l].push(n);
      if (l > at) at = l;
    };
    if (i >= w) reach(i - w);
    if (x) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i < w * (h - 1)) reach(i + w);
  }
  return { w, h, at: out };
}

/** The smallest rectangle, however turned, around some points. */
export function around(points: Spot[]) {
  const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Spot[]) => {
    const out: Spot[] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = out.slice(-2);
        if (!b || (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0)
          break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const hull = [...half(sorted), ...half(sorted.toReversed())];
  let best = { x: 0, y: 0, long: 0, short: 0, dx: 1, dy: 0, area: Infinity };
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (!d) return;
    const ux = (b.x - a.x) / d,
      uy = (b.y - a.y) / d;
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of hull) {
      const u = p.x * ux + p.y * uy,
        v = p.y * ux - p.x * uy;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (area >= best.area) return;
    const u = (u0 + u1) / 2,
      v = (v0 + v1) / 2;
    const lies = u1 - u0 >= v1 - v0;
    best = {
      x: u * ux - v * uy,
      y: u * uy + v * ux,
      long: Math.max(u1 - u0, v1 - v0),
      short: Math.min(u1 - u0, v1 - v0),
      dx: lies ? ux : -uy,
      dy: lies ? uy : ux,
      area,
    };
  });
  return best;
}
