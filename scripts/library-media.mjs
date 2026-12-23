import fs from "node:fs";
import { collect, root } from "./library-files.mjs";
import { digest } from "./srd-projection.mjs";

// The revised DMG explicitly reuses artwork from the older deck.
const extra = new Set();
for (const f of await collect("src")) {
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
fs.writeFileSync(root + "assets.json", JSON.stringify(assets));
console.log(
  Object.keys(assets).length,
  locations.size,
  "risorse e file distinti",
);
