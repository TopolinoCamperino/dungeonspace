import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const files = readFileSync(
  new URL("./beta-migrations.txt", import.meta.url),
  "utf8",
)
  .trim()
  .split(/\r?\n/);
assert.deepEqual(readdirSync("supabase/migrations").sort(), files);
const versions = files.map((file) => {
  assert.match(file, /^\d{14}_[a-z0-9_]+\.sql$/);
  return file.slice(0, 14);
});
assert.equal(new Set(versions).size, versions.length);
if (process.argv[2] === "--linked") {
  // The CLI wraps versions in backticks when the output is not a terminal.
  const rows = readFileSync(0, "utf8")
    .replaceAll("`", "")
    .split(/\r?\n/)
    .filter((line) => /^\s*(?:\d+\s*\||\|\s*\d+)/.test(line))
    .map((line) =>
      line
        .split("|")
        .slice(0, 2)
        .map((value) => value.trim()),
    );
  assert.deepEqual(
    rows,
    versions.map((version) => [version, version]),
  );
}
console.log(files.length, "migrazioni verificate");
