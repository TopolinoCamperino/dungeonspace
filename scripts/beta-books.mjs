import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const revision = "01b77a4f43acd1de2822250d1046f1a4d83334ec";
const origin =
  "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/" +
  revision +
  "/data/";
const hashes = {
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
  ]) {
    const records = files[path][kind];
    if (!Array.isArray(records)) throw Error("Elenco mancante in " + path);
    records.forEach((record, index) => {
      if (!allowed.includes(record.source)) return;
      if (typeof record.name !== "string" || !record.name.trim())
        throw Error("Nome mancante in " + path);
      entries.push({ source: record.source, kind, path, index, record });
    });
  }
  return { scope: "private-review", revision, hashes, books, entries };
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
