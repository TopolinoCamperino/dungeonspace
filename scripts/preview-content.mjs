import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { alias } from "./preview-pages.mjs";
import { digest } from "./srd-projection.mjs";

// Same immutable content, possibly a different search index. Read through the
// existing client API. Never send the session to redirects or catalog URLs.
export async function verifyPublishedContent(
  { ids, assets, mediaVersion },
  session,
  request = fetch,
) {
  async function get(path, authenticated = false) {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await request(alias + path, {
          headers: authenticated
            ? { Authorization: "Bearer " + session }
            : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(60000),
        });
        if (response.status < 500 || attempt === 2) return response;
        await response.body?.cancel();
      } catch (error) {
        if (attempt === 2) throw error;
      }
      await sleep(1000 * (attempt + 1));
    }
  }
  const index = await get("/catalog.json");
  assert.equal(index.status, 200, "Indice preview non disponibile");
  const live = await index.json();
  const published = new Set(Object.values(live.packs ?? {}));
  if (
    live.mediaVersion !== mediaVersion ||
    !ids.every((id) => published.has(id))
  )
    return false;

  async function read(path, expected) {
    const res = await get("/catalog-data/" + path, true);
    assert.equal(res.status, 200, "Lettura preview HTTP " + res.status);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(
      digest(bytes),
      expected,
      "Contenuto remoto diverso dalla build",
    );
    return bytes;
  }
  for (const id of ids) await read(id, id);
  const archives = new Map();
  for (const [name, [hash, offset, size, expected]] of Object.entries(assets)) {
    if (!archives.has(hash)) archives.set(hash, new Map());
    archives.get(hash).set(offset, { name, offset, size, expected });
  }
  let count = 0;
  for (const [hash, entries] of archives) {
    const slices = [...entries.values()].sort((a, b) => a.offset - b.offset);
    const parts = [];
    for (let i = 0; i < slices.length; i += 3) {
      const batch = await Promise.all(
        slices.slice(i, i + 3).map(async (s) => {
          const bytes = await read(
            "media/" + encodeURIComponent(s.name),
            s.expected,
          );
          assert.equal(bytes.length, s.size);
          return bytes;
        }),
      );
      parts.push(...batch);
    }
    assert.equal(
      digest(Buffer.concat(parts)),
      hash,
      "Archivio remoto diverso dalla build",
    );
    console.log("Archivi verificati tramite preview", ++count, archives.size);
  }
  return true;
}
