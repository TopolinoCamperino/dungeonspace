import { source } from "./library-files.mjs";

const core = ["XPHB", "XDMG", "XMM"];
const stem = (path) =>
  path.replace(/\/[\d.]+-([^/]+)$/, "/$1").replace("-player", "");
const words = (path) =>
  path
    .split("/")
    .pop()
    .replace(/^\d+-map-[\d.]+-|\.\w+$/g, "")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

function* pictures(value, near) {
  if (Array.isArray(value)) for (const v of value) yield* pictures(v, near);
  else if (value && typeof value === "object") {
    if (value.type === "image" && value.imageType?.startsWith("map"))
      yield { ...value, near };
    const name = typeof value.name === "string" ? value.name : near;
    for (const v of Object.values(value)) yield* pictures(v, name);
  }
}

/** Side of a square and first crossing, in pixels of the image. */
function squares(grid) {
  if (grid?.type !== "square" || !(grid.size > 0)) return;
  // The source measures them on a picture enlarged by this factor.
  const k = grid.scale || 1;
  return [grid.size / k, (grid.offsetX ?? 0) / k, (grid.offsetY ?? 0) / k];
}

/** Every map of the manuals, in reading order, with its version for players. */
export function mapIndex(texts, assets) {
  const maps = [],
    used = new Set();
  const titles = Object.fromEntries(
    ["adventure", "book"].flatMap((kind) =>
      (JSON.parse(texts["data/" + kind + "s.json"] ?? "{}")[kind] ?? []).map(
        (b) => [b.id.toLowerCase(), b.name],
      ),
    ),
  );
  for (const path of Object.keys(texts)) {
    const id = /^data\/(?:adventure|book)\/\w+?-(.+)\.json$/.exec(path)?.[1];
    if (!id || !(source.test(id) || core.includes(id.toUpperCase()))) continue;
    const data = JSON.parse(texts[path]);
    const text = data.bookData ?? data.adventureData;
    const byId = new Map(),
      byName = new Map();
    for (const chapter of text.flatMap((t) => t.data))
      for (const image of pictures(chapter, chapter.name)) {
        const file = image.href?.path;
        if (!Object.hasOwn(assets, file) || used.has(file)) continue;
        used.add(file);
        const forPlayers =
          image.imageType === "mapPlayer" || /-player\b/.test(file);
        const parent =
          forPlayers &&
          (byId.get(image.mapParent?.id) ?? byName.get(stem(file)));
        if (parent && !parent.player) {
          parent.player = file;
          continue;
        }
        const book = file.split("/")[1];
        const map = {
          source: book,
          title: (image.title ?? image.near ?? words(file))
            .replace(/\{@\w+ ([^|}]+)[^}]*\}/g, "$1")
            .replace(/^(?:Poster )?Map(?::| [\d.]+:?) /, ""),
          chapter: id.includes("-")
            ? titles[id.toLowerCase()].replace(/^[^:]+: /, "")
            : chapter.name,
          dm: file,
          grid: squares(image.grid),
        };
        if (image.id) byId.set(image.id, map);
        byName.set(stem(file), map);
        maps.push(map);
      }
  }
  // Maps whose adventure is published apart from the text of the manual.
  const loose = Object.keys(assets).filter(
    (p) => /\/\d+-map-/.test(p) && !p.includes("/thumbnail/") && !used.has(p),
  );
  for (const dm of loose.filter((p) => !/-player\b/.test(p)))
    maps.push({
      source: dm.split("/")[1],
      title: words(dm),
      chapter: "Altre mappe",
      dm,
      player: loose.find((p) => p !== dm && stem(p) === stem(dm)),
    });
  for (const map of maps) {
    const small = map.dm.replace(/\/([^/]+)$/, "/thumbnail/$1");
    if (Object.hasOwn(assets, small)) map.thumb = small;
  }
  return maps;
}
