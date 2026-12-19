import { createHash } from "node:crypto";
import type source from "../../sources.lock.json";
type License = Omit<typeof source, "expires"> & { expires: string | null };
type Entry = {
  id: string;
  edition: 2014 | 2024;
  name: string;
  text?: string;
  aliases?: string[];
  parent?: string;
  reprint?: string;
};
export const digest = (s: string) =>
  createHash("sha256").update(s.replaceAll("\r\n", "\n").trim()).digest("hex");
function permitted(lock: License) {
  if (
    lock.revoked ||
    lock.scope !== "test" ||
    lock.adapter !== "synthetic-v1" ||
    !lock.evidence ||
    !lock.holder ||
    !lock.attribution ||
    !lock.revision ||
    lock.source !== "ds-sample" ||
    lock.path !== "catalog/sample.json" ||
    (lock.expires !== null && !(Date.parse(lock.expires) > Date.now()))
  )
    throw Error("Fonte non autorizzata");
}
const valid = (s: unknown) =>
  typeof s === "string" &&
  /^[\p{L}\p{M}\p{N} .,!?‘’'-]{1,500}$/u.test(s) &&
  s.trim() !== "";
export function stage(raw: string, lock: License) {
  permitted(lock);
  if (digest(raw) !== lock.sha256) throw Error("Hash errato");
  const entries: Entry[] = JSON.parse(raw);
  if (
    !Array.isArray(entries) ||
    entries.length !== lock.count ||
    !entries.length
  )
    throw Error("Conteggio errato");
  const index = new Map<string, Entry>();
  for (const e of entries) {
    if (
      !e ||
      Object.keys(e).some(
        (k) =>
          ![
            "id",
            "edition",
            "name",
            "text",
            "aliases",
            "parent",
            "reprint",
          ].includes(k),
      ) ||
      typeof e.id !== "string" ||
      !/^[a-z][a-z0-9-]{0,62}$/.test(e.id) ||
      index.has(e.id) ||
      ![2014, 2024].includes(e.edition) ||
      !valid(e.name) ||
      (e.text !== undefined && !valid(e.text)) ||
      (e.aliases !== undefined &&
        (!Array.isArray(e.aliases) || !e.aliases.every(valid)))
    )
      throw Error("Record non valido");
    index.set(e.id, e);
  }
  const visiting = new Set<string>(),
    resolved = new Map<string, string>();
  function visit(id: string): string {
    const e = index.get(id);
    if (!e || visiting.has(id)) throw Error("Rimando assente o ciclico");
    if (resolved.has(id)) return resolved.get(id)!;
    visiting.add(id);
    if (e.reprint !== undefined) {
      visit(e.reprint);
      if (index.get(e.reprint)!.edition >= e.edition)
        throw Error("Ristampa incoerente");
    }
    const inherited = e.parent === undefined ? undefined : visit(e.parent);
    if (e.parent !== undefined && index.get(e.parent)!.edition !== e.edition)
      throw Error("Edizione incompatibile");
    const text = e.text ?? inherited;
    if (!text) throw Error("Testo assente");
    visiting.delete(id);
    resolved.set(id, text);
    return text;
  }
  const names = new Map<string, Set<string>>();
  const rows = [...index.keys()].sort().map((id) => {
    const e = index.get(id)!;
    for (const name of [e.name, ...(e.aliases ?? [])]) {
      const k = name.normalize("NFC").toLowerCase();
      if (!names.has(k)) names.set(k, new Set());
      names.get(k)!.add(id);
    }
    return {
      ...e,
      text: visit(id),
      source: lock.source,
      revision: lock.revision,
    };
  });
  const ambiguous = [...names]
    .filter(([, ids]) => ids.size > 1)
    .map(([name, ids]) => ({ name, ids: [...ids] }));
  return {
    rows,
    ambiguous,
    count: rows.length,
    hash: digest(JSON.stringify({ lock, rows })),
  };
}
export class Registry {
  private releases = new Map<string, string>();
  private cache = new Map<string, ReturnType<typeof stage>>();
  private withdrawn = new Set<string>();
  publish(raw: string, lock: License) {
    const result = stage(raw, lock);
    if (this.withdrawn.has(result.hash)) throw Error("Release ritirata");
    this.releases.set(result.hash, JSON.stringify({ result, lock }));
    return result.hash;
  }
  read(hash: string, lock: License): ReturnType<typeof stage> {
    const release = this.releases.get(hash);
    if (!release || this.withdrawn.has(hash))
      throw Error("Release non disponibile");
    try {
      permitted(lock);
      const record = JSON.parse(release);
      if (JSON.stringify(lock) !== JSON.stringify(record.lock))
        throw Error("Licenza cambiata");
      if (!this.cache.has(hash)) this.cache.set(hash, record.result);
      return structuredClone(this.cache.get(hash)!);
    } catch (error) {
      this.cache.delete(hash);
      throw error;
    }
  }
  withdraw(hash: string) {
    this.cache.delete(hash);
    this.withdrawn.add(hash);
  }
}
