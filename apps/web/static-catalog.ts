import type { Source } from "../../packages/domain/guidance";
import { sameEntry, type BookRef } from "../../packages/domain/sheet-library";
import { verifyIndex } from "../../packages/domain/preview-index";
import type { LibraryMap } from "../../packages/domain/library-map";
import { forPlayers, included, type Books } from "../../packages/domain/manuals";
import type { OptionRules } from "../../packages/domain/character-options";
import type { Detail } from "./catalog-detail";
import { groupResults } from "./catalog-groups";

type Location = { path: string; index: number; type: string };
type Row = OptionRules & {
  itemType?: string;
  weaponCategory?: string;
  properties?: string[];
  featureType?: string[];
  subclassShortName?: string;
  sheetClasses?: string[];
  featureClass?: string;
  source: string;
  entry: string;
  category: string;
  label: string;
  alias?: string;
  code?: string;
  group?: string;
  description: string;
  path: string;
  index: number;
  art?: string[];
  features?: number[];
  className?: string;
  level?: number;
  classes?: string[];
  lore?: Location[];
};
type Catalog = {
  references: Detail["references"];
  revision: string;
  hashes: Record<string, string>;
  mediaVersion?: string;
  packs?: Record<string, string>;
  maps?: LibraryMap[];
  rows: Row[];
};
let current: Promise<Catalog> | undefined;
function catalog() {
  return (current ??= fetch("/catalog.json", { cache: "no-cache" })
    .then(async (response) => {
      if (!response.ok) throw Error();
      const data: Catalog = await response.json();
      verifyIndex(data);
      return data;
    })
    .catch((error) => {
      current = undefined;
      throw error;
    }));
}

export const hasLibrary =
  import.meta.env.MODE === "preview" || import.meta.env.VITE_LIBRARY === "r2";

export async function libraryMaps() {
  return (await catalog()).maps ?? [];
}

export async function sheetIndex() {
  const { rows, revision } = await catalog();
  return rows.map(
    ({
      source,
      entry,
      label,
      category,
      alias,
      description,
      className,
      subclassLevel,
      styleLevel,
      featRequirements,
      progression,
      featType,
      minimumLevel,
      grants,
      sheetClasses,
      level,
      featureClass,
      itemType,
      weaponCategory,
      properties,
      featureType,
      subclassShortName,
    }) => ({
      source,
      entry,
      label,
      category,
      alias,
      description,
      className,
      subclassLevel,
      styleLevel,
      featRequirements,
      progression,
      featType,
      minimumLevel,
      grants,
      classes: sheetClasses,
      level,
      featureClass,
      itemType,
      weaponCategory,
      properties,
      featureType,
      subclassShortName,
      revision,
    }),
  );
}

export async function searchCatalog(
  args: {
    book: string | null;
    kind: string | null;
    query: string;
    page: number;
    books?: Books;
    player?: boolean;
  },
  download = false,
) {
  const { rows: all, revision } = await catalog();
  const books = args.books ?? null;
  const rows = all.filter(
    (r) => included(r.source, books) && (!args.player || forPlayers(r)),
  );
  const query = args.query.toLowerCase();
  const found = rows.filter(
    (r) =>
      (!args.book || r.source.split("-")[0] === args.book) &&
      (!args.kind || r.category === args.kind) &&
      (r.label.toLowerCase().includes(query) ||
        r.alias?.toLowerCase().includes(query)),
  );
  const size = 25;
  const groups =
    query && !args.kind && !download ? groupResults(found) : undefined;
  const ordered = groups ? groups.flatMap((group) => group.entries) : found;
  return {
    counts:
      groups &&
      Object.fromEntries(
        groups.map((group) => [group.key, group.entries.length]),
      ),
    details: true,
    books: [...new Set(rows.map((r) => r.source.split("-")[0]))].sort(),
    kinds: [...new Set(rows.map((r) => r.category))].sort(),
    total: found.length,
    size,
    rows: (download
      ? found
      : ordered.slice((args.page - 1) * size, args.page * size)
    ).map(({ source, entry, label, description, category, art, alias }) => ({
      source,
      entry,
      label,
      description: alias ? alias + " · " + description : description,
      token: art?.find((path) => path.includes("/tokens/")),
      category,
      edition:
        source === "IDRotF"
          ? 2020
          : source === "AU" || source === "AUD" || source === "RHW"
            ? 2026
            : source.startsWith("X") || source === "VEoR"
              ? 2024
              : 2025,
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

let sessionToken: (() => Promise<string | undefined>) | undefined;
export function configureBooks(token: () => Promise<string | undefined>) {
  sessionToken = token;
}

async function readPack(hash: string) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error();
  let bytes = await cache(hash).catch(() => undefined);
  if (!bytes || !(await valid(bytes, hash))) {
    const token = await sessionToken?.();
    if (!token) throw Error();
    const response = await fetch("/catalog-data/" + hash, {
      headers: token ? { Authorization: "Bearer " + token } : undefined,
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
async function readFile({ packs }: Catalog, path: string) {
  const data = await readPack(packs?.[path] ?? "");
  return data[path];
}

// Group only active sources by content hash. Never fetch the whole collection.
export async function characterRules(links: BookRef[]) {
  const index = await catalog();
  const packs = new Map<string, ReturnType<typeof readPack>>();
  return Promise.all(
    links.flatMap((link) => {
      const row = index.rows.find((r) =>
        sameEntry({ ...r, revision: index.revision }, link),
      );
      if (!row) return [];
      const hash = index.packs?.[row.path] ?? "";
      if (!packs.has(hash)) packs.set(hash, readPack(hash));
      return [
        packs.get(hash)!.then((data): Source => {
          const record = data[row.path]?.[row.category]?.[row.index];
          if (!record) throw Error("Regole mancanti");
          return {
            ...record,
            entry: row.entry,
            label: row.label,
            category: row.category,
            progression: row.progression,
            subclassLevel: row.subclassLevel,
            grants: row.grants,
            featType: row.featType,
            styleLevel: row.styleLevel,
            source: row.source,
            minimumLevel: row.minimumLevel,
          };
        }),
      ];
    }),
  );
}

/** A map of a master. It is never kept on the device. */
export async function campaignFile(path: string, init: RequestInit = {}) {
  const token = await sessionToken?.();
  if (!token) throw Error();
  const response = await fetch(location.origin + "/campaign-maps/" + path, {
    ...init,
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  return response;
}

export async function loadArtwork(path: string) {
  if (path.startsWith("campaign/"))
    return (await campaignFile(path.slice("campaign/".length))).arrayBuffer();
  const { mediaVersion } = await catalog();
  if (!mediaVersion) throw Error();
  const key = mediaVersion + "/" + path;
  const saved = await cache(key).catch(() => undefined);
  if (saved) return saved;
  const token = await sessionToken?.();
  if (!token) throw Error();
  const response = await fetch(
    location.origin + "/catalog-data/media/" + encodeURIComponent(path),
    {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!response.ok) throw Error();
  const bytes = await response.arrayBuffer();
  if (!(await valid(bytes, response.headers.get("X-Content-SHA256") ?? "")))
    throw Error();
  await cache(key, bytes).catch(() => undefined);
  return bytes;
}

export async function readDetail(entry: string): Promise<Detail> {
  const index = await catalog();
  const files = new Map<string, ReturnType<typeof readFile>>();
  function file(path: string) {
    if (!files.has(path)) files.set(path, readFile(index, path));
    return files.get(path)!;
  }
  return resolveDetail(index, entry, file);
}

export async function resolveDetail(
  index: Catalog,
  entry: string,
  file: (path: string) => ReturnType<typeof readFile>,
): Promise<Detail> {
  const row = index.rows.find((r) => r.entry === entry);
  if (!row) throw Error();
  const data = await file(row.path);
  const record =
    row.category === "chapter"
      ? data.bookData[0].data[row.index]
      : data[row.category][row.index];
  // Resolve only the page-local copies checked by the importer.
  let body =
    record.entries ?? record.inherits?.entries ?? record.entriesTemplate;
  if (record._copy) {
    const key = row.category === "deck" ? "name" : "abbreviation";
    const parent = data[row.category].find(
      (r: Record<string, string>) =>
        r?.source === row.source && r[key] === record._copy[key],
    );
    if (parent?.entries) {
      body = [...parent.entries];
      const change = record._copy._mod?.entries;
      if (change) body[change.replace.index] = change.items;
    }
  }
  if (
    ["item", "itemGroup", "magicvariant", "itemEntry"].includes(row.category) &&
    body
  ) {
    const item = record.inherits ?? record;
    const parts = [];
    for (const text of body) {
      const ref =
        typeof text === "string" &&
        text.match(/^\{#itemEntry (.+)\|([^}]+)\}$/);
      if (!ref) {
        parts.push(text);
        continue;
      }
      const template = index.rows.find(
        (r) =>
          r.category === "itemEntry" &&
          r.label === ref[1] &&
          r.source === ref[2],
      );
      if (!template) throw Error("Modello oggetto mancante");
      parts.push(
        ...(await file(template.path)).itemEntry[template.index]
          .entriesTemplate,
      );
    }
    body = parts.map((text) =>
      typeof text !== "string"
        ? text
        : text
            .replaceAll(
              "{{getFullImmRes item.resist}}",
              item.resist?.join(", ") ?? "[damage type]",
            )
            .replaceAll("{{item.detail1}}", item.detail1 ?? "[variant]")
            .replaceAll("{{item.detail2}}", item.detail2 ?? "[variants]")
            .replace(
              /\{=(\w+)\}/g,
              (_: string, key: string) => item[key] ?? "[bonus]",
            ),
    );
  }
  const features = row.features?.map((i) => data[row.category + "Feature"][i]);
  // Subclass introductions link to the same features shown in full below.
  let references = index.references;
  if (row.category === "subclass" && row.features) {
    const shown = new Set(
      index.rows
        .filter(
          (r) =>
            r.path === row.path &&
            r.category === "subclassFeature" &&
            row.features?.includes(r.index),
        )
        .map((r) => r.entry),
    );
    references = Object.fromEntries(
      Object.entries(references).filter(
        ([, target]) => !shown.has(target.entry),
      ),
    );
  }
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
    category: row.category,
    body,
    links: index.rows,
    art: row.category === "gallery" ? record.paths : row.art,
    media: !!index.mediaVersion,
    spell: row.category === "spell" ? spellFacts(record) : undefined,
    record,
    features,
    lore,
    classes: row.classes,
    references,
  };
}
export type Spell = {
  level: number;
  school: string;
  meta?: { ritual?: boolean };
  time: { number: number; unit: string; condition?: string }[];
  range: { type: string; distance?: { amount?: number; type: string } };
  duration: {
    type: string;
    concentration?: boolean;
    duration?: { type: string; amount: number };
    ends?: string[];
  }[];
  components: { v?: boolean; s?: boolean; m?: string | { text: string } };
};
const schools: Record<string, string> = {
  A: "Abiurazione",
  C: "Evocazione",
  D: "Divinazione",
  E: "Ammaliamento",
  I: "Illusione",
  N: "Necromanzia",
  T: "Trasmutazione",
  V: "Invocazione",
};
const units: Record<string, string[]> = {
  action: ["azione"],
  bonus: ["azione bonus"],
  reaction: ["reazione"],
  minute: ["minuto", "minuti"],
  hour: ["ora", "ore"],
  day: ["giorno", "giorni"],
  round: ["round"],
};
function amount(n: number, unit: string) {
  const [one, many = one] = units[unit] ?? [unit];
  return n + " " + (n === 1 ? one : many);
}
const distances: Record<string, string> = {
  self: "Personale",
  touch: "Contatto",
  sight: "Vista",
  unlimited: "Illimitata",
  feet: "ft",
  miles: "ft",
};
const shapes: Record<string, string> = {
  cone: "Cono",
  sphere: "Sfera",
  emanation: "Emanazione",
  cube: "Cubo",
  line: "Linea",
};
export function spellFacts(s: Spell) {
  const { distance: d, type } = s.range;
  const duration = s.duration[0];
  const { v, s: somatic, m } = s.components;
  const material = typeof m === "object" ? m.text : m;
  const length = duration.duration;
  const time = length
    ? amount(length.amount, length.type)
    : duration.type === "instant"
      ? "Istantanea"
      : duration.type === "permanent"
        ? duration.ends?.includes("trigger")
          ? "Fino a dissoluzione o attivazione"
          : "Fino a dissoluzione"
        : "Speciale";
  return {
    Tipo: [
      s.level ? "Livello " + s.level : "Trucchetto",
      schools[s.school],
      s.meta?.ritual && "Rituale",
    ]
      .filter(Boolean)
      .join(" · "),
    Lancio: s.time
      .map((t) =>
        [amount(t.number, t.unit), t.condition].filter(Boolean).join(", "),
      )
      .join(" / "),
    Gittata: d
      ? [
          shapes[type],
          d.type === "miles" && d.amount ? d.amount * 5280 : d.amount,
          distances[d.type] ?? d.type,
        ]
          .filter(Boolean)
          .join(" ")
      : "Speciale",
    Componenti: [v && "V", somatic && "S", material && "M (" + material + ")"]
      .filter(Boolean)
      .join(", "),
    Durata: duration.concentration ? "Concentrazione, fino a " + time : time,
  };
}
