import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import extra from "./beta-entries.json" with { type: "json" };
import { auditReferences } from "./beta-references.mjs";

export const revision = "01b77a4f43acd1de2822250d1046f1a4d83334ec";
const origin =
  "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/" +
  revision +
  "/data/";
export const hashes = {
  "spells/sources.json":
    "c05fb0cf188a5e2cb7c09b1677ba66c926fb1819867e2623754a923ccfdb6aee",
  ...Object.fromEntries(
    Object.entries(extra).map(([path, spec]) => [path, spec.sha256]),
  ),
  "books.json":
    "08d930a5ecca6e4f5213be9c0352be336a355b5fb1046d9840586330b3e54bfd",
  "book/book-xphb.json":
    "68a466006371a0c1863da6851c3cc2d1f968ce569a7795c9c190a3293795eaba",
  "book/book-xdmg.json":
    "470dea013ba2fbb1ec0c063aac0e2fc157f726d7efaca584cfb4256ca402e701",
  "book/book-xmm.json":
    "49d82afde2ce1a803b0167ffd82db2964269e7f448872b54441912fd77a16561",
  "spells/spells-xphb.json":
    "4f5dc87ee487a9c2efb461bfe392cb5a7f4a47757edd8a87ab58d3821728dcf7",
  "bestiary/bestiary-xmm.json":
    "8b4e69d82774992592ad78d21472e67370f30ab6367234dc92b88b611f5d0823",
  "items.json":
    "ee40495fda3a07121cacab1a7e328cb1135f0ac77bdcbe9ff1163e46df8353d6",
};
const sources = ["XPHB", "XDMG", "XMM"];

export function verified(path, bytes) {
  if (createHash("sha256").update(bytes).digest("hex") !== hashes[path])
    throw Error("Contenuto inatteso per " + path);
  return JSON.parse(bytes.toString("utf8"));
}

export function selectBooks(files) {
  const books = sources.map((source) => {
    const path = "book/book-" + source.toLowerCase() + ".json";
    const matches = files["books.json"].book.filter((b) => b.id === source);
    const data = files[path].bookData;
    if (
      matches.length !== 1 ||
      matches[0].source !== source ||
      data.length !== 1 ||
      data[0].id !== source ||
      data[0].source !== source ||
      !Array.isArray(data[0].data) ||
      !data[0].data.length ||
      data[0].data.length !== matches[0].contents.length
    )
      throw Error("Indice incoerente per " + source);
    const { name, published } = matches[0];
    return {
      source,
      edition: 2024,
      name,
      published,
      path,
      chapters: data[0].data,
    };
  });
  const entries = [];
  for (const [path, kind, allowed] of [
    ["spells/spells-xphb.json", "spell", ["XPHB"]],
    ["bestiary/bestiary-xmm.json", "monster", ["XMM"]],
    ["items.json", "item", sources],
    ["items.json", "itemGroup", sources],
    ...Object.entries(extra).flatMap(([path, spec]) =>
      spec.kinds.map((kind) => [
        path,
        kind,
        path.startsWith("class/")
          ? ["XPHB"]
          : path.startsWith("bestiary/bestiary-")
            ? sources.filter(
                (s) =>
                  path === "bestiary/bestiary-" + s.toLowerCase() + ".json",
              )
            : sources,
      ]),
    ),
  ]) {
    const records = files[path]?.[kind];
    if (!Array.isArray(records)) throw Error("Elenco mancante in " + path);
    records.forEach((record, index) => {
      const meta = kind === "magicvariant" ? record.inherits : record;
      if (!allowed.includes(meta?.source)) return;
      if (record.source && record.source !== meta.source)
        throw Error("Fonte incoerente in " + path);
      const label = kind === "itemProperty" ? record.abbreviation : record.name;
      if (typeof label !== "string" || !label.trim())
        throw Error("Nome mancante in " + path);
      // Only inherit page metadata from a unique local parent. Never apply
      // prose modifications or follow a reference outside the source.
      let page = meta.page;
      if (record._copy) {
        const field =
          kind === "deck"
            ? "name"
            : kind === "itemType"
              ? "abbreviation"
              : null;
        const parent = record._copy;
        const matches = records.filter(
          (r) =>
            field &&
            parent[field] &&
            r[field] === parent[field] &&
            r.source === meta.source &&
            !r._copy,
        );
        if (parent.source !== meta.source || matches.length !== 1)
          throw Error("Dipendenza non verificata in " + path);
        page ??= matches[0].page;
      }
      if (
        (meta !== record && meta._copy) ||
        [record.classSource, record.subclassSource].some(
          (s) => s && !allowed.includes(s),
        )
      )
        throw Error("Dipendenza non verificata in " + path);
      // Preserve the original 1,602 keys. Class indices restart in every file.
      const prefix = extra[path]
        ? path.split("/").at(-1).slice(0, -5) + "-"
        : "";
      const id = prefix + kind + "-" + index;
      const classes =
        kind === "spell"
          ? files["spells/sources.json"]?.XPHB?.[label]?.class
              ?.filter(
                (c) =>
                  c.source === "XPHB" &&
                  (!c.definedInSource || c.definedInSource === "XPHB"),
              )
              .map((c) => c.name)
          : undefined;
      entries.push({
        ...(classes && { classes }),
        source: meta.source,
        page,
        kind,
        path,
        index,
        id,
        label,
        record,
      });
    });
  }
  const references = auditReferences(books, entries);
  return {
    scope: "private-review",
    revision,
    hashes,
    books,
    entries,
    references,
  };
}

export async function fetchBooks() {
  const files = {};
  for (const path of Object.keys(hashes)) {
    const response = await fetch(origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error(path + " HTTP " + response.status);
    files[path] = verified(path, Buffer.from(await response.arrayBuffer()));
  }
  return selectBooks(files);
}

async function stage() {
  const result = await fetchBooks();
  console.log("Rimandi", result.references.counts);
  const root = join(homedir(), ".dungeonspace", "review");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(root, "beta-"));
  await writeFile(join(dir, "review.json"), JSON.stringify(result), {
    flag: "wx",
    mode: 0o600,
  });
  for (const book of result.books) {
    const counts = {};
    for (const entry of result.entries.filter((e) => e.source === book.source))
      counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
    console.log(book.source, book.chapters.length, "capitoli", counts);
  }
  console.log("Solo revisione locale", dir);
}

if (import.meta.main) await stage();
