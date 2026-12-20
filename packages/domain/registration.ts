export type Point = { x: number; y: number };
type Segment = {
  kind: string;
  a: Point;
  b: Point;
  width: number;
  height: number;
  material: string;
  physical?: boolean;
  visual?: boolean;
};
export type MoveTarget = "a" | "b" | "segment";

export function moved<T extends Segment>(
  edge: T,
  target: MoveTarget,
  point: Point,
  size: Point,
): T | null {
  const a = target === "b" ? edge.a : point;
  const b =
    target === "segment"
      ? {
          x: edge.b.x + (point.x - edge.a.x),
          y: edge.b.y + (point.y - edge.a.y),
        }
      : target === "b"
        ? point
        : edge.b;
  if (
    ![a, b].every(
      ({ x, y }) => x >= 0 && x <= size.x && y >= 0 && y <= size.y,
    ) ||
    Math.hypot(a.x - b.x, a.y - b.y) < 1e-6
  )
    return null;
  return { ...edge, a, b };
}

export function joined<T extends Segment>(first: T, second: T): T | null {
  if (
    first.kind !== "wall" ||
    second.kind !== "wall" ||
    first.height !== second.height ||
    first.width !== second.width ||
    first.material !== second.material ||
    first.physical !== second.physical ||
    first.visual !== second.visual
  )
    return null;
  for (const [a, mid] of [
    [first.a, first.b],
    [first.b, first.a],
  ]) {
    for (const [start, b] of [
      [second.a, second.b],
      [second.b, second.a],
    ]) {
      if (mid.x !== start.x || mid.y !== start.y) continue;
      const x = mid.x - a.x,
        y = mid.y - a.y,
        u = b.x - mid.x,
        v = b.y - mid.y;
      if (Math.abs(x * v - y * u) < 1e-6 && x * u + y * v > 0)
        return { ...first, a, b };
    }
  }
  return null;
}
export function registration(
  scale: number,
  angle: number,
  x: number,
  y: number,
) {
  if (
    ![scale, angle, x, y].every(Number.isFinite) ||
    scale < 0.05 ||
    scale > 20 ||
    Math.abs(angle) > 360 ||
    Math.max(Math.abs(x), Math.abs(y)) > 4096
  )
    throw Error("Trasformazione non valida");
  const radians = (angle * Math.PI) / 180;
  const c = scale * Math.cos(radians),
    s = scale * Math.sin(radians);
  return [c, s, -s, c, x, y] as const;
}

// Coordinate nei PNG di ingresso, prima della riduzione per il salvataggio.
export function fitVariant([a, b]: [Point, Point], [u, v]: [Point, Point]) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const dx = v.x - u.x,
    dy = v.y - u.y;
  const source = Math.hypot(x, y),
    destination = Math.hypot(dx, dy);
  if (Math.min(source, destination) < 1)
    throw Error("Scegli due punti distinti e ben distanti su ogni mappa.");
  const scale = destination / source;
  const angle = (Math.atan2(x * dy - y * dx, x * dx + y * dy) * 180) / Math.PI;
  const c = (x * dx + y * dy) / (source * source);
  const s = (x * dy - y * dx) / (source * source);
  const tx = u.x - c * a.x + s * a.y;
  const ty = u.y - s * a.x - c * a.y;
  const matrix = registration(scale, angle, tx, ty);
  return { scale, angle, dx: tx, dy: ty, matrix };
}

export type Matrix = ReturnType<typeof registration>;

export function checkedMatrix(values: readonly number[]): Matrix {
  const [a, b, c, d, x, y] = values;
  if (values.length !== 6 || !values.every(Number.isFinite))
    throw Error("Trasformazione incompleta.");
  if (a * d - b * c <= 0)
    throw Error("Ordine dei punti invertito. Controlla A, B e C.");
  // Valori singolari della parte lineare: limiti di scala in ogni direzione.
  const sum = Math.hypot(a + d, b - c),
    difference = Math.hypot(a - d, b + c);
  if (
    (sum - difference) / 2 < 0.05 - 1e-10 ||
    (sum + difference) / 2 > 20 + 1e-10 ||
    Math.max(Math.abs(x), Math.abs(y)) > 4096
  )
    throw Error("Scala o spostamento fuori dai limiti.");
  return [a, b, c, d, x, y];
}

type Triangle = [Point, Point, Point];
function basis([p, q, r]: Triangle) {
  const x = q.x - p.x,
    y = q.y - p.y,
    u = r.x - p.x,
    v = r.y - p.y;
  const det = x * v - y * u;
  const longest = Math.max(
    Math.hypot(x, y),
    Math.hypot(u, v),
    Math.hypot(x - u, y - v),
  );
  // L’altezza minima deve essere almeno un pixel e il 2% del lato maggiore.
  if (!longest || Math.abs(det) / longest < Math.max(1, longest * 0.02))
    throw Error("Scegli tre punti distanti e non allineati.");
  return { x, y, u, v, det };
}

export function fitAffine(source: Triangle, target: Triangle): Matrix {
  const s = basis(source),
    t = basis(target);
  // La matrice trasforma i vettori AB e AC della variante in quelli del DM.
  const a = (t.x * s.v - t.u * s.y) / s.det;
  const b = (t.y * s.v - t.v * s.y) / s.det;
  const c = (t.u * s.x - t.x * s.u) / s.det;
  const d = (t.v * s.x - t.y * s.u) / s.det;
  const p = source[0],
    q = target[0];
  return checkedMatrix([
    a,
    b,
    c,
    d,
    q.x - a * p.x - c * p.y,
    q.y - b * p.x - d * p.y,
  ]);
}
