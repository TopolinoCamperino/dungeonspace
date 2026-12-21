import { searchCatalog } from "./static-catalog";
import { CatalogDetail } from "./catalog-detail";
import { TokenPreview } from "./catalog-art";
import { groupResults } from "./catalog-groups";
import { reveal } from "./reveal";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import kinds from "../../packages/domain/catalog-kinds.json";
import "./compendium.css";

type Entry = {
  token?: string;
  entry: string;
  source: string;
  version: string;
  edition: number;
  category: string;
  label: string;
  description: string;
};
type Page = {
  counts?: Record<string, number>;
  books: string[];
  kinds: string[];
  total: number;
  size: number;
  rows: Entry[];
};
type Props = { db: SupabaseClient; cid: string };
const manuals: Record<string, string> = {
  AU: "Arcana Unleashed",
  RHW: "Ravenloft: The Horrors Within",
  EFA: "Eberron: Forge of the Artificer",
  FRHoF: "Forgotten Realms: Heroes of Faerûn",
  FRAiF: "Forgotten Realms: Adventures in Faerûn",
  AUD: "Arcana Unleashed: Deadfall",
  DrDe: "Dragon Delves",
  VEoR: "Vecna: Eve of Ruin",
  IDRotF: "Icewind Dale: Rime of the Frostmaiden",
  XPHB: "Player’s Handbook",
  XDMG: "Dungeon Master’s Guide",
  XMM: "Monster Manual",
};
const category = (id: string) =>
  Object.hasOwn(kinds, id) ? kinds[id as keyof typeof kinds] : id;
const preview =
  import.meta.env.MODE === "preview" || import.meta.env.VITE_LIBRARY === "r2";
const initial = { query: "", book: "", kind: "", page: 1 };

export function Compendium({ db, cid }: Props) {
  const [active, toggle] = useState(false);
  const [manualsOpen, showManuals] = useState(preview);
  return (
    <details
      id="catalogo"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
      }}
    >
      <summary>Compendio</summary>
      <button type="button" onClick={() => reveal("schede")}>
        Vai alle schede
      </button>
      <button type="button" onClick={() => reveal("diario")}>
        Vai al diario
      </button>
      {preview && (
        <button type="button" onClick={() => showManuals(!manualsOpen)}>
          {manualsOpen
            ? "Mostra catalogo della campagna"
            : "Mostra tutti i manuali"}
        </button>
      )}
      {active && (
        <Index key={cid + manualsOpen} db={db} cid={cid} local={manualsOpen} />
      )}
    </details>
  );
}

function Index({ db, cid, local }: Props & { local: boolean }) {
  const [filters, change] = useState(initial);
  const [result, set] = useState<Page>();
  const [pending, wait] = useState(true);
  const [failed, fail] = useState(false);
  const [exporting, busy] = useState(false);
  const [exportError, warn] = useState(false);
  const request = useRef<AbortController | null>(null);
  const { query, book, kind, page } = filters;
  const args = {
    cid,
    query: query.trim(),
    book: book || null,
    kind: kind || null,
    page,
  };

  function update(patch: Partial<typeof filters>) {
    request.current?.abort();
    busy(false);
    warn(false);
    fail(false);
    wait(true);
    change({ ...filters, page: 1, ...patch });
  }
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const { data, error } = local
        ? await searchCatalog(args)
            .then((data) => ({ data, error: false }))
            .catch(() => ({ data: null, error: true }))
        : await db.rpc("compendium_page", args).abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error || !Array.isArray(data?.rows)) {
        set(undefined);
        fail(true);
      } else if (page > 1 && !data.rows.length) {
        update({ page: 1 });
        return;
      } else set(data);
      wait(false);
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
      request.current?.abort();
    };
  }, [filters, db, cid, local]);

  async function download() {
    const controller = new AbortController();
    request.current = controller;
    busy(true);
    warn(false);
    try {
      const { data, error } = local
        ? await searchCatalog(args, true)
            .then((data) => ({ data, error: false }))
            .catch(() => ({ data: null, error: true }))
        : await db
            .rpc("compendium_page", { ...args, download: true })
            .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (
        error ||
        !Array.isArray(data?.rows) ||
        !data.rows.length ||
        data.rows.length !== data.total
      ) {
        warn(true);
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data.rows, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "compendio.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } finally {
      if (!controller.signal.aborted) busy(false);
    }
  }

  const pages = result ? Math.ceil(result.total / result.size) : 0;
  const books = new Set(result?.books);
  const types = new Set(result?.kinds);
  if (book) books.add(book);
  if (kind) types.add(kind);
  const filtered = !!(query || book || kind);
  const grouped = !!args.query && !kind;
  const groups =
    grouped && result ? groupResults(result.rows, result.counts) : [];
  return (
    <div className="catalog">
      {preview && (
        <p>
          {local
            ? "Manuali e avventure · Le schede usano le opzioni del catalogo della campagna."
            : "Catalogo della campagna"}
        </p>
      )}
      <div className="catalog-filters">
        <label>
          Cerca per nome
          <input
            type="search"
            maxLength={100}
            value={query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
        <label>
          Manuale
          <select
            value={book}
            onChange={(e) => update({ book: e.target.value })}
          >
            <option value="">Tutti i manuali</option>
            {[...books].map((id) => (
              <option key={id} value={id}>
                {manuals[id] ?? id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Categoria
          <select
            value={kind}
            onChange={(e) => update({ kind: e.target.value })}
          >
            <option value="">Tutte le categorie</option>
            {[...types]
              .sort((a, b) => category(a).localeCompare(category(b), "it"))
              .map((id) => (
                <option key={id} value={id}>
                  {category(id)}
                </option>
              ))}
          </select>
        </label>
        <button disabled={!filtered} onClick={() => update(initial)}>
          Azzera filtri
        </button>
      </div>
      <div className="catalog-bar">
        <span role="status">
          {pending
            ? "Ricerca in corso…"
            : failed
              ? "Ricerca non disponibile."
              : result?.total
                ? result.total +
                  (result.total === 1 ? " voce" : " voci") +
                  " · Pagina " +
                  page +
                  " di " +
                  pages
                : filtered
                  ? "Nessuna corrispondenza. Prova a cambiare i filtri."
                  : "Nessuna voce disponibile per questa campagna."}
        </span>
        {failed && <button onClick={() => update({ page })}>Riprova</button>}
        {pages > 1 && (
          <div role="group" aria-label="Pagine del compendio">
            <button
              disabled={pending || page === 1}
              onClick={() => update({ page: page - 1 })}
            >
              Precedente
            </button>
            <select
              aria-label="Vai alla pagina"
              value={page}
              disabled={pending}
              onChange={(e) => update({ page: Number(e.target.value) })}
            >
              {Array.from({ length: pages }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <button
              disabled={pending || page >= pages}
              onClick={() => update({ page: page + 1 })}
            >
              Successiva
            </button>
          </div>
        )}
        {!!result?.total && (
          <button
            className="catalog-export"
            disabled={pending || exporting}
            onClick={download}
          >
            {exporting
              ? "Preparazione…"
              : "Esporta risultati (" + result.total + ")"}
          </button>
        )}
      </div>
      {exportError && (
        <p role="alert">
          Esportazione non disponibile. Aggiorna la ricerca e riprova.
        </p>
      )}
      {!pending &&
        result &&
        result.rows.length > 0 &&
        (grouped
          ? groups
          : [{ key: "", title: "", entries: result.rows, count: result.total }]
        ).map(({ key, title, entries, count }) => (
          <div key={key}>
            {grouped && (
              <h3 className="catalog-group">
                {title} ({count})
                {!result.counts && pages > 1 ? " in questa pagina" : ""}
              </h3>
            )}
            <ul aria-label={title || "Risultati del compendio"}>
              {entries.map((r) => (
                <li key={JSON.stringify([r.source, r.version, r.entry])}>
                  <div>
                    {local && r.token && <TokenPreview path={r.token} />}
                    <strong>{r.label}</strong>
                    <p>{r.description}</p>
                  </div>
                  <div className="catalog-origin">
                    {!grouped && <span>{category(r.category)}</span>}
                    <details>
                      <summary>
                        {r.source} · {r.edition}
                      </summary>
                      {manuals[r.source.split("-")[0]]} · v{r.version} ·{" "}
                      {r.entry}
                    </details>
                  </div>
                  {local && <CatalogDetail row={r} />}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}
