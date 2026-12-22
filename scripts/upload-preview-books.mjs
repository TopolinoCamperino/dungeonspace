import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { digest } from "./srd-projection.mjs";

const { packs } = JSON.parse(readFileSync("dist/catalog.json", "utf8"));
const hashes = new Set(Object.values(packs));
assert(hashes.size);
for (const hash of hashes) {
  assert(/^[a-f0-9]{64}$/.test(hash));
  const path = ".local/books/" + hash + ".json";
  assert.equal(digest(readFileSync(path)), hash);
  const object = "dungeonspace-preview/catalog/" + hash + ".json";
  const run = (action, ...flags) =>
    execFileSync(
      process.execPath,
      [process.argv[2], "r2", "object", action, object, "--remote", ...flags],
      { maxBuffer: 16 * 1024 * 1024 },
    );
  let bytes;
  try {
    bytes = run("get","--pipe");
  } catch (error) {
    if (!/does not exist|not found|NoSuchKey|404/i.test(String(error.stderr))) throw error;
    run("put", "--file", path, "--content-type", "application/json");
    bytes = run("get","--pipe");
  }
  assert.equal(digest(bytes), hash);
  console.log(hash.slice(0, 10), bytes.length);
}
