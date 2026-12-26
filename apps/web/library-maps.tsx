import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  frame,
  type LibraryMap,
  type Prepared,
} from "../../packages/domain/library-map";
import { bookOf, included, manuals } from "../../packages/domain/manuals";
import { Editor } from "./editor";
import { measure, picture } from "./library-picture";
import { readBooks } from "./manuals";
import { Relic } from "./relics";
import { libraryMaps, loadArtwork } from "./static-catalog";

type Row = { id: string; title: string; library: Prepared };
type Shown = { map: LibraryMap; version: "dm" | "player" | "table" };
const page = 24;

/** Null when the image cannot be read. Those made here are freed on leaving. */
function useImage(
  load: (() => Promise<string>) | undefined,
  key: string,
  own = true,
) {
  const [src, set] = useState<string | null>();
  useEffect(() => {
    if (!load) return;
    let active = true,
      made: string | undefined;
    set(undefined);
    load()
      .then((url) => {
        if (active) set((made = url));
        else if (own) URL.revokeObjectURL(url);
      })
      .catch(() => active && set(null));
    return () => {
      active = false;
      if (own && made) URL.revokeObjectURL(made);
    };
    // The key names the image that the function loads.
  }, [key]);
  return src;
}
const original = (path: string) => async () =>
  URL.createObjectURL(
    new Blob([await loadArtwork(path)], { type: "image/webp" }),
  );

function Thumb({ path }: { path?: string }) {
  const place = useRef<HTMLSpanElement>(null);
  const [near, come] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      come(true);
      observer.disconnect();
    });
    if (place.current) observer.observe(place.current);
    return () => observer.disconnect();
  }, []);
  const src = useImage(
    near && path ? original(path) : undefined,
    near ? (path ?? "") : "",
  );
  return (
    <span ref={place} className="map-thumb" aria-hidden="true">
      {src ? <img src={src} alt="" /> : <Relic name="mappe" />}
    </span>
  );
}

function View({
  shown: { map, version },
  prepared,
  cid,
  db,
}: {
  shown: Shown;
  prepared?: Row;
  cid: string;
  db: SupabaseClient;
}) {
  const table = version === "table" && prepared;
  const path = version === "player" ? (map.player ?? map.dm) : map.dm;
  const src = useImage(
    table ? () => picture(prepared.library, "dm") : original(path),
    version + path,
    !table,
  );
  if (src === undefined) return <p role="status">Caricamento della mappa…</p>;
  if (src === null)
    return <p role="alert">Mappa non disponibile. Riaprila per riprovare.</p>;
  if (table) return <Editor cid={cid} mid={prepared.id} src={src} db={db} />;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer">
      <img
        alt={
          map.title +
          (version === "player"
            ? " · versione giocatori"
            : " · versione master")
        }
        src={src}
      />
    </a>
  );
}

/** Every map of the manuals chosen for the campaign. */
export function LibraryMaps({
  db,
  cid,
  version,
}: {
  db: SupabaseClient;
  cid: string;
  version: number;
}) {
  const [open, toggle] = useState(false);
  const [maps, set] = useState<LibraryMap[]>();
  const [rows, list] = useState<Row[]>([]);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [query, search] = useState("");
  const [book, filter] = useState("");
  const [count, show] = useState(page);
  const [shown, view] = useState<Shown>();
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const viewer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    let active = true;
    fail(false);
    Promise.all([
      libraryMaps(),
      readBooks(db, cid),
      db.rpc("library_maps", { cid }),
    ])
      .then(([all, books, saved]) => {
        if (!active) return;
        set(all.filter((map) => included(map.source, books)));
        list(saved.data ?? []);
      })
      .catch(() => active && fail(true));
    return () => {
      active = false;
    };
  }, [db, cid, open, version, attempt]);
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  const books = [...new Set(maps?.map((map) => bookOf(map.source)))].sort(
    (a, b) => manuals[a].localeCompare(manuals[b]),
  );
  const chosen = books.includes(book) ? book : "";
  const words = query.trim().toLowerCase();
  const found = (maps ?? [])
    .filter(
      (map) =>
        (!chosen || bookOf(map.source) === chosen) &&
        (map.title + " " + map.chapter).toLowerCase().includes(words),
    )
    .sort(
      (a, b) =>
        books.indexOf(bookOf(a.source)) - books.indexOf(bookOf(b.source)),
    );
  const ready = (map: LibraryMap) =>
    rows.find((row) => row.library.dm === map.dm);

  async function prepare(map: LibraryMap) {
    if (busy) return;
    if (ready(map)) return view({ map, version: "table" });
    wait(true);
    warn("");
    try {
      const { width, height } = await measure(map.dm);
      const { step, ...part } = frame(width, height, map.grid);
      const { error } = await db.rpc("add_library_map", {
        cid,
        heading: map.title.slice(0, 120),
        book: bookOf(map.source),
        image: { ...part, dm: map.dm, player: map.player ?? map.dm },
        step,
      });
      if (error) throw error;
      const saved = await db.rpc("library_maps", { cid });
      if (saved.error) throw saved.error;
      list(saved.data ?? []);
      view({ map, version: "table" });
    } catch {
      warn("Mappa non preparata. Controlla la connessione e riprova.");
    } finally {
      wait(false);
    }
  }

  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="mappe" />
        Mappe dei manuali
      </summary>
      {open && (
        <div className="library-maps">
          <p>
            Tutte le mappe dei manuali scelti per la campagna. Questa raccolta è
            solo del master.
          </p>
          <div className="map-filters">
            <label>
              Cerca una mappa
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  show(page);
                }}
              />
            </label>
            <label>
              Manuale
              <select
                value={chosen}
                onChange={(e) => {
                  filter(e.target.value);
                  show(page);
                }}
              >
                <option value="">Tutti i manuali scelti</option>
                {books.map((id) => (
                  <option key={id} value={id}>
                    {manuals[id]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {failed ? (
            <p role="alert">
              Mappe non disponibili.{" "}
              <button type="button" onClick={() => retry((n) => n + 1)}>
                Riprova
              </button>
            </p>
          ) : (
            <p role="status">
              {!maps
                ? "Caricamento delle mappe…"
                : found.length === 1
                  ? "1 mappa"
                  : found.length + " mappe"}
            </p>
          )}
          {message && <p role="alert">{message}</p>}
          <div ref={viewer}>
            {shown && (
              <section className="map-view" aria-label={shown.map.title}>
                <h4>{shown.map.title}</h4>
                <button type="button" onClick={() => view(undefined)}>
                  Chiudi mappa
                </button>
                {shown.version === "table" && (
                  <p>
                    {shown.map.grid
                      ? "La griglia è già allineata a quella del manuale."
                      : "Questa mappa non ha una griglia nota: misurala con «Misura 10 caselle»."}{" "}
                    Aggiungi muri e porte se servono, salva la bozza e pubblica
                    la revisione.
                    {!shown.map.player &&
                      " Manca una versione per i giocatori: vedranno questa stessa immagine nelle zone che riveli."}
                  </p>
                )}
                <View
                  key={shown.map.dm + shown.version}
                  shown={shown}
                  prepared={ready(shown.map)}
                  cid={cid}
                  db={db}
                />
              </section>
            )}
          </div>
          <ul className="map-cards">
            {found.slice(0, count).map((map) => (
              <li key={map.dm}>
                <Thumb path={map.thumb} />
                <strong>{map.title}</strong>
                <small>
                  {manuals[bookOf(map.source)]} · {map.chapter}
                </small>
                <div>
                  <button
                    type="button"
                    aria-label={"Vedi " + map.title}
                    onClick={() => view({ map, version: "dm" })}
                  >
                    Vedi
                  </button>
                  {map.player && (
                    <button
                      type="button"
                      aria-label={"Versione giocatori di " + map.title}
                      onClick={() => view({ map, version: "player" })}
                    >
                      Giocatori
                    </button>
                  )}
                  <button
                    type="button"
                    className="to-table"
                    aria-label={
                      (ready(map) ? "Riprendi " : "Prepara ") + map.title
                    }
                    disabled={busy}
                    onClick={() => void prepare(map)}
                  >
                    {ready(map) ? "Riprendi" : "Prepara per il tavolo"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {count < found.length && (
            <button type="button" onClick={() => show(count + page)}>
              Mostra altre mappe ({found.length - count})
            </button>
          )}
        </div>
      )}
    </details>
  );
}
