import { test, expect } from "vitest";
import {
  checkedMatrix,
  fitAffine,
  fitVariant,
  type Point,
} from "../../packages/domain/registration";

test("corregge proporzioni, rotazione, inclinazione e ritaglio", () => {
  const source: [Point, Point, Point] = [
    { x: 10, y: 15 },
    { x: 70, y: 20 },
    { x: 30, y: 85 },
  ];
  const target = ({ x, y }: Point) => ({
    x: 200 - 1.5 * y,
    y: 2 * x + 0.25 * y + 12,
  });
  const [a, b, c, d, e, f] = fitAffine(source, [
    target(source[0]),
    target(source[1]),
    target(source[2]),
  ]);
  for (const p of [...source, { x: 90, y: 95 }]) {
    expect(a * p.x + c * p.y + e).toBeCloseTo(target(p).x);
    expect(b * p.x + d * p.y + f).toBeCloseTo(target(p).y);
  }
});

test("rifiuta triangoli instabili, riflessioni e scale fuori limite", () => {
  const a = { x: 0, y: 0 },
    b = { x: 1000, y: 0 },
    c = { x: 0, y: 1000 };
  expect(() => fitAffine([a, b, a], [a, b, c])).toThrow();
  expect(() => fitAffine([a, b, c], [a, b, { x: 500, y: 1 }])).toThrow();
  expect(() => fitAffine([a, b, c], [a, c, b])).toThrow();
  expect(() => checkedMatrix([1, 0, 0, 0.01, 0, 0])).toThrow();
  expect(() => checkedMatrix([1, 0, 0, 21, 0, 0])).toThrow();
  expect(() => checkedMatrix([1, 0, 0, 1, 0, NaN])).toThrow();
});

test("porta i riferimenti della variante sull’originale con scala e rotazione", () => {
  const source = [
    { x: 10, y: 20 },
    { x: 50, y: 50 },
  ] as const;
  const target = [
    { x: 160, y: 20 },
    { x: 100, y: 100 },
  ] as const;
  const fit = fitVariant([...source], [...target]);
  expect(fit.scale).toBeCloseTo(2);
  expect(fit.angle).toBeCloseTo(90);
  const [a, b, c, d, e, f] = fit.matrix;
  source.forEach(({ x, y }, i) => {
    expect(a * x + c * y + e).toBeCloseTo(target[i].x);
    expect(b * x + d * y + f).toBeCloseTo(target[i].y);
  });
  const reverse = fitVariant([...target], [...source]);
  expect(reverse.scale).toBeCloseTo(0.5);
  expect(reverse.angle).toBeCloseTo(-90);
});

test("scarta riferimenti coincidenti e trasformazioni fuori limite", () => {
  const a = { x: 0, y: 0 },
    b = { x: 1, y: 0 },
    c = { x: 100, y: 0 };
  expect(() => fitVariant([a, a], [a, b])).toThrow();
  expect(() => fitVariant([a, b], [a, a])).toThrow();
  expect(() => fitVariant([a, b], [a, c])).toThrow();
});
