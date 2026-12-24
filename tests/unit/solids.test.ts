import { expect, test } from "vitest";
import { solid } from "../../packages/domain/solids";

test("ogni dado ha tante facce quanti sono i suoi numeri", () => {
  for (const [sides, corners] of [
    [4, 3],
    [6, 4],
    [8, 3],
    [10, 4],
    [12, 5],
    [20, 3],
  ]) {
    const { faces } = solid(sides);
    expect(faces).toHaveLength(sides);
    expect(new Set(faces.map((face) => face.length))).toEqual(
      new Set([corners]),
    );
  }
  expect(solid(100)).toBe(solid(10));
});
