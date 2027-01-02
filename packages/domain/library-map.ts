/** A map of the manuals, as the build lists it. */
export type LibraryMap = {
  source: string;
  title: string;
  chapter: string;
  dm: string;
  player?: string;
  thumb?: string;
  /** Side of a square, then the first crossing, in pixels of the image. */
  grid?: [number, number, number];
};

/** The part of an image in use, and the size it is played at. */
export type Frame = {
  x: number;
  y: number;
  w: number;
  h: number;
  width: number;
  height: number;
};
/** A map prepared for the table. Both images stay in the library. */
export type Prepared = Frame & { dm: string; player: string; thumb?: string };
/** A map prepared for the table, as the database lists it. */
export type MapRow = { id: string; title: string; library: Prepared };
/** A map of the account. An old one has its picture in the database. */
export type AtlasRow = {
  id: string;
  title: string;
  library: Prepared | null;
  /** It has its walls, or is good as it is: the campaigns can use it. */
  edited: boolean;
  /** How many campaigns have already used it. */
  campaigns: number;
};
const side = 4096,
  area = 8388608;

/** The size at which a picture is kept: as large as the table can show it. */
export function reduced(width: number, height: number) {
  const ratio = Math.min(
    1,
    side / width,
    side / height,
    Math.sqrt(area / (width * height)),
  );
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
  };
}

/** Battle maps often say their squares in the name, like "Crypt 30x20". */
export function guessSquares(name: string, width: number, height: number) {
  for (const [, across, down] of name.matchAll(
    /(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/gi,
  )) {
    const [a, b] = [Number(across), Number(down)];
    if (
      a > 1 &&
      a <= 200 &&
      width / a >= 10 &&
      b > 1 &&
      Math.abs((width / height) * (b / a) - 1) < 0.03
    )
      return a;
  }
}

/** Squares counted by eye: how many across, and where the first one starts. */
export function squares(
  width: number,
  height: number,
  across: number,
  left: number,
  top: number,
) {
  const size = width / across;
  return frame(width, height, [size, left * size, top * size]);
}

/** The table counts squares from the corner: cut what comes before the first. */
export function frame(
  width: number,
  height: number,
  grid?: LibraryMap["grid"],
): Frame & { step: number } {
  const [size, left, top] = grid ?? [0, 0, 0];
  const x = size && ((left % size) + size) % size,
    y = size && ((top % size) + size) % size;
  const w = width - x,
    h = height - y;
  const ratio = Math.min(1, side / w, side / h, Math.sqrt(area / (w * h)));
  const across = Math.max(1, Math.floor(w * ratio)),
    down = Math.max(1, Math.floor(h * ratio));
  return {
    x,
    y,
    w: across / ratio,
    h: down / ratio,
    width: across,
    height: down,
    step: size ? size * ratio : Math.max(1, across / 40),
  };
}

/** The same part on the other version, which may have another resolution. */
export function cut(f: Frame, width: number, height: number) {
  const scale = (whole: number, used: number) => {
    const k = whole / used;
    return Math.abs(k - 1) < 0.005 ? 1 : k;
  };
  const kx = scale(width, f.x + f.w),
    ky = scale(height, f.y + f.h);
  return { x: f.x * kx, y: f.y * ky, w: f.w * kx, h: f.h * ky };
}
