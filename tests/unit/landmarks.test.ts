import { test, expect } from "vitest";
import { fitVariant } from "../../packages/domain/registration";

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
