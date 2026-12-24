import fs from "node:fs";
import { hashes } from "./beta-books.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };
import { download } from "./download.mjs";
import { collect } from "./library-files.mjs";
import {
  copy,
  mirror,
  openCopy,
  pin,
  root,
  sha256 as digest,
} from "./library-store.mjs";

// The bucket already has everything unless the manuals are being updated.
const update = process.argv.includes("--update");
if (!update && openCopy()) {
  console.log("Copia dei manuali verificata, 5etools non serve");
  process.exit();
}
console.log("Creo la copia dei manuali da 5etools, circa 2 GB");

// The revised DMG explicitly reuses artwork from the older deck.
const extra = new Set();
const texts = await collect("src");
for (const f of texts) {
  if (!/\/(cards|decks)\.json$/.test(f.path)) continue;
  const data = JSON.parse(fs.readFileSync(root + f.sha));
  for (const item of [...(data.card ?? []), ...(data.deck ?? [])]) {
    if (item.source !== "XDMG") continue;
    for (const match of JSON.stringify(item).matchAll(
      /"path":"(decks\/[^"]+\.webp)"/g,
    ))
      extra.add(match[1]);
  }
}
const files = await collect("img");
const shared = (await collect("img", extra)).filter(
  (f) => !files.some((x) => x.path === f.path),
);
const locations = new Map(),
  assets = {};
let parts = [],
  length = 0;
function flush() {
  if (!length) return;
  const bytes = Buffer.concat(parts.map((p) => p.bytes));
  const hash = digest(bytes);
  fs.writeFileSync(root + hash + ".bin", bytes);
  for (const { location } of parts) location[0] = hash;
  parts = [];
  length = 0;
}
for (const { path, sha, size } of [...files, ...shared]) {
  if (path === shared[0]?.path) flush();
  if (!locations.has(sha)) {
    if (length + size > 40 * 1024 * 1024) flush();
    const bytes = fs.readFileSync(root + sha);
    const location = ["", length, size, digest(bytes)];
    parts.push({ bytes, location });
    locations.set(sha, location);
    length += size;
  }
  assets[path] = locations.get(sha);
}
flush();
const contents = {};
for (const { path, sha } of texts)
  contents[path] = fs.readFileSync(root + sha, "utf8");
for (const [path, hash] of Object.entries({ ...hashes, ...fluff }))
  contents["data/" + path] ??= String(
    await download(
      mirror("src", pin.texts, "data/" + path),
      (bytes) => digest(bytes) === hash,
    ),
  );
const bytes = Buffer.from(
  JSON.stringify({
    // The order of this list decides the entries of the index.
    library: texts.map((f) => f.path),
    files: contents,
    assets,
  }),
);
const sha256 = digest(bytes);
fs.writeFileSync(copy, bytes);
if (update)
  fs.writeFileSync(
    "scripts/library-source.json",
    JSON.stringify({ ...pin, sha256 }, null, 2) + "\n",
  );
else if (sha256 !== pin.sha256)
  throw Error(
    "La copia non coincide con scripts/library-source.json: " + sha256,
  );
console.log(
  Object.keys(assets).length,
  locations.size,
  "risorse e file distinti",
);
