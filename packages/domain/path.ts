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
 * The cell a piece takes when its middle is let go on a point, in cells. Its
 * place is the first cell it covers: a large one starts before the point.
 */
export function seat(
  ground: Pick<Ground, "width" | "height" | "step">,
  { x, y }: Point,
  size = 1,
): Point {
  const fit = (n: number, most: number) =>
    Math.max(
      0,
      Math.min(Math.floor(most / ground.step) - size, Math.round(n - size / 2)),
    );
  return { x: fit(x, ground.width), y: fit(y, ground.height) };
}

/**
 * Where a piece goes when a point is pressed, in cells: there with its middle,
 * or one cell further when the point is just beside it. The middle of a large
 * piece is too far from its border to ask for a single step.
 */
export function towards(
  ground: Pick<Ground, "width" | "height" | "step">,
  from: Point,
  point: Point,
  size = 1,
): Point {
  const by = (n: number) => (n < 0 ? -1 : n < size ? 0 : 1);
  const x = Math.floor(point.x) - from.x,
    y = Math.floor(point.y) - from.y;
  const beside = Math.min(x, y) >= -1 && Math.max(x, y) <= size;
  return beside
    ? { x: from.x + by(x), y: from.y + by(y) }
    : seat(ground, point, size);
}

/** A piece on the map. One goes past a companion but never stops on it. */
export type Taken = Point & { size?: number; companion?: boolean };

/**
 * Every cell that can be reached one step at a time from a start, with the
 * cell before it. A diagonal costs as one cell, but never cuts the corner of a
 * wall. The database checks the way again with the same rules.
 */
export function reach(ground: Ground, start: Point, taken: Taken[], size = 1) {
  const columns = Math.floor(ground.width / ground.step),
    rows = Math.floor(ground.height / ground.step);
  const key = (p: Point) => p.y * columns + p.x;
  const middle = (x: number, y: number) => ({
    x: (x + 0.5) * ground.step,
    y: (y + 0.5) * ground.step,
  });
  // Each cell knows the walls near it: a large map has many of both.
  const near = new Map<number, Edge[]>();
  const cell = (n: number, most: number, by: number) =>
    Math.min(most - 1, Math.max(0, Math.floor(n / ground.step) + by));
  ground.edges.forEach((edge, i) => {
    if (
      edge.kind === "light" ||
      edge.physical === false ||
      ground.opened.includes(i)
    )
      return;
    const { a, b } = edge;
    for (
      let y = cell(Math.min(a.y, b.y), rows, -1);
      y <= cell(Math.max(a.y, b.y), rows, 1);
      y++
    )
      for (
        let x = cell(Math.min(a.x, b.x), columns, -1);
        x <= cell(Math.max(a.x, b.x), columns, 1);
        x++
      ) {
        const here = near.get(key({ x, y }));
        if (here) here.push(edge);
        else near.set(key({ x, y }), [edge]);
      }
  });
  const wall = (x: number, y: number, toX: number, toY: number) => {
    const from = middle(x, y),
      to = middle(toX, toY);
    return !!near
      .get(key({ x, y }))
      ?.some((edge) => crosses(from, to, edge.a, edge.b));
  };
  const squares = Array.from({ length: size * size }, (_, i) => ({
    x: i % size,
    y: Math.floor(i / size),
  }));
  function closed(here: Point, next: Point) {
    return squares.some(
      ({ x, y }) =>
        wall(here.x + x, here.y + y, next.x + x, next.y + y) ||
        // A large creature cannot stand across a wall.
        (x > 0 && wall(next.x + x - 1, next.y + y, next.x + x, next.y + y)) ||
        (y > 0 && wall(next.x + x, next.y + y - 1, next.x + x, next.y + y)),
    );
  }
  const over = (at: Point, other: Taken) => {
    const wide = other.size ?? 1;
    return (
      at.x < other.x + wide &&
      other.x < at.x + size &&
      at.y < other.y + wide &&
      other.y < at.y + size
    );
  };
  const foes = taken.filter((other) => !other.companion);
  const before = new Map<number, Point | null>([[key(start), null]]);
  const queue = [start];
  for (const here of queue)
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const next = { x: here.x + x, y: here.y + y };
      if (
        next.x < 0 ||
        next.y < 0 ||
        next.x + size > columns ||
        next.y + size > rows ||
        before.has(key(next)) ||
        foes.some((other) => over(next, other)) ||
        closed(here, next)
      )
        continue;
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
      !before.has(key(goal)) ||
      taken.some((other) => over(goal, other))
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
