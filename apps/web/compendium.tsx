import { Relic } from "./relics";
import { hasLibrary as preview, searchCatalog } from "./static-catalog";
import { CatalogDetail } from "./catalog-detail";
import { TokenPreview } from "./catalog-art";
import { groupResults } from "./catalog-groups";
import { reveal } from "./reveal";
import { calm } from "./graphics";
import { readBooks } from "./manuals";
import { manuals } from "../../packages/domain/manuals";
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
/** Without a campaign it reads the manuals alone. */
type Props = {
  db: SupabaseClient;
  cid: string | null;
  /** Inside a campaign a player reads only what a player may know. */
  player?: boolean;
};
const category = (id: string) =>
  Object.hasOwn(kinds, id) ? kinds[id as keyof typeof kinds] : id;
// The ribbons that hang from the tome, for the categories used most.
const ribbons: [string, string, string][] = [
  [
    "spell",
    "Magie",
    "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z",
  ],
  [
    "monster",
    "Mostri",
    "M4 3l4 5h8l4-5v9q0 7-8 10q-8-3-8-10ZM8 13l3 1M16 13l-3 1M9 17l1.5 1.5L12 17l1.5 1.5L15 17",
  ],
  ["item", "Oggetti", "M9 2h6M10 2v6l-5 9q-1 4 3 4h8q4 0 3-4l-5-9V2M7 15h10"],
  ["class", "Classi", "M19 2l3 3L9 18l-3-3ZM4 13l7 7M6 17l-4 4"],
  ["race", "Specie", "M12 3a5 6 0 1 1 0 12a5 6 0 1 1 0-12ZM3 22q1-7 9-7t9 7"],
  ["background", "Background", "M5 3h11l3 3v15H5ZM8 9h8M8 13h8M8 17h5"],
  [
    "feat",
    "Talenti",
    "M12 2l3 7h7l-6 4.500l2.500 8L12 17l-6.500 4.500l2.500-8L2 9h7Z",
  ],
];
function Emblem({ kind }: { kind: string }) {
  const drawing = ribbons.find(([id]) => id === kind)?.[2];
  return (
    <svg className="emblem" viewBox="0 0 24 24" aria-hidden="true">
      <path d={drawing ?? "M5 3h14v18H5ZM8 7h8M8 11h8M8 15h5"} />
    </svg>
  );
}
const initial = { query: "", book: "", kind: "", page: 1 };

export function Compendium({ db, cid, player }: Props) {
  const [active, toggle] = useState(false);
  return (
    <details
      id="catalogo"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
      }}
    >
      <summary>
        <Relic name="catalogo" />
        Compendio
      </summary>
      <button type="button" onClick={() => reveal("schede")}>
        Vai alle schede
      </button>
      <button type="button" onClick={() => reveal("diario")}>
        Vai al diario
      </button>
      {active && (
        <Index key={cid} db={db} cid={cid} player={player} local={preview} />
      )}
    </details>
  );
}

/** The same tome, on its own page. */
export function Tome({ db }: { db: SupabaseClient }) {
  return <Index db={db} cid={null} local={preview} />;
}

/** The manuals of the campaign, beside the map. */
export function Shelf(props: Props) {
  return <Index {...props} local={preview} />;
}

function Index({ db, cid, player, local }: Props & { local: boolean }) {
  const [filters, change] = useState(initial);
  const [result, set] = useState<Page>();
  const [pending, wait] = useState(true);
  const [failed, fail] = useState(false);
  const [exporting, busy] = useState(false);
  const [exportError, warn] = useState(false);
  const request = useRef<AbortController | null>(null);
  // A sheet of paper crosses the spine whenever the page changes.
  const book = useRef<HTMLDivElement>(null);
  const shown = useRef(1);
  useEffect(() => {
    if (!result) return;
    const by = Math.sign(page - shown.current);
    shown.current = page;
    const sheet = book.current?.querySelector(".turning");
    if (!by || !sheet || calm()) return;
    sheet.animate(
      by > 0
        ? [
            { transform: "rotateY(0)", opacity: 1 },
            { transform: "rotateY(-180deg)", opacity: 1 },
          ]
        : [
            { transform: "rotateY(-180deg)", opacity: 1 },
            { transform: "rotateY(0)", opacity: 1 },
          ],
      { duration: 780, easing: "cubic-bezier(.45,.05,.3,1)" },
    );
  }, [result]);
  const { query, book: manual, kind, page } = filters;
  // Inside a campaign the static manuals follow the choice of its master.
  const chosen = useRef<ReturnType<typeof readBooks>>(undefined);
  const search = async (whole = false) => {
    if (cid && !chosen.current) {
      chosen.current = readBooks(db, cid);
      chosen.current.catch(() => (chosen.current = undefined));
    }
    const books = (await chosen.current) ?? null;
    return searchCatalog({ ...args, books, player }, whole);
  };
  const args = {
    cid,
    query: query.trim(),
    book: manual || null,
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
        ? await search()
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
  }, [filters, db, cid, local, player]);

  async function download() {
    const controller = new AbortController();
    request.current = controller;
    busy(true);
    warn(false);
    try {
      const { data, error } = local
        ? await search(true)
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
  if (manual) books.add(manual);
  if (kind) types.add(kind);
  const filtered = !!(query || manual || kind);
  const grouped = !!args.query && !kind;
  const groups =
    grouped && result ? groupResults(result.rows, result.counts) : [];
  return (
    <div className="catalog">
      {preview && (
        <p>
          {cid
            ? player
              ? "Regole, magie e oggetti dei manuali di questa campagna. Creature e avventure restano al master."
              : "Manuali scelti per questa campagna. Le schede dei personaggi usano tutti i 12 volumi."
            : "Manuali e avventure · Le schede usano questi stessi 12 volumi."}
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
            value={manual}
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
      {ribbons.some(([id]) => types.has(id)) && (
        <div className="ribbons" role="group" aria-label="Segnalibri">
          {ribbons
            .filter(([id]) => types.has(id))
            .map(([id, label]) => (
              <button
                key={id}
                aria-pressed={kind === id}
                onClick={() => update({ kind: kind === id ? "" : id })}
              >
                <Emblem kind={id} />
                {label}
              </button>
            ))}
        </div>
      )}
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
                  : cid
                    ? "Nessuna voce disponibile per questa campagna."
                    : "Nessuna voce disponibile. Apri il compendio da una campagna."}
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
      <div
        className={pending ? "tome waiting" : "tome"}
        ref={book}
        aria-busy={pending}
      >
        {result &&
          result.rows.length > 0 &&
          (grouped
            ? groups
            : [
                {
                  key: "",
                  title: "",
                  entries: result.rows,
                  count: result.total,
                },
              ]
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
                    <Emblem kind={r.category} />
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
        <span className="turning" aria-hidden="true" />
        {pages > 1 && page < pages && (
          <span
            className="corner"
            aria-hidden="true"
            onClick={() => !pending && update({ page: page + 1 })}
          />
        )}
        {page > 1 && (
          <span
            className="corner back"
            aria-hidden="true"
            onClick={() => !pending && update({ page: page - 1 })}
          />
        )}
      </div>
    </div>
  );
}
