import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { verifyArtifacts } from "./preview-artifacts.mjs";

export const site = "https://dungeonspace.pages.dev";

// Anonymous checks only. HEAD proves that the worker can reach every R2 object.
export async function verifyRelease(
  { bytes, entry, ids, assets },
  sha,
  request = fetch,
) {
  const get = (path, method = "GET") =>
    request(site + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
  for (const [path, name] of [
    ["/access", "index.html"],
    ["/" + entry, entry],
    ["/catalog.json", "catalog.json"],
  ]) {
    const res = await get(path + "?release=" + sha);
    assert.equal(res.status, 200, path + " HTTP " + res.status);
    assert(
      bytes(name).equals(Buffer.from(await res.arrayBuffer())),
      name + " diverso dalla build",
    );
  }
  // One media file for each archive is enough to find a missing archive.
  const media = new Map(
    Object.entries(assets).map(([name, [archive]]) => [archive, name]),
  );
  const paths = [
    ...ids,
    ...[...media.values()].map((name) => "media/" + encodeURIComponent(name)),
  ];
  for (const path of paths) {
    const { status } = await get("/catalog-data/" + path, "HEAD");
    assert.equal(status, 200, "Manuale assente " + path + " HTTP " + status);
  }
  for (const path of [ids[0], paths.at(-1)]) {
    const { status } = await get("/catalog-data/" + path);
    assert.equal(status, 401, "Lettura anonima HTTP " + status);
  }
}

if (import.meta.main) {
  const mode = process.argv[2];
  assert(["--local", "--live"].includes(mode), "Usare --local o --live");
  const sha = process.env.GITHUB_SHA;
  const build = verifyArtifacts(sha, process.env);
  if (mode === "--live")
    for (let attempt = 1; ; attempt++) {
      try {
        await verifyRelease(build, sha);
        console.log("Produzione allineata alla build", site + "/access", sha);
        break;
      } catch (error) {
        if (attempt >= 15) throw error;
        await sleep(8000);
      }
    }
}
