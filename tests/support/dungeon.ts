/**
 * Two rooms drawn like those of the manuals: squares only on the floor, a
 * thick outline, a white door between them, a table and a compass outside.
 */
export function dungeon(ink = [12, 10, 14], step = 60) {
  const width = step * 16,
    height = step * 10;
  const data = new Uint8ClampedArray(width * height * 4);
  const fill = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number[],
  ) => {
    for (let y = Math.round(y0 * step); y < Math.round(y1 * step); y++)
      for (let x = Math.round(x0 * step); x < Math.round(x1 * step); x++)
        data.set([...color, 255], (y * width + x) * 4);
  };
  fill(0, 0, 16, 10, [150, 140, 128]);
  const rooms = [
    [2, 2, 8, 8],
    [8, 3, 14, 7],
  ];
  const half = 0.07;
  for (const [x0, y0, x1, y1] of rooms) {
    fill(x0 - half, y0 - half, x1 + half, y1 + half, ink);
    fill(x0 + half, y0 + half, x1 - half, y1 - half, [226, 216, 198]);
    for (let x = x0 + 1; x < x1; x++)
      fill(x - 0.015, y0 + half, x + 0.015, y1 - half, [150, 142, 130]);
    for (let y = y0 + 1; y < y1; y++)
      fill(x0 + half, y - 0.015, x1 - half, y + 0.015, [150, 142, 130]);
  }
  // The wall between the rooms, and its door.
  fill(8 - half, 2, 8 + half, 8, ink);
  fill(8 - 0.17, 4.47, 8 + 0.17, 5.53, [12, 10, 14]);
  fill(8 - 0.09, 4.55, 8 + 0.09, 5.45, [250, 250, 250]);
  // A thin table inside, thick ink outside with no squares around.
  fill(4, 4, 5.2, 4.03, ink);
  fill(4, 4.8, 5.2, 4.83, ink);
  fill(14.95, 8.2, 15.05, 9.4, ink);
  fill(14.4, 8.75, 15.6, 8.85, ink);
  return { width, height, data, step };
}
