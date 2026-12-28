import type { Cell } from "./geometry";

export type AreaShape =
  "Sfera" | "Cilindro" | "Cubo" | "Cono" | "Linea" | "Emanazione";
export type Area = {
  shape: AreaShape | "Raggio";
  rules?: 2024;
  /** Coordinates and dimensions are in squares, even with the grid hidden. */
  from: Cell;
  to?: Cell;
  length: number;
  width?: number;
  height?: number;
  base?: "top" | "bottom";
  face?: "side" | "top" | "bottom";
  faceDepth?: number;
  /** Fraction of the starting face or edge before the origin. */
  offset?: number;
  source?: string;
  sourceSize?: number;
  follows?: boolean;
  includeOrigin?: boolean;
  free?: boolean;
  ignoreCover?: boolean;
};

export type Barrier = { a: Cell; b: Cell };
type Footprint = { id?: string; position: Cell | null; size?: number };
const eps = 1e-9;
const subtract = (a: Cell, b: Cell): Cell => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Cell, b: Cell) => a.x * b.y - a.y * b.x;
const dot = (a: Cell, b: Cell) => a.x * b.x + a.y * b.y;
const interpolate = (a: Cell, b: Cell, t: number): Cell => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const rect = (x: number, y: number, w: number, h: number): Cell[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

export const circular = (shape: Area["shape"]) =>
  shape === "Raggio" || shape === "Sfera" || shape === "Cilindro";
export const directed = (shape: Area["shape"]) =>
  shape === "Cubo" || shape === "Cono" || shape === "Linea";
export const includesOrigin = (area: Area) =>
  circular(area.shape) || !!area.includeOrigin;
export const areaPoint = (point: Cell, free: boolean): Cell =>
  free
    ? {
        x: Math.round(point.x * 1000) / 1000,
        y: Math.round(point.y * 1000) / 1000,
      }
    : { x: Math.round(point.x), y: Math.round(point.y) };

export function resolveArea<T extends Area>(
  area: T,
  sources: Footprint[],
): T | null {
  if (area.shape !== "Emanazione" || !area.follows) return area;
  const source = sources.find((piece) => piece.id === area.source);
  return source?.position
    ? { ...area, from: source.position, sourceSize: source.size ?? 1 }
    : null;
}

/** Visible edges of the flat template, shared by drawing and hit testing. */
export function areaPolygon({
  shape,
  length,
  from,
  to,
  rules,
  width = 1,
  face = "side",
  faceDepth = 0.5,
  offset = 0.5,
}: Area) {
  if (shape === "Cubo" && !rules)
    return rect(from.x - length / 2, from.y - length / 2, length, length);
  if (!to || (from.x === to.x && from.y === to.y)) return [];
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const span = shape === "Cubo" ? length : width;
  const local =
    shape === "Cono"
      ? [
          { x: 0, y: 0 },
          { x: length, y: -length / 2 },
          { x: length, y: length / 2 },
        ]
      : rect(
          shape === "Cubo" && face !== "side" ? -length * faceDepth : 0,
          -span * offset,
          length,
          span,
        );
  return local.map(({ x, y }) => ({
    x: from.x + x * c - y * s,
    y: from.y + x * s + y * c,
  }));
}

/** Clip a convex polygon by a half plane. */
function clip(points: Cell[], side: (p: Cell) => number) {
  return points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length];
    const a = side(p),
      b = side(q);
    const inside = a >= 0;
    const edge = inside !== b >= 0 ? [interpolate(p, q, a / (a - b))] : [];
    return inside ? [p, ...edge] : edge;
  });
}
function intersect(points: Cell[], boundary: Cell[]) {
  return boundary.reduce((inside, a, i) => {
    const line = subtract(boundary[(i + 1) % boundary.length], a);
    return clip(inside, (p) => cross(line, subtract(p, a)));
  }, points);
}
function surface(points: Cell[]) {
  const origin = points[0];
  return (
    Math.abs(
      points
        .slice(1, -1)
        .reduce(
          (sum, p, i) =>
            sum + cross(subtract(p, origin), subtract(points[i + 2], origin)),
          0,
        ),
    ) / 2
  );
}

/** Exact disk intersection: each polygon edge contributes triangles or sectors. */
function disk(points: Cell[], center: Cell, radius: number) {
  const r2 = radius * radius;
  return (
    Math.abs(
      points.reduce((sum, p, i) => {
        const a = subtract(p, center),
          b = subtract(points[(i + 1) % points.length], center);
        const d = subtract(b, a),
          squared = dot(d, d);
        if (!squared) return sum;
        const projection = -dot(a, d) / squared;
        const delta = (r2 - dot(a, a)) / squared + projection ** 2;
        const root = Math.sqrt(Math.max(0, delta));
        const cuts = [
          0,
          ...[projection - root, projection + root].filter(
            (t) => t > 0 && t < 1,
          ),
          1,
        ];
        return (
          sum +
          cuts.slice(1).reduce((total, t, j) => {
            const u = interpolate(a, b, cuts[j]),
              v = interpolate(a, b, t);
            const middle = interpolate(u, v, 0.5);
            return (
              total +
              (dot(middle, middle) <= r2
                ? cross(u, v)
                : r2 * Math.atan2(cross(u, v), dot(u, v)))
            );
          }, 0)
        );
      }, 0),
    ) / 2
  );
}

function roundedFootprint(
  points: Cell[],
  { from, length: r, sourceSize: s = 1 }: Area,
) {
  const { x, y } = from;
  // Two disjoint strips and four quarter disks around the source footprint.
  const body =
    surface(intersect(points, rect(x - r, y, s + 2 * r, s))) +
    surface(intersect(points, rect(x, y - r, s, r))) +
    surface(intersect(points, rect(x, y + s, s, r)));
  return (
    body +
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].reduce((sum, [dx, dy]) => {
      const cx = x + (dx > 0 ? s : 0),
        cy = y + (dy > 0 ? s : 0);
      const corner = rect(
        cx + Math.min(dx, 0) * r,
        cy + Math.min(dy, 0) * r,
        r,
        r,
      );
      return sum + disk(intersect(points, corner), { x: cx, y: cy }, r);
    }, 0)
  );
}

/** Remove a wall's shadow using the three half planes behind its segment. */
function unblocked(points: Cell[][], origin: Cell, wall: Barrier) {
  const a = subtract(wall.a, origin),
    b = subtract(wall.b, origin);
  const sign = Math.sign(cross(a, b));
  if (!sign) return points;
  const limits = [
    (p: Cell) => sign * cross(a, subtract(p, origin)),
    (p: Cell) => sign * cross(subtract(p, origin), b),
    (p: Cell) => -sign * cross(subtract(b, a), subtract(p, wall.a)),
  ];
  return points.flatMap((polygon) => {
    let shadow = polygon;
    const fragments: Cell[][] = [];
    for (const limit of limits) {
      const visible = clip(shadow, (p) => -limit(p));
      if (surface(visible) > eps) fragments.push(visible);
      shadow = clip(shadow, limit);
    }
    return fragments;
  });
}

/** First obstacle on a ray, in order from its starting point. */
function firstWall(from: Cell, to: Cell, walls: Barrier[]) {
  const direction = subtract(to, from);
  return walls.reduce((nearest, { a, b }) => {
    const edge = subtract(b, a),
      relative = subtract(a, from);
    const divisor = cross(direction, edge);
    if (!divisor) return nearest;
    const t = cross(relative, edge) / divisor,
      u = cross(relative, direction) / divisor;
    return t > eps && t <= 1 && u >= 0 && u <= 1
      ? Math.min(nearest, t)
      : nearest;
  }, Infinity);
}

export function reachableOrigin(
  from: Cell,
  to: Cell,
  walls: Barrier[],
  free: boolean,
) {
  const t = firstWall(from, to, walls);
  if (!Number.isFinite(t)) return to;
  const edge = interpolate(from, to, t);
  if (free) return interpolate(from, to, Math.max(0, t - 1e-6));
  const x = Math.floor(edge.x),
    y = Math.floor(edge.y);
  const choices = Array.from({ length: 9 }, (_, i) => ({
    x: x + (i % 3) - 1,
    y: y + Math.floor(i / 3) - 1,
  }));
  return (
    choices
      .filter(
        (p) =>
          p.x >= 0 && p.y >= 0 && !Number.isFinite(firstWall(from, p, walls)),
      )
      .sort(
        (a, b) =>
          dot(subtract(a, edge), subtract(a, edge)) -
          dot(subtract(b, edge), subtract(b, edge)),
      )[0] ?? areaPoint(from, false)
  );
}

function distanceToSegment(p: Cell, a: Cell, b: Cell) {
  const edge = subtract(b, a),
    offset = subtract(p, a);
  const t = Math.max(
    0,
    Math.min(1, dot(offset, edge) / (dot(edge, edge) || 1)),
  );
  return Math.hypot(offset.x - t * edge.x, offset.y - t * edge.y);
}

/** For each destination, test the reachable portion of the entire footprint. */
function emanationVisible(
  area: Area,
  x: number,
  y: number,
  size: number,
  walls: Barrier[],
) {
  const { from, length, sourceSize = 1 } = area;
  const source = rect(from.x, from.y, sourceSize, sourceSize);
  const visible = (p: Cell) => {
    const dx = Math.max(from.x - p.x, 0, p.x - from.x - sourceSize);
    const dy = Math.max(from.y - p.y, 0, p.y - from.y - sourceSize);
    if (Math.hypot(dx, dy) > length) return false;
    if (!dx && !dy) return true;
    // Reverse the rays: any unshadowed part of the footprint can be the origin.
    const fragments = walls.reduce(
      (parts, wall) => unblocked(parts, p, wall),
      [source],
    );
    return fragments.some((part) =>
      part.some(
        (a, i) =>
          distanceToSegment(p, a, part[(i + 1) % part.length]) <= length,
      ),
    );
  };
  const measure = (divisions: number) => {
    let count = 0;
    for (let i = 0; i < divisions * divisions; i++) {
      if (
        visible({
          x: x + (((i % divisions) + 0.5) * size) / divisions,
          y: y + ((Math.floor(i / divisions) + 0.5) * size) / divisions,
        })
      )
        count++;
      if (area.free && count) return 1;
    }
    return (count * size * size) / divisions ** 2;
  };
  const first = measure(16);
  return !area.free && Math.abs(first - 0.5) <= 0.12 ? measure(64) : first;
}

export function areaCoverage(
  area: Area,
  cell: Cell,
  walls: Barrier[] = [],
  size = 1,
) {
  const { x, y } = cell;
  const square = rect(x, y, size, size);
  const { from, sourceSize = 1 } = area;
  const span = area.shape === "Emanazione" ? sourceSize : 0;
  // A wall outside the bounding box of source and cell cannot block any path.
  const cover = area.ignoreCover
    ? []
    : walls.filter(
        ({ a, b }) =>
          Math.max(a.x, b.x) >= Math.min(from.x, x) &&
          Math.min(a.x, b.x) <= Math.max(from.x + span, x + size) &&
          Math.max(a.y, b.y) >= Math.min(from.y, y) &&
          Math.min(a.y, b.y) <= Math.max(from.y + span, y + size),
      );
  if (area.shape === "Emanazione") {
    const total = roundedFootprint(square, area);
    if (total <= eps || !cover.length || (!area.free && total < 0.5 - eps))
      return total;
    return Math.min(total, emanationVisible(area, x, y, size, cover));
  }
  const polygons = cover.reduce(
    (parts, wall) => unblocked(parts, area.from, wall),
    [square],
  );
  const outline = circular(area.shape) ? [] : areaPolygon(area);
  return polygons.reduce(
    (sum, polygon) =>
      sum +
      (circular(area.shape)
        ? disk(polygon, area.from, area.length)
        : outline.length
          ? surface(intersect(polygon, outline))
          : 0),
    0,
  );
}

export function covers(area: Area, piece: Footprint, walls: Barrier[] = []) {
  const { position, size = 1 } = piece;
  if (!position) return false;
  if (area.shape === "Emanazione" && piece.id && piece.id === area.source)
    return includesOrigin(area);
  if (area.free) return areaCoverage(area, position, walls, size) > eps;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (
        areaCoverage(area, { x: position.x + x, y: position.y + y }, walls) >=
        0.5 - eps
      )
        return true;
  return false;
}
