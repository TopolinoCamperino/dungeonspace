import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { download } from "./download.mjs";

// The pinned copy: original texts and the map of the images, in one object.
export const pin = JSON.parse(
  readFileSync(new URL("./library-source.json", import.meta.url)),
);
export const root = ".local/library/";
/** The archives of the images that the browser test opens. */
export function sampleArchives(assets) {
  const paths = [
    "bestiary/tokens/XMM/Wolf.webp",
    // The first page of the first gallery.
    "backgrounds/AU/Agent of the Ninth Quill.webp",
  ];
  return new Set(
    paths.map((path) => {
      if (!assets[path]) throw Error("Campione assente dall’indice: " + path);
      return assets[path][0];
    }),
  );
}
export const copy = root + "source.json";
export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
export const mirror = (repo, sha, path) =>
  "https://raw.githubusercontent.com/5etools-mirror-3/5etools-" +
  repo +
  "/" +
  sha +
  "/" +
  path.split("/").map(encodeURIComponent).join("/");

let current;
/** The local copy, or undefined if it is missing or not the pinned one. */
export function openCopy() {
  if (current || !existsSync(copy)) return current;
  const bytes = readFileSync(copy);
  if (sha256(bytes) !== pin.sha256) return;
  return (current = JSON.parse(bytes));
}

/** An original text under data/. Without a copy it comes from the mirror. */
export async function readText(path) {
  const text = openCopy()?.files["data/" + path];
  if (text !== undefined) return Buffer.from(text);
  return download(mirror("src", pin.texts, "data/" + path), () => true);
}
