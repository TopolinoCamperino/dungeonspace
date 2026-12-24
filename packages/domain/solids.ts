/** The dice of the game as solids: corners, and faces in drawing order. */
export type Vector = [number, number, number];
export type Solid = { corners: Vector[]; faces: number[][] };

const golden = (1 + Math.sqrt(5)) / 2;
export const minus = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const dot = (a: Vector, b: Vector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vector): Vector => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};
export const centre = (points: Vector[]): Vector =>
  [0, 1, 2].map(
    (axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length,
  ) as Vector;

const signs = [-1, 1];
const turns = (x: number, y: number, z: number): Vector[] => [
  [x, y, z],
  [z, x, y],
  [y, z, x],
];
const cube = signs.flatMap((x) =>
  signs.flatMap((y) => signs.map((z): Vector => [x, y, z])),
);
const corners: Record<number, Vector[]> = {
  4: [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ],
  6: cube,
  8: signs.flatMap((s) => turns(s, 0, 0)),
  10: [
    [0, 0, 1],
    [0, 0, -1],
    ...Array.from({ length: 10 }, (_, i): Vector => {
      const angle = (i * Math.PI) / 5;
      return [Math.cos(angle), Math.sin(angle), (i % 2 ? -1 : 1) * 0.1055728];
    }),
  ],
  12: [
    ...cube,
    ...signs.flatMap((a) =>
      signs.flatMap((b) => turns(0, a / golden, b * golden)),
    ),
  ],
  20: signs.flatMap((a) => signs.flatMap((b) => turns(0, a, b * golden))),
};

/** Any three corners with all the others on one side lie on a face. */
function hull(points: Vector[]): number[][] {
  const faces = new Map<string, number[]>();
  for (let a = 0; a < points.length; a++)
    for (let b = a + 1; b < points.length; b++)
      for (let c = b + 1; c < points.length; c++) {
        let normal = unit(
          cross(minus(points[b], points[a]), minus(points[c], points[a])),
        );
        if (dot(normal, points[a]) < 0)
          normal = [-normal[0], -normal[1], -normal[2]];
        const level = dot(normal, points[a]);
        const heights = points.map((p) => dot(normal, p) - level);
        if (heights.some((h) => h > 1e-4)) continue;
        const face = heights.flatMap((h, i) => (h > -1e-4 ? [i] : []));
        const middle = centre(face.map((i) => points[i]));
        const x = unit(minus(points[face[0]], middle)),
          y = cross(normal, x);
        const angle = (i: number) => {
          const arm = minus(points[i], middle);
          return Math.atan2(dot(arm, y), dot(arm, x));
        };
        faces.set(
          face.join(),
          face.sort((i, j) => angle(i) - angle(j)),
        );
      }
  return [...faces.values()];
}

const made = new Map<number, Solid>();
export function solid(sides: number): Solid {
  const shape = sides === 100 ? 10 : sides;
  const known = made.get(shape);
  if (known) return known;
  const raw = corners[shape];
  const size = Math.max(...raw.map((p) => Math.hypot(...p)));
  const points = raw.map((p) => p.map((n) => n / size) as Vector);
  const result = { corners: points, faces: hull(points) };
  made.set(shape, result);
  return result;
}
