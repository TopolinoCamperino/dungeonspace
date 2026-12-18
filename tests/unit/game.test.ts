import { test, expect } from "vitest";
import { initial, apply, command } from "../../packages/domain/game";
const move = { type: "move", x: 6, y: 4 } as const;
test("attraversamento e porta", () => {
  const g = initial();
  expect(() => apply(g, "player", move)).toThrow("chiusa");
  expect(
    apply(apply(g, "dm", { type: "door" }), "player", move).tokens[0].x,
  ).toBe(6);
  expect(g.tokens[0].x).toBe(5);
});
test("parete, occupazione, salto e limiti", () => {
  const g = apply(initial(), "dm", { type: "door" });
  for (const x of [7, -1, 12, 5.5, NaN])
    expect(() => apply(g, "player", { ...move, x })).toThrow();
  g.tokens[0].y = 3;
  expect(() => apply(g, "player", { ...move, y: 3 })).toThrow("muro");
  g.tokens[1] = { x: 4, y: 3 };
  expect(() => apply(g, "player", { ...move, x: 4, y: 3 })).toThrow("occupata");
});
test("permessi, round e concorrenza", () => {
  const g = initial();
  for (const type of ["door", "turn", "reset"] as const)
    expect(() => apply(g, "player", { type })).toThrow();
  const next = command(g, "dm", 0, { type: "turn" });
  expect(() => command(next, "dm", 0, { type: "turn" })).toThrow("aggiornata");
  expect(() => apply(next, "player", move)).toThrow("consentita");
  expect(apply(next, "dm", { type: "turn" }).round).toBe(2);
});
