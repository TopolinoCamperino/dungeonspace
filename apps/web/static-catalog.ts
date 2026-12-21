import type { Detail } from "./catalog-detail";

type Location = { path: string; index: number; type: string };
type Row = {
  source: string;
  entry: string;
  category: string;
  label: string;
  description: string;
  path: string;
  index: number;
  features?: number[];
  classes?: string[];
  lore?: Location[];
};
type Catalog = {
  references: Detail["references"];
  revision: string;
  hashes: Record<string, string>;
  rows: Row[];
};
let current: Promise<Catalog> | undefined;
function catalog() {
  return (current ??= fetch("/catalog.json", { cache: "no-cache" })
    .then(async (response) => {
      if (!response.ok) throw Error();
      const data: Catalog = await response.json();
      if (!data.rows?.length || !/^[a-f0-9]{40}$/.test(data.revision))
        throw Error();
      return data;
    })
    .catch((error) => {
      current = undefined;
      throw error;
    }));
}

export async function searchCatalog(
  args: {
    book: string | null;
    kind: string | null;
    query: string;
    page: number;
  },
  download = false,
) {
  const { rows, revision } = await catalog();
  const query = args.query.toLowerCase();
  const found = rows.filter(
    (r) =>
      (!args.book || r.source === args.book) &&
      (!args.kind || r.category === args.kind) &&
      r.label.toLowerCase().includes(query),
  );
  const size = 25;
  return {
    details: true,
    books: [...new Set(rows.map((r) => r.source))].sort(),
    kinds: [...new Set(rows.map((r) => r.category))].sort(),
    total: found.length,
    size,
    rows: (download
      ? found
      : found.slice((args.page - 1) * size, args.page * size)
    ).map(({ source, entry, label, description, category }) => ({
      source,
      entry,
      label,
      description,
      category,
      edition: 2024,
      version: revision,
    })),
  };
}

function cache(hash: string, bytes?: ArrayBuffer) {
  return new Promise<ArrayBuffer | undefined>((resolve, reject) => {
    const open = indexedDB.open("dungeonspace-books", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = open.onblocked = () => reject(Error());
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("files", bytes ? "readwrite" : "readonly");
      const store = tx.objectStore("files");
      const request = bytes ? store.put(bytes, hash) : store.get(hash);
      tx.oncomplete = () => resolve(bytes ? undefined : request.result);
      tx.onabort = () => reject(Error());
      db.close();
    };
  });
}

async function valid(bytes: ArrayBuffer, hash: string) {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return (
    Array.from(sum, (b) => b.toString(16).padStart(2, "0")).join("") === hash
  );
}

async function readFile({ revision, hashes }: Catalog, path: string) {
  const hash = hashes[path];
  if (!hash) throw Error();
  let bytes = await cache(hash).catch(() => undefined);
  if (!bytes || !(await valid(bytes, hash))) {
    const url =
      "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/" +
      revision +
      "/data/" +
      path;
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error();
    bytes = await response.arrayBuffer();
    if (!(await valid(bytes, hash))) throw Error();
    await cache(hash, bytes).catch(() => undefined);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function readDetail(entry: string): Promise<Detail> {
  const index = await catalog();
  const row = index.rows.find((r) => r.entry === entry);
  if (!row) throw Error();
  const files = new Map<string, ReturnType<typeof readFile>>();
  function file(path: string) {
    if (!files.has(path)) files.set(path, readFile(index, path));
    return files.get(path)!;
  }
  const data = await file(row.path);
  const record =
    row.category === "chapter"
      ? data.bookData[0].data[row.index]
      : data[row.category][row.index];
  const features = row.features?.map((i) => data[row.category + "Feature"][i]);
  const lore =
    row.lore &&
    (
      await Promise.all(
        row.lore.map(async (ref) => {
          const r = (await file(ref.path))[ref.type][ref.index];
          return r._copy ? (r._copy._mod?.entries?.items ?? []) : r.entries;
        }),
      )
    ).flat();
  return {
    record,
    features,
    lore,
    classes: row.classes,
    references: index.references,
  };
}
