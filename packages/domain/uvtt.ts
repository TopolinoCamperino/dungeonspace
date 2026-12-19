type Point = { x: number; y: number };
type FileData = {
  resolution: { map_origin: Point; pixels_per_grid: number };
  line_of_sight?: Point[][];
  objects_line_of_sight?: Point[][];
  portals?: { bounds: Point[]; closed: boolean }[];
  lights?: { position: Point; range: number }[];
};
export function importJob(raw: string, stepOverride?: number) {
  if (raw.length > 8_000_000) throw Error("File troppo grande");
  const file: FileData = JSON.parse(raw);
  const { map_origin: o, pixels_per_grid } = file.resolution;
  const step = stepOverride ?? pixels_per_grid;
  if (!Number.isFinite(step) || step < 1 || step > 4096)
    throw Error("Scala non valida");
  function point(p: Point) {
    if (![o.x, o.y, p.x, p.y].every(Number.isFinite))
      throw Error("Coordinate non valide");
    const x = (p.x - o.x) * step,
      y = (p.y - o.y) * step;
    if (Math.min(x, y) < 0 || Math.max(x, y) > 4096)
      throw Error("Coordinate fuori area");
    return { x, y };
  }
  function segment(
    a: Point,
    b: Point,
    kind: "wall" | "door" | "obstacle" | "light",
    physical: boolean,
    visual: boolean,
  ) {
    if (a.x === b.x && a.y === b.y) throw Error("Segmento nullo");
    return {
      a,
      b,
      kind,
      physical,
      visual,
      width: 0.1,
      height: 2,
      material: "Pietra",
      hinge: false,
    };
  }
  function* read() {
    for (const line of file.line_of_sight ?? [])
      for (let i = 1; i < line.length; i++)
        yield segment(point(line[i - 1]), point(line[i]), "wall", true, true);
    for (const line of file.objects_line_of_sight ?? [])
      for (let i = 1; i < line.length; i++)
        yield segment(
          point(line[i - 1]),
          point(line[i]),
          "obstacle",
          false,
          true,
        );
    for (const door of file.portals ?? [])
      yield segment(
        point(door.bounds[0]),
        point(door.bounds[1]),
        "door",
        door.closed !== false,
        door.closed !== false,
      );
    for (const light of file.lights ?? []) {
      const a = point(light.position);
      if (!Number.isFinite(light.range) || light.range <= 0)
        throw Error("Luce non valida");
      yield {
        ...segment(
          a,
          { ...a, x: a.x > 4095 ? a.x - 1 : a.x + 1 },
          "light",
          false,
          false,
        ),
        range: light.range,
      };
    }
  }
  const stream = read(),
    edges: ReturnType<typeof segment>[] = [];
  let done = false;
  return {
    advance() {
      for (let i = 0; i < 20 && !done; i++) {
        const item = stream.next();
        if (item.done) {
          done = true;
          break;
        }
        if (edges.length >= 500) throw Error("Troppi segmenti");
        edges.push(item.value);
      }
      return { done, plan: { step, edges: edges.slice() } };
    },
  };
}
export async function cacheKey(bytes: ArrayBuffer, step?: number) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return JSON.stringify([
    "uvtt-v1",
    Array.from(new Uint8Array(hash)),
    step ?? "file",
  ]);
}
