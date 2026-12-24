type Point = { x: number; y: number };
type Edge = { kind: string; a: Point; b: Point; physical?: boolean };
type Ground = {
  width: number;
  height: number;
  step: number;
  edges: Edge[];
  opened: number[];
};

const side = (a: Point, b: Point, p: Point) =>
  Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
const within = (a: Point, b: Point, p: Point) =>
  Math.min(a.x, b.x) <= p.x &&
  p.x <= Math.max(a.x, b.x) &&
  Math.min(a.y, b.y) <= p.y &&
  p.y <= Math.max(a.y, b.y);

/** True when two segments touch, even only at one end. */
export function crosses(a: Point, b: Point, c: Point, d: Point) {
  const one = side(a, b, c),
    two = side(a, b, d),
    three = side(c, d, a),
    four = side(c, d, b);
  if (one !== two && three !== four) return true;
  return (
    (!one && within(a, b, c)) ||
    (!two && within(a, b, d)) ||
    (!three && within(c, d, a)) ||
    (!four && within(c, d, b))
  );
}

/**
 * Every cell that can be reached one step at a time from a start, with the
 * cell before it. The database checks each step again with the same rules.
 */
export function reach(ground: Ground, start: Point, taken: Point[]) {
  const columns = Math.floor(ground.width / ground.step),
    rows = Math.floor(ground.height / ground.step);
  const key = (p: Point) => p.y * columns + p.x;
  const middle = (p: Point) => ({
    x: (p.x + 0.5) * ground.step,
    y: (p.y + 0.5) * ground.step,
  });
  const walls = ground.edges.filter(
    (edge, i) =>
      edge.kind !== "light" &&
      edge.physical !== false &&
      !ground.opened.includes(i),
  );
  const closed = new Set(taken.map(key));
  const before = new Map<number, Point | null>([[key(start), null]]);
  const queue = [start];
  for (const here of queue)
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = { x: here.x + x, y: here.y + y };
      if (next.x < 0 || next.y < 0 || next.x >= columns || next.y >= rows)
        continue;
      if (before.has(key(next)) || closed.has(key(next))) continue;
      const from = middle(here),
        to = middle(next);
      if (walls.some((wall) => crosses(from, to, wall.a, wall.b))) continue;
      before.set(key(next), here);
      queue.push(next);
    }
  /** The steps towards a cell, start excluded, or nothing if it is closed. */
  return (goal: Point) => {
    if (
      goal.x < 0 ||
      goal.x >= columns ||
      goal.y < 0 ||
      goal.y >= rows ||
      !before.has(key(goal))
    )
      return [];
    const steps: Point[] = [];
    for (
      let at: Point | null | undefined = goal;
      at && before.get(key(at));
      at = before.get(key(at))
    )
      steps.unshift(at);
    return steps;
  };
}
