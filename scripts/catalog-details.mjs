import { revision } from "./beta-books.mjs";
import { digest } from "./srd-projection.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };

export async function loadLore() {
  const lore = new Map();
  for (const [path, hash] of Object.entries(fluff)) {
    const response = await fetch(
      "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/" +
        revision +
        "/data/" +
        path,
      { redirect: "error", signal: AbortSignal.timeout(60000) },
    );
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!response.ok || digest(bytes) !== hash)
      throw Error("File inatteso " + path);
    for (const [type, records] of Object.entries(JSON.parse(bytes))) {
      if (!type.endsWith("Fluff")) continue;
      for (const [index, r] of records.entries()) {
        if (!["XPHB", "XDMG", "XMM"].includes(r.source)) continue;
        lore.set([type.slice(0, -5), r.source, r.name].join("|"), {
          r,
          path,
          index,
          type,
        });
      }
    }
  }
  return lore;
}

export function completeEntries({ entries, books }, lore) {
  function prose(kind, source, name, seen = new Set()) {
    const key = [kind, source, name].join("|");
    const loc = lore.get(key);
    const r = loc?.r;
    if (!r || seen.has(key)) throw Error("Testo mancante " + key);
    seen.add(key);
    const ref = { path: loc.path, index: loc.index, type: loc.type };
    if (!r._copy) return [ref];
    const mod = r._copy._mod?.entries;
    if (r._copy.source !== source || (mod && mod.mode !== "prependArr"))
      throw Error("Copia non supportata " + key);
    return [ref, ...prose(kind, source, r._copy.name, seen)];
  }
  const chapters = books.flatMap(({ chapters, source, path }) =>
    chapters.map((record, index) => ({
      record,
      source,
      path,
      index,
      page: record.page,
      kind: "chapter",
      label: record.name,
      id: source + "-chapter-" + index,
    })),
  );
  return [...entries, ...chapters].map((e) => {
    const { record, kind, source, label } = e;
    const detail = { record };
    if (kind === "spell") {
      if (!e.classes?.length) throw Error("Classi mancanti " + label);
      detail.classes = e.classes;
    }
    if (record.hasFluff) detail.lore = prose(kind, source, label);
    if (kind === "class" || kind === "subclass") {
      detail.features = entries
        .filter(
          (f) =>
            f.kind === kind + "Feature" &&
            f.source === source &&
            f.record.className === (record.className ?? label) &&
            (kind === "class" ||
              f.record.subclassShortName === record.shortName),
        )
        .sort((a, b) => a.record.level - b.record.level)
        .map((f) => f.index);
      if (!detail.features.length) throw Error("Capacità mancanti " + label);
    }
    return { ...e, detail };
  });
}
