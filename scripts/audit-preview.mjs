import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { digest } from "./srd-projection.mjs";
import { revision, hashes } from "./beta-books.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };

const index = JSON.parse(readFileSync(".local/catalog-base.json", "utf8"));
assert.equal(index.revision, revision);
assert.deepEqual(index.hashes, { ...hashes, ...fluff });
const files = new Map();
async function file(path) {
  if (!Object.hasOwn(index.hashes, path))
    throw Error("Percorso non indicizzato");
  if (!files.has(path)) {
    const response = await fetch(
      "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/" +
        revision +
        "/data/" +
        path,
      { redirect: "error", signal: AbortSignal.timeout(60000) },
    );
    assert(response.ok, path + " HTTP " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(digest(bytes), index.hashes[path], path);
    files.set(path, JSON.parse(bytes));
  }
  return files.get(path);
}
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  esbuild: { jsx: "automatic" },
});
try {
  const { resolveDetail } = await server.ssrLoadModule(
    "/apps/web/static-catalog.ts",
  );
  const { Reading } = await server.ssrLoadModule(
    "/apps/web/catalog-detail.tsx",
  );
  const errors = [],
    categories = new Set();
  for (const row of index.rows) {
    const data = await resolveDetail(index, row.entry, file);
    assert.equal(
      row.category === "chapter"
        ? (await file(row.path)).bookData[0].source
        : (data.record.source ?? data.record.inherits?.source),
      row.source,
      row.entry,
    );
    const html = renderToStaticMarkup(createElement(Reading, { data })).split(
      "<summary>Dati originali",
    )[0];
    const text = html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const problem = text.match(
      /\{[@#={]|\[object Object\]|\b(?:undefined|NaN|refOptionalfeature)\b|\|(?:XPHB|XDMG|XMM)\b/i,
    );
    if (!text || problem)
      errors.push([
        row.entry,
        problem
          ? text.slice(Math.max(0, problem.index - 14), problem.index + 25)
          : "vuoto",
      ]);
    if (data.record.table) {
      const results = [
        ...html.matchAll(/<tr><td>.*?<\/td><td>(.*?)<\/td><\/tr>/gs),
      ];
      assert.equal(results.length, data.record.table.length, row.entry);
      assert(
        results.every((m) => m[1].replace(/<[^>]+>/g, "").trim()),
        row.entry,
      );
    }
    if (row.category === "monster") {
      for (const key of ["CA", "PF", "Caratteristiche"])
        assert(html.includes("<dt>" + key + "</dt>"), row.entry);
      for (const [field, title] of [
        ["action", "Azioni"],
        ["reaction", "Reazioni"],
        ["legendary", "Azioni leggendarie"],
        ["spellcasting", "Incantesimi"],
      ])
        if (data.record[field]?.length)
          assert(html.includes("<h4>" + title + "</h4>"), row.entry);
    }
    categories.add(row.category);
  }
  console.log(
    index.rows.length,
    "voci",
    categories.size,
    "categorie",
    errors.length,
    "anomalie",
    errors.slice(0, 14),
  );
  assert.equal(categories.size, 45);
  assert.equal(index.rows.length, 3450);
  assert.equal(errors.length, 0);
  if (process.argv.includes("--r2")) {
    const { pack } = await import("./preview-r2.mjs");
    const projected = await pack(index, file, resolveDetail);
    assert.equal(index.rows.length, 4849);
    assert.equal(new Set(index.rows.map((row) => row.category)).size, 48);
    for (const row of index.rows) {
      const data = await resolveDetail(index, row.entry, async (path) =>
        projected.get(path),
      );
      const text = renderToStaticMarkup(createElement(Reading, { data }))
        .split("<summary>Dati originali")[0]
        .replace(/<[^>]+>/g, " ")
        .trim();
      assert(
        text && !/\{[@#={]|\[object Object\]|\b(?:undefined|NaN)\b/.test(text),
        row.entry,
      );
    }
    console.log("Verificate tutte le voci R2", index.rows.length);
  }
} finally {
  await server.close();
}
