import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  frame,
  type AtlasRow,
  type LibraryMap,
  type Prepared,
} from "../../packages/domain/library-map";
import { bookOf, manuals } from "../../packages/domain/manuals";
import { measure } from "./library-picture";
import { Picture, Prepare, Thumb } from "./map-table";
import { dropMap, Ready, type Atlas } from "./maps";
import { libraryMaps } from "./static-catalog";

type Shown = {
  map: LibraryMap;
  version: "dm" | "player" | "table";
  /** Prepared just now: its grid may still be missing. */
  fresh?: boolean;
};
const page = 24;

/** Every map of the manuals. */
export function LibraryMaps({
  db,
  atlas: { rows = [], reload },
}: {
  db: SupabaseClient;
  atlas: Atlas;
}) {
  const [maps, set] = useState<LibraryMap[]>();
  const [only, restrict] = useState(false);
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
    let active = true;
    fail(false);
    libraryMaps()
      .then((all) => active && set(all))
      .catch(() => active && fail(true));
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  const ready = (map: LibraryMap) =>
    rows.find(
      (row): row is AtlasRow & { library: Prepared } =>
        row.library?.dm === map.dm,
    );
  const books = [...new Set(maps?.map((map) => bookOf(map.source)))].sort(
    (a, b) => manuals[a].localeCompare(manuals[b]),
  );
  const chosen = books.includes(book) ? book : "";
  const words = query.trim().toLowerCase();
  const found = (maps ?? [])
    .filter(
      (map) =>
        (!chosen || bookOf(map.source) === chosen) &&
        (!only || ready(map)?.edited) &&
        (map.title + " " + map.chapter).toLowerCase().includes(words),
    )
    .sort(
      (a, b) =>
        books.indexOf(bookOf(a.source)) - books.indexOf(bookOf(b.source)),
    );
  const close = () => {
    view(undefined);
    void reload();
  };
  async function forget(map: LibraryMap) {
    const problem = await dropMap(
      db,
      ready(map)!,
      `Togliere muri, luci e note da «${map.title}»? La mappa del manuale resta.`,
    );
    if (problem === undefined) return;
    warn(problem);
    if (!problem) close();
  }
  async function prepare(map: LibraryMap) {
    if (busy) return;
    if (ready(map)) return view({ map, version: "table" });
    wait(true);
    warn("");
    try {
      const { width, height } = await measure(map.dm);
      const { step, ...part } = frame(width, height, map.grid);
      const { error } = await db.rpc("add_library_map", {
        cid: null,
        heading: map.title.slice(0, 120),
        book: bookOf(map.source),
        image: { ...part, dm: map.dm, player: map.player ?? map.dm },
        step,
      });
      if (error) throw error;
      await reload();
      view({ map, version: "table", fresh: !map.grid });
    } catch {
      warn("Mappa non preparata. Controlla la connessione e riprova.");
    } finally {
      wait(false);
    }
  }

  return (
    <div className="library-maps">
      <p>
        Tutte le mappe dei manuali. Contengono segreti: se giochi in
        un’avventura, lasciale al tuo master.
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
            <option value="">Tutti i manuali</option>
            {books.map((id) => (
              <option key={id} value={id}>
                {manuals[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mostra
          <select
            value={only ? "ready" : ""}
            onChange={(e) => {
              restrict(!!e.target.value);
              show(page);
            }}
          >
            <option value="">Tutte le mappe</option>
            <option value="ready">Pronte per le campagne</option>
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
            <div className="view-title">
              <h4>{shown.map.title}</h4>
              <button type="button" onClick={close}>
                Chiudi mappa
              </button>
            </div>
            {shown.version === "table" && (
              <p>
                {shown.map.grid
                  ? "La griglia è già allineata a quella del manuale. "
                  : ""}
                Disegna muri, porte e luci: la mappa sarà pronta nelle tue campagne.
                {!shown.map.player &&
                  " Manca una versione per i giocatori: vedranno questa stessa immagine nelle zone che riveli."}
              </p>
            )}
            {shown.version === "table" && ready(shown.map) ? (
              <Prepare
                key={shown.map.dm}
                db={db}
                row={ready(shown.map)!}
                fresh={shown.fresh}
                onClose={close}
                onAligned={() => void reload()}
              />
            ) : (
              <Picture
                key={shown.map.dm + shown.version}
                path={
                  shown.version === "player"
                    ? (shown.map.player ?? shown.map.dm)
                    : shown.map.dm
                }
                label={
                  shown.map.title +
                  (shown.version === "player"
                    ? " · versione giocatori"
                    : " · originale")
                }
              />
            )}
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
            <Ready row={ready(map)} />
            <div>
              <button
                type="button"
                className="to-table"
                aria-label={"Muri e luci di " + map.title}
                disabled={busy}
                onClick={() => void prepare(map)}
              >
                Muri e luci
              </button>
              <button
                type="button"
                aria-label={"Vedi originale di " + map.title}
                onClick={() => view({ map, version: "dm" })}
              >
                Vedi originale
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
              {ready(map)?.edited && (
                <button
                  type="button"
                  aria-label={"Togli muri e luci da " + map.title}
                  onClick={() => void forget(map)}
                >
                  Togli muri e luci
                </button>
              )}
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
  );
}
