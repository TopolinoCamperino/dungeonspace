import { openCopy, root } from "./library-store.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { digest } from "./srd-projection.mjs";
import { verifyIndex } from "../packages/domain/preview-index.ts";

export function verifyArtifacts(sha, env, synthetic = false) {
  assert(/^[a-f0-9]{40}$/.test(sha));
  const bytes = (name) => readFileSync("dist/" + name);
  const json = (name) => JSON.parse(bytes(name));
  const index = json("catalog.json");
  const ids = verifyIndex(index);
  const assets = openCopy().assets;
  assert.equal(Object.keys(assets).length, 4484);
  assert.equal(digest(Buffer.from(JSON.stringify(assets))), index.mediaVersion);
  assert.deepEqual(json("_routes.json"), {
    version: 1,
    include: ["/catalog-data/*", "/campaign-maps/*"],
    exclude: [],
  });
  const worker = bytes("_worker.js").toString();
  const config = JSON.stringify({
    url: env.VITE_SUPABASE_URL,
    key: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    ids,
    assets,
  });
  assert(
    worker ===
      readFileSync("scripts/books-worker.mjs", "utf8") +
        "\nexport default books(" +
        config +
        ");\n",
  );
  for (const hash of ids)
    assert.equal(
      digest(readFileSync(".local/books/" + hash + ".json")),
      hash,
      "Pacchetto JSON danneggiato",
    );
  const media = new Map();
  for (const [hash, offset, size, expected] of Object.values(assets)) {
    assert(/^[a-f0-9]{64}$/.test(hash) && /^[a-f0-9]{64}$/.test(expected));
    assert(
      Number.isSafeInteger(offset) &&
        offset >= 0 &&
        Number.isSafeInteger(size) &&
        size > 0,
    );
    if (!media.has(hash)) media.set(hash, []);
    media.get(hash).push({ offset, size, expected });
  }
  // The archives already in the bucket are not downloaded again: the copy of
  // the manuals pins their hashes, and the upload checks the missing ones.
  for (const [hash, slices] of media) {
    const path = root + hash + ".bin";
    if (!existsSync(path)) continue;
    const bundle = readFileSync(path);
    assert.equal(digest(bundle), hash, "Archivio multimediale danneggiato");
    for (const { offset, size, expected } of slices) {
      assert(offset + size <= bundle.length);
      assert.equal(
        digest(bundle.subarray(offset, offset + size)),
        expected,
        "Risorsa non conforme",
      );
    }
  }
  const files = readdirSync("dist", {
    recursive: true,
    withFileTypes: true,
  }).filter((f) => f.isFile());
  if (!synthetic)
    for (const file of files) {
      const content = readFileSync(file.parentPath + "/" + file.name);
      assert(
        !content.includes("ds-test.supabase.co") &&
          !content.includes("sb_publishable_synthetic_preview_test"),
      );
    }
  if (synthetic) {
    assert.equal(env.VITE_SUPABASE_URL, "https://ds-test.supabase.co");
    assert.equal(
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "sb_publishable_synthetic_preview_test",
    );
  }
  const scripts = files.filter(
    (f) => f.name.endsWith(".js") && f.name !== "_worker.js",
  );
  for (const value of [
    env.VITE_SUPABASE_URL,
    env.VITE_SUPABASE_PUBLISHABLE_KEY,
  ])
    assert(
      scripts.some((f) =>
        readFileSync(f.parentPath + "/" + f.name).includes(value),
      ),
      "Configurazione assente nel client",
    );
  const entry = bytes("index.html")
    .toString()
    .match(/src="\/(assets\/[^"]+\.js)"/)[1];
  const manifest = {
    sha,
    revision: index.revision,
    hashes: Object.fromEntries(
      ["catalog.json", "_routes.json", "_worker.js", "index.html", entry].map(
        (name) => [name, digest(bytes(name))],
      ),
    ),
  };

  console.log(
    "Verificati",
    ids.length,
    "pacchetti,",
    media.size,
    "archivi e",
    Object.keys(assets).length,
    "risorse",
  );
  return {
    bytes,
    entry,
    ids,
    manifest,
    assets,
    mediaVersion: index.mediaVersion,
  };
}
