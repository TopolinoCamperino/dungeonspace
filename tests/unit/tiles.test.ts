import { expect, test } from "vitest";
import { has, pack, place, unpack, within } from "../../packages/domain/tiles";
// @ts-expect-error The worker is plain JavaScript.
import { discovered } from "../../scripts/books-worker.mjs";

const grid = { unit: 1, cols: 3, rows: 2 };
const key = "0f0e0d0c-0b0a-0908-0706-050403020100";

test("i riquadri coprono l’immagine senza lasciare vuoti", () => {
  const all = Array.from({ length: 6 }, (_, i) =>
    place(grid, i, 33.4, 100, 60),
  );
  expect(all[0]).toEqual({ x: 0, y: 0, w: 33, h: 33 });
  expect(all[5]).toEqual({ x: 67, y: 33, w: 33, h: 27 });
  expect(all.reduce((area, { w, h }) => area + w * h, 0)).toBe(6000);
  expect(within(grid, { x: 2, y: 5 }, { x: 1, y: 0 })).toEqual([1, 2, 4, 5]);
  expect(
    within({ unit: 2, cols: 3, rows: 2 }, { x: 3, y: 1 }, { x: 4, y: 1 }),
  ).toEqual([1, 2]);
});

test("un giocatore riceve solo i riquadri scoperti che non ha già", () => {
  const tiles = ["aa", "b", "ccc", "", "d", "ee"].map((text) =>
    new TextEncoder().encode(text),
  );
  const file = pack(key, tiles);
  const read = (given: Uint8Array<ArrayBuffer>) =>
    unpack(given.buffer).map((tile) => new TextDecoder().decode(tile));
  expect(read(file)).toEqual(["aa", "b", "ccc", "", "d", "ee"]);
  // Tiles 0, 2 and 5: the first bit is the smallest, as in the database.
  expect([0, 1, 2, 3, 4, 5, 9].map((i) => has("25", i))).toEqual([
    1, 0, 1, 0, 0, 1, 0,
  ]);
  const given = discovered(file, key, "25", "04");
  expect(read(given)).toEqual(["aa", "", "", "", "", "ee"]);
  expect(new TextDecoder().decode(given)).not.toMatch(/ccc|b|d$/);
  // A cut made for another grid, or a broken file, gives nothing.
  expect(discovered(file, key.replace("0f", "1f"), "ff", "")).toBeNull();
  expect(discovered(file.subarray(0, 30), key, "ff", "")).toBeNull();
  expect(discovered(new Uint8Array(3), key, "ff", "")).toBeNull();
});
