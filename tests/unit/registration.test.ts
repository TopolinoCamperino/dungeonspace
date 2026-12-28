import { test, expect } from "vitest";
import { registration } from "../../packages/domain/registration";

test("allinea due riferimenti dopo scala, rotazione e traslazione", () => {
  const [a, b, c, d, e, f] = registration(2, 90, 480, 32);
  expect(a * 100 + c * 20 + e).toBeCloseTo(440);
  expect(b * 100 + d * 20 + f).toBeCloseTo(232);
  expect(() => registration(0, 0, 0, 0)).toThrow();
});
