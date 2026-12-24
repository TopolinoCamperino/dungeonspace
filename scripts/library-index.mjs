import { characterOptions } from "./character-options.mjs";
import assert from "node:assert/strict";
import { source } from "./library-files.mjs";
import { openCopy } from "./library-store.mjs";
import { expand } from "./library-copy.mjs";
import { associateTokens } from "./catalog-tokens.mjs";
import kinds from "../packages/domain/catalog-kinds.json" with { type: "json" };

export async function extend(index, selected, assets) {
  const records = new Map(),
    titles = {},
    spells = {},
    items = [];
  const key = (kind, r) =>
    [kind, r.source ?? r.inherits?.source, r.name].join("|");
  const { library, files: texts } = openCopy();
  for (const path of library) {
    const data = JSON.parse(texts[path]);
    if (path === "data/spells/sources.json") Object.assign(spells, data);
    for (const [kind, list] of Object.entries(data)) {
      if (!Array.isArray(list)) continue;
      for (const r of list) {
        const id = r?.source ?? r?.inherits?.source;
        if (!id) continue;
        records.set(key(kind, r), r);
        if (!source.test(id)) continue;
        if (kind === "adventure" || kind === "book") {
          titles[id] = r.name;
          continue;
        }
        if (kind.endsWith("Fluff")) continue;
        if (kind === "bookData" || kind === "adventureData") {
          for (const chapter of r.data)
            items.push(["chapter", { ...chapter, source: id }]);
        } else items.push([kind, r]);
      }
    }
  }
  const materialize = (kind, r) =>
    expand(r, (ref) => records.get(key(kind, ref)));
  const start = index.rows.length;
  for (const [category, raw] of items) {
    const record = materialize(category, raw);
    if (category === "encounter")
      record.entries = record.tables.map((t) => ({
        type: "table",
        colLabels: [t.diceExpression, "Incontro"],
        rows: t.table.map((x) => [
          x.min === x.max ? String(x.min) : x.min + "–" + x.max,
          x.result,
        ]),
      }));
    const id = raw.source ?? raw.inherits.source;
    const path =
      "library/" + id + "/" + (category === "chapter" ? "chapters" : "entries");
    if (!selected.has(path)) selected.set(path, {});
    const target = selected.get(path);
    const list =
      category === "chapter"
        ? (target.bookData ??= [{ source: id, data: [] }])[0].data
        : (target[category] ??= []);
    const i = list.push(record) - 1;
    let label = record.name ?? record.template ?? record.abbreviation;
    if (category === "chapter" && id.startsWith("DrDe-"))
      label = titles[id] + " · " + label;
    assert(label && kinds[category], category + " " + id);
    const row = {
      entry: [id, category, i].join(":"),
      source: id,
      category,
      label,
      index: i,
      path,
      description: [
        kinds[category],
        record.page && "p. " + record.page,
        record.className,
        record.subclassShortName,
        record.level != null ? "Livello " + record.level : null,
      ]
        .filter(Boolean)
        .join(" · "),
      level: record.level,
      ...characterOptions(category, record),
      className: category === "subclass" ? record.className : undefined,
      code: record.abbreviation,
      group: record.set ?? record.pantheon,
      itemType: record.type,
    };
    if (category === "spell")
      row.classes = [
        ...new Set((spells[id]?.[record.name]?.class ?? []).map((c) => c.name)),
      ];
    const type = category + "Fluff",
      fluff = records.get(key(type, { source: id, name: record.name }));
    if (fluff) {
      const lore = materialize(type, fluff);
      if (lore.entries)
        row.lore = [
          { path, type, index: (target[type] ??= []).push(lore) - 1 },
        ];
    }
    index.rows.push(row);
  }
  const paths = new Map(Object.keys(assets).map((p) => [p.toLowerCase(), p]));
  const volumes = new Map();
  for (const path of paths.values()) {
    const id = path
      .split("/")
      .map((s) => s.replace(/\.\w+$/, ""))
      .find((s) => source.test(s) || /^X(PHB|DMG|MM)$/.test(s));
    const volume = id?.split("-")[0] ?? "XDMG";
    if (!volumes.has(volume)) volumes.set(volume, []);
    if (!path.includes("/thumbnail/")) volumes.get(volume).push(path);
  }
  assert.equal(volumes.size, 12);
  for (const row of index.rows) {
    const { category, source: id, path, index: i } = row;
    if (category === "spell") {
      const list = spells[id]?.[row.label]?.class ?? [];
      row.sheetClasses = [
        ...new Set(
          list
            .filter(
              (c) =>
                (c.source === "XPHB" || c.source === "EFA") &&
                (!c.definedInSource ||
                  c.definedInSource === "XPHB" ||
                  source.test(c.definedInSource)),
            )
            .map((c) => c.name),
        ),
      ];
    }
    if (category === "chapter") continue;
    const target = selected.get(path),
      r = target[category][i];
    if (r.weaponCategory) {
      row.weaponCategory = r.weaponCategory;
      row.properties = (r.property ?? []).map(
        (p) => (p.uid ?? p).split("|")[0],
      );
    }
    if (category === "optionalfeature") row.featureType = r.featureType;
    if (category === "classFeature" || category === "subclassFeature") {
      row.featureClass = r.className;
      row.subclassShortName = r.subclassShortName;
      row.level = r.level;
    }
    const type = category + "Fluff";
    const fluff = records.get(key(type, { source: id, name: r.name }));
    const images = fluff ? (materialize(type, fluff).images ?? []) : [];
    const related = [
      ...images.map((x) => x.href?.path),
      r.face?.href?.path,
      r.back?.href?.path,
    ].filter((p) => Object.hasOwn(assets, p));
    if (related.length) row.art = related;
    if (!path.startsWith("library/")) continue;
    if (category === "class" || category === "subclass") {
      row.features = target[category + "Feature"]
        .map((f, n) => [f, n])
        .filter(
          ([f]) =>
            f.className === (r.className ?? r.name) &&
            (category === "class" || f.subclassShortName === r.shortName),
        )
        .sort(([a], [b]) => a.level - b.level)
        .map(([, n]) => n);
      assert(row.features.length, row.label);
    }
    if (category === "optionalfeature" || category === "feat")
      index.references[
        (category === "feat" ? "feat" : "optfeature") + "|" + r.name + "|" + id
      ] = { entry: row.entry, label: r.name };
  }
  for (const [id, files] of volumes) {
    const path = "gallery/" + id;
    const entries = files
      .sort()
      .map((p) => ({ type: "image", href: { path: p } }));
    selected.set(path, { gallery: [{ source: id, entries, paths: files }] });
    index.rows.push({
      source: id,
      entry: path,
      category: "gallery",
      path,
      index: 0,
      label: "Galleria · " + (titles[id] ?? id),
      description: files.length + " risorse",
    });
  }
  associateTokens(
    index.rows,
    (row) => {
      const data = selected.get(row.path);
      return row.category === "chapter"
        ? data.bookData[0].data[row.index]
        : data[row.category][row.index];
    },
    assets,
  );
  console.log(index.rows.length - start, "nuove voci");
  assert.equal(new Set(index.rows.map((r) => r.entry)).size, index.rows.length);
  index.rows.sort((a, b) => a.label.localeCompare(b.label, "en"));
}
