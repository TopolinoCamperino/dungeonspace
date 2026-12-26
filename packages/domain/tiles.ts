/** How the squares of a map are grouped. The database counts the same way. */
export type FogGrid = { unit: number; cols: number; rows: number };

/** What is discovered: one bit for each tile, written in hexadecimal. */
export const has = (mask: string, tile: number) =>
  ((parseInt(mask.slice((tile >> 3) * 2, (tile >> 3) * 2 + 2), 16) || 0) >>
    (tile & 7)) &
  1;

/** The tiles that touch a rectangle between two squares. */
export function within(
  { unit, cols, rows }: FogGrid,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const range = (from: number, to: number, most: number) => {
    const first = Math.max(0, Math.floor(Math.min(from, to) / unit));
    const last = Math.min(most - 1, Math.floor(Math.max(from, to) / unit));
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  };
  const across = range(a.x, b.x, cols);
  return range(a.y, b.y, rows).flatMap((y) => across.map((x) => y * cols + x));
}

/** Where a tile lies on the picture, in whole pixels: neighbours never overlap. */
export function place(
  { unit, cols }: FogGrid,
  tile: number,
  step: number,
  width: number,
  height: number,
) {
  const edge = (n: number, most: number) =>
    Math.min(most, Math.round(n * unit * step));
  const column = tile % cols,
    row = Math.floor(tile / cols);
  const x = edge(column, width),
    y = edge(row, height);
  return {
    x,
    y,
    w: edge(column + 1, width) - x,
    h: edge(row + 1, height) - y,
  };
}

/** Which cut this is (16 bytes), how many tiles, where each one ends, the tiles. */
export function pack(key: string, tiles: Uint8Array[]) {
  const start = 20 + tiles.length * 4;
  const file = new Uint8Array(
    tiles.reduce((size, tile) => size + tile.length, start),
  );
  const view = new DataView(file.buffer);
  key
    .replaceAll("-", "")
    .match(/../g)!
    .forEach((byte, i) => (file[i] = parseInt(byte, 16)));
  view.setUint32(16, tiles.length);
  let end = start;
  tiles.forEach((tile, i) => {
    file.set(tile, end);
    end += tile.length;
    view.setUint32(20 + i * 4, end);
  });
  return file;
}

/** Empty where the tile was not given. */
export function unpack(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const count = view.getUint32(16);
  let from = 20 + count * 4;
  return Array.from({ length: count }, (_, i) => {
    const to = view.getUint32(20 + i * 4);
    const tile = new Uint8Array(buffer, from, to - from);
    from = to;
    return tile;
  });
}
