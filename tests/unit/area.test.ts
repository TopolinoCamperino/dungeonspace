import { expect, test } from "vitest";
import {
  areaCoverage,
  areaPoint,
  areaPolygon,
  covers,
  reachableOrigin,
  resolveArea,
  type Area,
} from "../../packages/domain/area";

const from = { x: 2, y: 2 };
const line: Area = {
  shape: "Linea",
  rules: 2024,
  from,
  to: { x: 7, y: 2 },
  length: 5,
  width: 1,
};

test("l’origine puntiforme aggancia le intersezioni e la direzione può essere obliqua", () => {
  expect(areaPoint({ x: 2.4, y: 3.6 }, false)).toEqual({ x: 2, y: 4 });
  expect(areaPoint({ x: 2.4, y: 3.6 }, true)).toEqual({ x: 2.4, y: 3.6 });
  const cone = areaPolygon({ ...line, shape: "Cono", to: { x: 6, y: 5 } });
  expect(cone).toEqual([from, { x: 7.5, y: 3 }, { x: 4.5, y: 7 }]);
});

test("si conta la superficie, compreso esattamente il 50%", () => {
  const position = { x: 3, y: 2 };
  expect(areaCoverage(line, position)).toBeCloseTo(0.5, 10);
  expect(covers(line, { position })).toBe(true);
  expect(covers({ ...line, width: 0.98 }, { position })).toBe(false);
  expect(covers({ ...line, width: 0.98, free: true }, { position })).toBe(true);
  expect(covers(line, { position: { x: 7, y: 2 } })).toBe(false);
  expect(covers(line, { position: { x: 2, y: 0 }, size: 2 })).toBe(true);
  const tilted = { ...line, to: { x: 3, y: 2.5 }, width: 0.4 };
  expect(covers(tilted, { position })).toBe(false);
});

test("sfera e cilindro usano il disco centrato sull’intersezione", () => {
  for (const shape of ["Sfera", "Cilindro"] as const) {
    const disk: Area = { shape, length: 1, from };
    expect(areaCoverage(disk, from)).toBeCloseTo(Math.PI / 4, 10);
    expect(covers(disk, { position: from })).toBe(true);
    expect(covers(disk, { position: { x: 2, y: 3 } })).toBe(false);
  }
  expect(areaCoverage({ shape: "Sfera", length: 5, from }, from)).toBeCloseTo(
    1,
    10,
  );
});

test("il cubo può usare il bordo della faccia e i vecchi cubi restano centrati", () => {
  const cube: Area = { ...line, shape: "Cubo", length: 3, offset: 0 };
  expect(covers(cube, { position: from })).toBe(true);
  expect(covers(cube, { position: { x: 2, y: 1 } })).toBe(false);
  expect(covers({ ...cube, offset: 1 }, { position: { x: 2, y: 1 } })).toBe(
    true,
  );
  expect(
    covers(
      { ...cube, face: "top", faceDepth: 1 },
      { position: { x: 0, y: 3 } },
    ),
  ).toBe(true);
  expect(
    covers({ ...cube, rules: undefined }, { position: { x: 1, y: 1 } }),
  ).toBe(true);
});

test("la copertura totale toglie solo la parte della casella nell’ombra", () => {
  const wall = { a: { x: 3, y: 0 }, b: { x: 3, y: 5 } };
  const position = { x: 4, y: 2 };
  expect(covers(line, { position }, [wall])).toBe(false);
  expect(covers({ ...line, ignoreCover: true }, { position }, [wall])).toBe(
    true,
  );
  const partial = { ...wall, a: { x: 3, y: 2.25 } };
  const cube: Area = { ...line, shape: "Cubo", length: 5, offset: 0 };
  expect(areaCoverage(cube, position, [partial])).toBeCloseTo(0.625, 10);
  expect(reachableOrigin(from, { x: 6, y: 2 }, [wall], false)).toEqual(from);
});

test("l’emanazione usa l’intero ingombro, si muove e può includere la fonte", () => {
  const area: Area = {
    shape: "Emanazione",
    from,
    source: "oggetto",
    sourceSize: 2,
    length: 1,
    follows: true,
  };
  const source = { id: "oggetto", size: 2, position: from };
  expect(covers(area, source)).toBe(false);
  expect(covers({ ...area, includeOrigin: true }, source)).toBe(true);
  expect(areaCoverage(area, { x: 4, y: 4 })).toBeCloseTo(Math.PI / 4, 10);
  expect(covers(area, { position: { x: 4, y: 3 } })).toBe(true);
  const wall = { a: { x: 4, y: 0 }, b: { x: 4, y: 6 } };
  expect(covers(area, { position: { x: 4, y: 3 } }, [wall])).toBe(false);
  const moved = { ...source, position: { x: 6, y: 7 } };
  expect(resolveArea(area, [moved])?.from).toEqual(moved.position);
  expect(resolveArea({ ...area, follows: false }, [moved])?.from).toEqual(from);
  expect(resolveArea(area, [])).toBeNull();
});
