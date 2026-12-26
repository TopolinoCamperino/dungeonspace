import {
  cut,
  type Frame,
  type Prepared,
} from "../../packages/domain/library-map";
import { loadArtwork } from "./static-catalog";

async function decode(path: string) {
  return createImageBitmap(
    new Blob([await loadArtwork(path)], { type: "image/webp" }),
  );
}

export async function measure(path: string) {
  const bitmap = await decode(path);
  const { width, height } = bitmap;
  bitmap.close();
  return { width, height };
}

async function draw(path: string, frame: Frame) {
  const bitmap = await decode(path);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Memoria insufficiente");
    ctx.imageSmoothingQuality = "high";
    const { x, y, w, h } = cut(frame, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, x, y, w, h, 0, 0, frame.width, frame.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.92),
    );
    if (!blob) throw Error("Immagine non disponibile");
    return URL.createObjectURL(blob);
  } finally {
    bitmap.close();
  }
}

// The table asks for the same picture every few seconds.
const drawn = new Map<string, Promise<string>>();
export function picture(map: Prepared, version: "dm" | "player") {
  const { x, y, w, h, width, height } = map;
  const key = JSON.stringify([map[version], x, y, w, h, width, height]);
  let result = drawn.get(key);
  if (!result) {
    result = draw(map[version], map);
    drawn.set(key, result);
    result.catch(() => drawn.delete(key));
  }
  return result;
}

/** Images of the database are PNG, or JPEG when a large map was shared. */
export const inline = (raw: string) =>
  "data:image/" + (raw.startsWith("/9j/") ? "jpeg" : "png") + ";base64," + raw;

const limit = 2796200; // base64 characters in 2 MiB
/** The picture for a player, in the best quality that the database accepts. */
export function shareable(canvas: HTMLCanvasElement) {
  const encode = (from: HTMLCanvasElement, type: string, quality?: number) =>
    from.toDataURL(type, quality).split(",")[1];
  const png = encode(canvas, "image/png");
  if (png.length <= limit) return png;
  for (let ratio = 1; ratio > 0.2; ratio *= 0.75) {
    const small = document.createElement("canvas");
    small.width = Math.round(canvas.width * ratio);
    small.height = Math.round(canvas.height * ratio);
    const ctx = small.getContext("2d");
    if (!ctx) break;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, small.width, small.height);
    for (const quality of [0.9, 0.8, 0.7]) {
      const jpeg = encode(small, "image/jpeg", quality);
      if (jpeg.length <= limit) return jpeg;
    }
  }
  throw Error("Immagine troppo grande");
}
