export type Cell = { x: number; y: number };
export const crypt = {
  version: 1,
  cols: 12,
  rows: 8,
  wall: 6,
  gate: 4,
  feet: 5,
};
export function geometry(s: typeof crypt) {
  if (
    !Object.values(s).every(Number.isSafeInteger) ||
    s.version !== 1 ||
    s.cols < 2 ||
    s.rows < 1 ||
    s.cols > 500 ||
    s.rows > 500 ||
    s.wall < 1 ||
    s.wall >= s.cols ||
    s.gate < 0 ||
    s.gate >= s.rows ||
    s.feet < 1
  )
    throw Error("Geometria non valida");
  return s;
}
export function calibrate(origin: Cell, step: number) {
  if (![origin.x, origin.y, step].every(Number.isFinite) || step <= 0)
    throw Error("Scala non valida");
  return {
    units: (p: Cell) => ({
      x: Math.round(((p.x - origin.x) * 1000) / step),
      y: Math.round(((p.y - origin.y) * 1000) / step),
    }),
    pixels: (p: Cell) => ({
      x: origin.x + (p.x * step) / 1000,
      y: origin.y + (p.y * step) / 1000,
    }),
  };
}
type Options = {
  size?: number;
  diagonal?: boolean;
  difficult?: Set<string>;
  budget?: number;
  override?: string;
};
export function route(
  scene: typeof crypt,
  from: Cell,
  path: Cell[],
  occupied: Cell[],
  open: boolean,
  options: Options = {},
) {
  const { cols, rows, wall, gate, feet } = geometry(scene);
  const size = options.size ?? 1;
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > Math.min(cols, rows) ||
    !path.length
  )
    throw Error("Percorso non valido");
  let cost = 0;
  function check(a: Cell, b: Cell) {
    const { x, y } = b;
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + size > cols ||
      y + size > rows
    )
      throw Error("Fuori dalla mappa");
    if (Math.min(a.x, x) < wall && Math.max(a.x, x) + size > wall) {
      if (size !== 1 || y !== gate || a.y !== gate)
        throw Error("Il muro blocca il passaggio");
      if (!open) throw Error("La porta è chiusa");
    }
    if (
      occupied.some(
        (t) => t.x >= x && t.x < x + size && t.y >= y && t.y < y + size,
      )
    )
      throw Error("Casella occupata");
  }
  for (const target of path) {
    const dx = Math.abs(target.x - from.x),
      dy = Math.abs(target.y - from.y);
    if (Math.max(dx, dy) !== 1 || (!options.diagonal && dx + dy !== 1))
      throw Error("Scegli una casella adiacente in linea retta");
    if (dx && dy) {
      check(from, { x: target.x, y: from.y });
      check(from, { x: from.x, y: target.y });
    }
    check(from, target);
    cost += feet * (options.difficult?.has(target.x + "," + target.y) ? 2 : 1);
    from = target;
  }
  if (cost > (options.budget ?? Infinity) && !options.override?.trim())
    throw Error("Movimento insufficiente");
  return { position: from, cost, override: options.override };
}
