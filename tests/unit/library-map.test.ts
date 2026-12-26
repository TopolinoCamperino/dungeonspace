import { expect, test } from "vitest";
import {
  cut,
  frame,
  guessSquares,
  reduced,
  squares,
} from "../../packages/domain/library-map";
import {
  included,
  core,
  manuals,
  optional,
} from "../../packages/domain/manuals";

test("la prima casella intera parte dall’angolo", () => {
  expect(frame(250, 130, [20, 10, -10])).toEqual({
    x: 10,
    y: 10,
    w: 240,
    h: 120,
    width: 240,
    height: 120,
    step: 20,
  });
  // Without a known grid nothing is cut.
  expect(frame(800, 600)).toMatchObject({ x: 0, y: 0, width: 800, step: 20 });
});

test("una mappa enorme rientra nei limiti e la griglia la segue", () => {
  const f = frame(8192, 5755, [100, 0, 0]);
  expect(Math.max(f.width, f.height)).toBeLessThanOrEqual(4096);
  expect(f.width * f.height).toBeLessThanOrEqual(8388608);
  expect(f.step / 100).toBeCloseTo(f.width / f.w, 6);
  expect(f.x + f.w).toBeLessThanOrEqual(8192.001);
});

test("la versione giocatori mostra la stessa parte anche a un’altra misura", () => {
  const f = frame(2550, 1704);
  expect(cut(f, 2550, 1704)).toMatchObject({ x: 0, w: f.w, h: f.h });
  expect(cut(f, 6000, 4215).w).toBeCloseTo(6000, 0);
  // One pixel of difference between the two files is not another scale.
  const same = frame(4096, 2650);
  expect(cut(same, 4096, 2649).h).toBe(same.h);
});

test("ogni manuale si sceglie una volta, i tre di base sempre", () => {
  const all = [...core, ...optional.flatMap((group) => group.books)];
  expect(all.toSorted()).toEqual(Object.keys(manuals).toSorted());
  expect(included("DrDe-SD", ["XPHB", "DrDe"])).toBe(true);
  expect(included("VEoR", core)).toBe(false);
  expect(included("VEoR", null)).toBe(true);
});

test("le caselle scritte nel nome del file contano solo se tornano con le proporzioni", () => {
  expect(guessSquares("Cripta 30x20.png", 3000, 2000)).toBe(30);
  expect(guessSquares("cripta_[22 × 17]_300dpi.jpg", 2200, 1700)).toBe(22);
  expect(guessSquares("Cripta 30x20.png", 2000, 2000)).toBeUndefined();
  expect(guessSquares("mappa-1920x1080.png", 1920, 1080)).toBeUndefined();
  expect(guessSquares("mappa 800x600.png", 800, 600)).toBeUndefined();
});

test("la griglia regolata a occhio parte dalla prima casella intera", () => {
  expect(squares(250, 130, 12.5, 0.5, 0.5)).toEqual({
    x: 10,
    y: 10,
    w: 240,
    h: 120,
    width: 240,
    height: 120,
    step: 20,
  });
  expect(reduced(8000, 8000)).toEqual({ width: 2896, height: 2896 });
  expect(reduced(800, 600)).toEqual({ width: 800, height: 600 });
});
