import assert from "node:assert/strict";

const folders = { monster: "bestiary", object: "objects", vehicle: "vehicles" };
const normalize = (name) => name.replace(/["“”]/g, "").toLowerCase();
export function associateTokens(rows, record, assets) {
  const paths = new Map(),
    variants = new Map(),
    used = new Set();
  for (const path of Object.keys(assets)) {
    const key = normalize(path);
    paths.set(key, path);
    const base = key.replace(/ \([^()]+\)\.webp$/, ".webp");
    if (base !== key && key.includes("/tokens/")) {
      if (!variants.has(base)) variants.set(base, []);
      variants.get(base).push(path);
    }
  }
  const spells = new Map(
    rows
      .filter((r) => r.category === "spell")
      .map((r) => [r.label + "|" + r.source, r]),
  );
  function attach(row, tokens, portrait) {
    row.art = [
      ...new Set([...tokens, portrait, ...(row.art ?? [])].filter(Boolean)),
    ];
    for (const p of tokens) used.add(p);
  }
  for (const row of rows) {
    const dir = folders[row.category];
    if (!dir) continue;
    const r = record(row);
    const filename = normalize(row.source + "/" + r.name + ".webp");
    const key = dir + "/tokens/" + filename;
    const tokens = [
      paths.get(key),
      ...(variants.get(key) ?? []),
      ...(r.altArt ?? []).map((alt) =>
        paths.get(
          normalize(dir + "/tokens/" + alt.source + "/" + alt.name + ".webp"),
        ),
      ),
    ].filter(Boolean);
    assert(tokens.length, "Token mancante: " + row.label + " " + row.source);
    attach(row, tokens, paths.get(dir + "/" + filename));
    const spell = spells.get(r.summonedBySpell);
    if (spell) attach(spell, tokens);
  }
  // Vecna includes Soth as a dossier, without a separate monster record.
  const dossier = rows.find(
    (r) =>
      r.source === "VEoR" &&
      r.category === "chapter" &&
      r.label === "Appendix B: Character Dossier",
  );
  if (dossier) {
    const name = "Lord Soth";
    const path = paths.get("bestiary/tokens/veor/lord soth.webp");
    assert(
      path && record(dossier).entries.some((section) => section.name === name),
    );
    attach(dossier, [path]);
    dossier.alias = name;
  }
  const missing = Object.keys(assets).filter(
    (path) => path.includes("/tokens/") && !used.has(path),
  );
  assert.deepEqual(missing, [], "Token senza voce: " + missing.join(", "));
}
