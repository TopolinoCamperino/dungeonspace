type Spot = { x: number; y: number };

/** A painted house in the snow: pale walls, dark furniture, no black ink. */
export function cottage(step = 40) {
  const w = 22 * step,
    h = 16 * step,
    data = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (seed / 2147483648 - 0.5) * 24;
  };
  const box = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    colour: number[],
  ) => {
    for (let y = Math.round(y0 * step); y < y1 * step; y++)
      for (let x = Math.round(x0 * step); x < x1 * step; x++) {
        const grain = noise();
        colour.forEach((v, c) => (data[(y * w + x) * 4 + c] = v + grain));
        data[(y * w + x) * 4 + 3] = 255;
      }
  };
  const snow = [205, 212, 228],
    stone = [95, 85, 75],
    floor = [130, 126, 120],
    wood = [140, 90, 45],
    shade = [38, 28, 20];
  const table = (x0: number, y0: number, x1: number, y1: number) => {
    box(x0 - 0.08, y0 - 0.08, x1 + 0.08, y1 + 0.08, shade);
    box(x0, y0, x1, y1, wood);
  };
  box(0, 0, 22, 16, snow);
  box(3, 3, 19, 13, floor);
  table(5, 5, 7, 9);
  // A counter that leaves from a wall and stops in the room.
  table(9, 3.3, 10, 8);
  table(15, 9, 17, 10);
  const walls = [
    [3, 3, 19, 3],
    [3, 13, 19, 13],
    [3, 3, 3, 13],
    [19, 3, 19, 13],
    [13, 3, 13, 13],
  ];
  for (const [x0, y0, x1, y1] of walls) {
    box(x0 - 0.25, y0 - 0.25, x1 + 0.25, y1 + 0.25, stone);
    box(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, snow);
  }
  box(6, 12.7, 7.5, 13.3, wood);
  return {
    width: w,
    height: h,
    data,
    step,
    gate: { x: 6.75 * step, y: 13 * step },
    walls: walls.map(([x0, y0, x1, y1]): [Spot, Spot] => [
      { x: x0 * step, y: y0 * step },
      { x: x1 * step, y: y1 * step },
    ]),
  };
}
