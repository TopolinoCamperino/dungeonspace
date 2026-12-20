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
