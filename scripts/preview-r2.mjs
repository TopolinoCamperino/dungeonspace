import { openCopy } from "./library-store.mjs";
import { verifyIndex } from "../packages/domain/preview-index.ts";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { digest } from "./srd-projection.mjs";
import { mapIndex } from "./library-maps.mjs";

export async function pack(index, file, resolveDetail) {
  const selected = new Map();
  async function take(path, type, i) {
    const src = await file(path);
    if (!selected.has(path)) selected.set(path, {});
    const target = selected.get(path);
    if (type === "chapter") {
      target.bookData ??= [{ source: src.bookData[0].source, data: [] }];
      target.bookData[0].data[i] = src.bookData[0].data[i];
    } else (target[type] ??= [])[i] = src[type][i];
  }
  for (const row of index.rows) {
    assert(["XPHB", "XDMG", "XMM"].includes(row.source));
    await take(row.path, row.category, row.index);
    for (const ref of row.lore ?? []) await take(ref.path, ref.type, ref.index);
  }
  mkdirSync(".local/books", { recursive: true });
  const assets = openCopy().assets;
  const { extend } = await import("./library-index.mjs");
  const original = index.rows.slice();
  await extend(index, selected, assets);
  const packs = {},
    projected = new Map();
  let batch = {},
    size = 0;
  function flush() {
    const bytes = Buffer.from(JSON.stringify(batch));
    const hash = digest(bytes);
    writeFileSync(".local/books/" + hash + ".json", bytes);
    for (const [path, data] of Object.entries(JSON.parse(bytes))) {
      packs[path] = hash;
      projected.set(path, data);
    }
    batch = {};
    size = 0;
  }
  for (const [path, data] of selected) {
    const length = Buffer.byteLength(JSON.stringify(data));
    if (size && size + length > 512 * 1024) flush();
    batch[path] = data;
    size += length;
  }
  if (size) flush();
  for (const row of original) {
    assert.deepEqual(
      await resolveDetail(index, row.entry, async (path) =>
        projected.get(path),
      ),
      await resolveDetail(index, row.entry, file),
      row.entry,
    );
  }
  assert.equal(Object.keys(assets).length, 4484);
  const url = process.env.VITE_SUPABASE_URL,
    key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  assert(
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
      /^sb_publishable_[\w-]+$/.test(key),
  );
  const ids = [...new Set(Object.values(packs))];
  const config = JSON.stringify({ url, key, ids, assets });
  const worker = readFileSync("scripts/books-worker.mjs", "utf8");
  writeFileSync(
    "dist/_worker.js",
    worker + "\nexport default books(" + config + ");\n",
  );
  writeFileSync(
    "dist/_routes.json",
    JSON.stringify({
      version: 1,
      include: ["/catalog-data/*", "/campaign-maps/*"],
      exclude: [],
    }),
  );
  index.maps = mapIndex(openCopy().files, assets);
  assert.equal(index.maps.length, 249);
  assert.equal(index.maps.filter((map) => map.player).length, 235);
  index.mediaVersion = digest(Buffer.from(JSON.stringify(assets)));
  verifyIndex({ ...index, packs });
  writeFileSync("dist/catalog.json", JSON.stringify({ ...index, packs }));
  console.log(ids.length, "pacchetti R2 equivalenti agli originali");
  return projected;
}
