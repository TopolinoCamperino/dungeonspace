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
export type Prepared = Frame & { dm: string; player: string };

const side = 4096,
  area = 8388608;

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
