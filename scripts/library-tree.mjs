import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

export async function libraryTree(repo, sha, request = fetch) {
  const base =
    "https://api.github.com/repos/5etools-mirror-3/5etools-" +
    repo +
    "/git/trees/";
  // Anonymous calls share a small hourly quota with every job on the same IP.
  const token = process.env.GH_TOKEN;
  const headers = token ? { Authorization: "Bearer " + token } : {};
  async function load(id, recursive) {
    assert(/^[a-f0-9]{40}$/.test(id));
    const r = await request(base + id + (recursive ? "?recursive=1" : ""), {
      headers,
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) throw Error("Indice " + repo + " HTTP " + r.status);
    const data = await r.json();
    assert.equal(data.sha, id, "SHA indice non verificato");
    assert(Array.isArray(data.tree), "Indice non valido");
    return data;
  }
  // The full response can time out. Expand the pinned root in Git tree
  // order so archive offsets and content hashes stay deterministic.
  try {
    const full = await load(sha, true);
    if (full.truncated === false) return full;
  } catch (error) {
    if (error.name === "AssertionError") throw error;
    console.warn("Indice completo non disponibile", repo, error.message);
  }
  const root = await load(sha, false);
  assert.equal(root.truncated, false);
  const tree = [];
  for (const entry of root.tree) {
    tree.push(entry);
    if (entry.type !== "tree") continue;
    for (let attempt = 0; ; attempt++) {
      try {
        const sub = await load(entry.sha, true);
        assert.equal(sub.truncated, false);
        for (const child of sub.tree)
          tree.push({ ...child, path: entry.path + "/" + child.path });
        break;
      } catch (error) {
        if (attempt >= 2 || error.name === "AssertionError") throw error;
        await sleep(1000 * (attempt + 1));
      }
    }
  }
  return { ...root, tree };
}
