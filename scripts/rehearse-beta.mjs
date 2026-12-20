// Assemble immutable review snapshots without touching the checkout or Git index.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = "a30f482ddea81ccfe2db9998a288ea18a1af6404";
const entrance = "cdbddd908e6cf6f120696bb0b680c1f1bb82e4d9";
const table = "4b239f0ca0c9b37abe13d4d490127f7134ebe8ab";
const catalog = "488d28bf275cfd8b7962a68a23621bcfd59fb4a1";
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
for (const sha of [entrance, table, catalog])
  git("merge-base", "--is-ancestor", base, sha);
const root = mkdtempSync(join(tmpdir(), "ds-beta-"));
function extract(sha, ...paths) {
  execFileSync("tar", ["-xf", "-", "-C", root], {
    input: git("archive", sha, "--", ...paths),
  });
}
const source = (sha, file) => git("show", sha + ":" + file).toString();
function edit(file, transform) {
  const path = root + "/" + file;
  const before = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
  const after = transform(before);
  assert.notEqual(after, before, file);
  writeFileSync(path, after);
}
function part(text, start, end) {
  const i = text.indexOf(start),
    j = text.indexOf(end, i + start.length);
  assert(i >= 0 && j > i, start);
  return text.slice(i, j);
}
function swap(text, from, to) {
  assert.equal(text.split(from).length, 2, from.slice(0, 70));
  return text.replace(from, () => to);
}

extract(table);
const paths = git(
  "diff",
  "--name-only",
  base,
  catalog,
  "--",
  "apps",
  "packages",
  "scripts",
  "supabase",
  "tests",
  "package.json",
  "sources.lock.json",
)
  .toString()
  .trim()
  .split("\n");
extract(catalog, ...paths.filter((p) => p !== "scripts/test-scope.mjs"));
extract(entrance, "apps/web/access.css", "apps/web/cartography.svg");

// Keep the board router and dashboard, including loading and failure states.
edit("apps/web/access.tsx", (text) => {
  const login = source(entrance, "apps/web/access.tsx");
  const tail = "function Lobby(";
  const form =
    part(login, "<article>", "{!client ?") +
    part(text, "{!client ?", "function Login(") +
    part(login, "function Login(", tail);
  text = swap(
    text,
    part(text, '<main className="portal">', tail),
    '<main className="portal entrance">\n      ' + form,
  );
  const hint = part(login, "{loaded && !list.length", "      <button").replace(
    "loaded &&",
    "!loading && !failed &&",
  );
  return swap(
    text,
    "{loading && <p>Caricamento campagne…</p>}",
    "{loading && <p>Caricamento campagne…</p>}\n      " + hint.trim(),
  );
});
edit("apps/web/editor.tsx", (s) =>
  swap(
    s,
    "<svg\n",
    '<svg\n            aria-label="Griglia di modifica della mappa"\n',
  ),
);
edit("apps/web/compendium.tsx", (s) =>
  swap(s, "<details\n", '<details\n      id="catalogo"\n      tabIndex={-1}\n'),
);
edit("tests/e2e/access.spec.ts", (s) => {
  const tests = source(entrance, "tests/e2e/access.spec.ts");
  return (
    part(s, "import ", 'test("il login') +
    tests.slice(tests.indexOf('test("guida'))
  );
});

// Take the isolated snapshot after the lost acknowledgement, with combat still active.
edit("scripts/test-session.mjs", (s) => {
  s = swap(s, 'import { execFileSync } from "node:child_process";\n', "");
  return swap(
    s,
    part(s, "  if (process.env.GITHUB_ACTIONS", "  return second;"),
    "",
  );
});
// Use the paginated role checks and sheet setup before entering the board.
edit("scripts/test-scope.mjs", (s) => {
  const sheet = source(catalog, "scripts/test-scope.mjs");
  const start = " insert into ds_private.catalog",
    end = "  const images =";
  const nav = part(
    s,
    '    await page\n      .getByRole("navigation")',
    '    await page.getByLabel("Cerca per nome")',
  );
  const combined = swap(
    part(sheet, start, end),
    '    await page.getByText("Compendio", { exact: true }).click();\n',
    nav,
  );
  s = swap(s, part(s, start, end), combined);
  s = swap(
    s,
    `master.locator('img[alt="Mappa privata"] + svg')`,
    'master.getByLabel("Griglia di modifica della mappa")',
  );
  const marker = '  await panel(guest, "Scheda");';
  return swap(
    s,
    marker,
    `  const restored = (await rpc("sheets", {}, player)).find(row => row.sheet_id === model.sheet_id);
  assert.deepEqual(restored.data.origins, saved.data.origins);
  assert.deepEqual(restored.data.spellbook, saved.data.spellbook);
  assert.equal(Number(restored.data.fields.PF), Number(model.data.fields.PF) - 2);
  assert.equal(restored.revision, model.revision + 1);
  if (process.env.GITHUB_ACTIONS === "true") {
    execFileSync("bash", ["scripts/test-restore.sh"], { stdio: "inherit" });
    const snapshot = JSON.parse(execFileSync("docker", [
      "exec", "supabase_db_dungeonspace", "psql", "-XqAt", "-U", "postgres",
      "-d", "check_restore", "-v", "ON_ERROR_STOP=1", "-c",
      "select jsonb_build_object('round', b.encounter->'round', 'pieces', b.positions, " +
      "'data', s.data, 'revision', s.revision) from ds_private.published b " +
      "join ds_private.sheets s using(campaign_id) where s.data#>>'{fields,Nome}'='Esploratrice' " +
      "order by s.revision desc limit 1"
    ], {encoding:"utf8"}));
    assert.equal(snapshot.round, 2);
    assert.equal(snapshot.revision, restored.revision);
    assert.deepEqual(snapshot.data, restored.data);
    // Stored coordinates start at zero. The board displays 5 · 5 and 6 · 6.
    for (const [id, point] of [[heroId, 4], [scout, 5]]) {
      assert.equal(snapshot.pieces[id].x, point);
      assert.equal(snapshot.pieces[id].y, point);
    }
    console.log("Ripristino del secondo round, posizioni, scheda e origini verificato");
  }
` + marker,
  );
});
// The signed-in playtest must exercise the bundled client against local Supabase.
edit("scripts/test-auth.mjs", (s) => {
  s = swap(s, "const { createServer }", "const { build, preview }");
  s = swap(
    s,
    "const server = await createServer({\n    server:",
    "await build();\n  const server = await preview({\n    preview:",
  );
  return swap(s, "    await server.listen();\n", "");
});
for (const name of ["test-private-party.mjs", "party-browser.mjs"])
  writeFileSync(
    join(root, "scripts", name),
    readFileSync(new URL("./" + name, import.meta.url)),
  );
console.log(root);
