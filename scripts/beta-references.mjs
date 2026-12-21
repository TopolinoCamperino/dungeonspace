// Only resolve typed links against records already selected from the pinned files.
// No network lookups, fallback edition or inferred source for unqualified tags.
const aliases = new Map([
  ["tableGroup", "table"],
  ["itemGroup", "item"],
  ["magicvariant", "item"],
  ["monster", "creature"],
  ["baseitem", "item"],
  ["optionalfeature", "optfeature"],
]);
const unsupported = new Set([
  "table",
  "deity",
  "deck",
  "card",
  "vehicle",
  "adventure",
  "itemType",
  "itemEntry",
]);
const norm = (value) => String(value).trim().toLowerCase();
const key = (parts) => JSON.stringify(parts.map(norm));

function featureKey(kind, r) {
  const parts = [kind, r.name, r.className, r.classSource];
  if (kind === "subclassFeature")
    parts.push(r.subclassShortName, r.subclassSource);
  return [...parts, r.level, r.source];
}

export function auditReferences(books, entries) {
  const sources = new Set(books.map((b) => b.source));
  const index = new Map(),
    types = new Set(["book"]),
    ids = new Set();
  const counts = {
    resolved: 0,
    missing: 0,
    external: 0,
    ambiguous: 0,
    unqualified: 0,
    unsupported: 0,
  };
  const links = [];
  function add(parts, target) {
    const k = key(parts);
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(target);
  }
  for (const book of books)
    add(["book", book.source], { source: book.source, path: book.path });
  for (const { source, kind, id, label, record } of entries) {
    if (!sources.has(source) || ids.has(id))
      throw Error("Identificativo o fonte non validi: " + id);
    ids.add(id);
    const type = aliases.get(kind) ?? kind;
    types.add(type);
    if (kind === "card" || kind === "deity") {
      add(
        [type, label, kind === "card" ? record.set : record.pantheon, source],
        { source, id },
      );
      continue;
    }
    add(
      kind.endsWith("Feature")
        ? featureKey(kind, record)
        : [type, label, source],
      { source, id },
    );
  }
  function link(from, location, type, uid, offset = 0) {
    const fields = uid.split("|").map((s) => s.trim());
    const [name, src] = fields;
    let source = src?.toUpperCase(),
      parts = [type, name, source];
    if (type === "book") parts = ["book", source];
    if (type === "card" || type === "deity") {
      source = fields[2]?.toUpperCase();
      parts = [type, name, fields[1], source];
    }
    if (type === "classFeature" || type === "subclassFeature") {
      const last = type === "classFeature" ? 4 : 6;
      source = (fields[last] || fields[last - 2])?.toUpperCase();
      parts = [type, ...fields.slice(0, last), source];
    }
    const candidates = index.get(key(parts)) ?? [];
    const status =
      unsupported.has(type) && !types.has(type)
        ? "unsupported"
        : !source
          ? "unqualified"
          : !sources.has(source)
            ? "external"
            : !candidates.length
              ? "missing"
              : candidates.length > 1
                ? "ambiguous"
                : "resolved";
    counts[status]++;
    links.push({
      from,
      location,
      offset,
      type,
      uid,
      status,
      ...(status === "resolved" ? { target: candidates[0] } : {}),
    });
  }
  function scan(from, value, path, field) {
    if (typeof value === "string") {
      if (
        [
          "classFeatures",
          "classFeature",
          "subclassFeatures",
          "subclassFeature",
        ].includes(field)
      )
        link(from, path, field.replace(/s$/, ""), value);
      for (const match of value.matchAll(/\{@(\w+) ([^{}]+)\}/g)) {
        const [, type, uid] = match;
        if (types.has(type) || unsupported.has(type))
          link(from, path, type, uid, match.index);
      }
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => scan(from, v, path + "/" + i, field));
    } else if (value && typeof value === "object") {
      if (
        value.type === "refOptionalfeature" &&
        typeof value.optionalfeature === "string"
      )
        link(
          from,
          path + "/optionalfeature",
          "optfeature",
          value.optionalfeature,
        );
      if (value.type === "refFeat" && typeof value.feat === "string")
        link(from, path + "/feat", "feat", value.feat);
      for (const [k, v] of Object.entries(value))
        scan(
          from,
          v,
          path + "/" + k.replaceAll("~", "~0").replaceAll("/", "~1"),
          k,
        );
    }
  }
  for (const b of books) scan(b.source, b.chapters, "/bookData/0/data");
  for (const e of entries) scan(e.id, e.record, "/" + e.kind + "/" + e.index);
  return { counts, links };
}
