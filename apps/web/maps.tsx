import { Suspense, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { uploaded, type MapRow } from "../../packages/domain/library-map";
import { Alignment } from "./landmarks";
import { LibraryMaps } from "./library-maps";
import { inline } from "./library-picture";
import { Editor, Picture, Prepare, Thumb } from "./map-table";
import { clearDiscarded, MapProblem, uploadMap } from "./map-upload";
import { Relic } from "./relics";

/** Maps saved in the database before the bucket was used. */
type Old = { id: string; title: string };
type Shown = { id: string; view: "dm" | "player" | "table"; fresh?: boolean };

function Upload({
  cid,
  db,
  done,
}: {
  cid: string;
  db: SupabaseClient;
  done: (id: string, squares?: number) => void;
}) {
  const [files, align] = useState<FormData>();
  const [revision, reset] = useState(0);
  const [title, name] = useState("");
  const [two, both] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  function resetAlignment() {
    align(undefined);
    reset((n) => n + 1);
  }
  return (
    <form
      onReset={() => {
        resetAlignment();
        name("");
        both(false);
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        const data = new FormData(form);
        wait(true);
        warn("");
        try {
          const { id, squares } = await uploadMap(db, cid, data);
          form.reset();
          done(id, squares);
        } catch (cause) {
          warn(
            cause instanceof MapProblem
              ? cause.message
              : "Elaborazione non riuscita. Controlla il file e i parametri di allineamento.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Mappa del master
        <input
          type="file"
          name="original"
          accept="image/png,image/jpeg,image/webp"
          required
          onChange={(e) => {
            resetAlignment();
            const file = e.target.files?.[0];
            if (file && !title.trim())
              name(
                file.name
                  .replace(/\.\w+$/, "")
                  .replace(/[_-]+/g, " ")
                  .trim()
                  .slice(0, 80),
              );
          }}
        />
      </label>
      <label>
        Titolo
        <input
          name="title"
          maxLength={80}
          required
          value={title}
          onChange={(e) => name(e.target.value)}
        />
      </label>
      <label>
        Versione giocatori, senza segreti (facoltativa)
        <input
          type="file"
          name="variant"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            resetAlignment();
            both(!!e.target.files?.length);
          }}
        />
      </label>
      {!two && (
        <small>
          Se la lasci vuota i giocatori vedranno la stessa immagine, solo nelle
          zone che riveli.
        </small>
      )}
      {two && (
        <details>
          <summary>Allinea la versione giocatori</summary>
          <p>
            Serve solo se le due immagini sono ritagliate o ruotate in modo
            diverso.
          </p>
          <button
            type="button"
            onClick={(e) =>
              align(files ? undefined : new FormData(e.currentTarget.form!))
            }
          >
            {files ? "Usa valori manuali" : "Allinea con punti comuni"}
          </button>
          {files && <Alignment files={files} />}
          <div key={revision} hidden={!!files}>
            <p>
              Rotazione attorno all’angolo superiore sinistro. Le aree esterne
              restano coperte.
            </p>
            {(
              [
                ["Scala", "scale", 0.05, 20, "1"],
                ["Rotazione in gradi", "angle", -360, 360, "0"],
                ["Spostamento orizzontale in pixel", "dx", -4096, 4096, "0"],
                ["Spostamento verticale in pixel", "dy", -4096, 4096, "0"],
              ] as const
            ).map(([label, field, min, max, value]) => (
              <label key={field}>
                {label}
                <input
                  type="number"
                  step="any"
                  name={field}
                  min={min}
                  max={max}
                  disabled={!!files}
                  defaultValue={value}
                />
              </label>
            ))}
          </div>
        </details>
      )}
      <label>
        Autore o licenza
        <input
          name="rights"
          required
          minLength={3}
          maxLength={500}
          defaultValue="Uso privato del gruppo"
        />
      </label>
      <label>
        <input required type="checkbox" />
        Posso usare questa mappa con il mio gruppo.
      </label>
      <button disabled={busy}>
        {busy ? "Caricamento…" : "Carica la mappa"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

/** The maps that a master adds to the campaign. Players never open them. */
function OwnMaps({
  cid,
  db,
  onScene,
}: {
  cid: string;
  db: SupabaseClient;
  onScene?: () => void;
}) {
  const [version, reload] = useState(0);
  const [rows, set] = useState<MapRow[]>();
  const [old, keep] = useState<Old[]>([]);
  const [failed, fail] = useState(false);
  const [shown, view] = useState<Shown>();
  const [src, show] = useState("");
  const [message, warn] = useState("");
  const viewer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([
      db.rpc("library_maps", { cid }),
      db.rpc("map_list", { cid }),
    ]).then(([maps, before]) => {
      if (!active) return;
      fail(!!maps.error || !!before.error);
      if (!maps.error) set((maps.data as MapRow[]).filter(uploaded));
      keep(before.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [db, cid, version]);
  useEffect(() => clearDiscarded(), []);
  const row = rows?.find((r) => r.id === shown?.id);
  const past = old.find((r) => r.id === shown?.id);
  useEffect(() => {
    show("");
    if (!past) return;
    let active = true;
    void db.rpc("map_image", { cid, mid: past.id }).then(({ data }) => {
      if (!active) return;
      if (data) show(inline(data));
      else warn("Mappa non disponibile. Riaprila per riprovare.");
    });
    return () => {
      active = false;
    };
  }, [db, cid, past?.id]);
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [shown?.id, shown?.view, !!row]);
  async function remove(map: Old) {
    if (!confirm("Eliminare «" + map.title + "»? Non si può recuperare."))
      return;
    warn("");
    const { error } = await db.rpc("delete_map", { cid, mid: map.id });
    if (error)
      warn(
        error.code === "PT409"
          ? "«" + map.title + "» è usata da una scena. Elimina prima la scena."
          : "Mappa non eliminata. Riprova.",
      );
    else {
      if (shown?.id === map.id) view(undefined);
      clearDiscarded();
      reload((n) => n + 1);
    }
  }
  return (
    <div className="library-maps">
      <p>
        Carica le tue mappe in PNG, JPEG o WebP, fino a 40 MiB. Restano private:
        solo i master della campagna le possono aprire.
      </p>
      <Upload
        cid={cid}
        db={db}
        done={(id, squares) => {
          warn("");
          view({ id, view: "table", fresh: !squares });
          reload((n) => n + 1);
        }}
      />
      {failed && (
        <p role="alert">
          Elenco non disponibile.{" "}
          <button type="button" onClick={() => reload((n) => n + 1)}>
            Riprova
          </button>
        </p>
      )}
      {message && <p role="alert">{message}</p>}
      <div ref={viewer}>
        {(row || past) && shown && (
          <section
            className="map-view"
            aria-label={(row ?? past)!.title}
            key={shown.id + shown.view}
          >
            <div className="view-title">
              <h4>{(row ?? past)!.title}</h4>
              <button type="button" onClick={() => view(undefined)}>
                Chiudi mappa
              </button>
            </div>
            {row && shown.view !== "table" && (
              <Picture
                path={row.library[shown.view]}
                label={
                  row.title +
                  (shown.view === "player"
                    ? " · versione giocatori"
                    : " · versione master")
                }
              />
            )}
            {row && shown.view === "table" && (
              <Prepare
                {...{ row, cid, db, onScene }}
                fresh={shown.fresh}
                onClose={() => view(undefined)}
                onAligned={() => reload((n) => n + 1)}
              />
            )}
            {past && src && (
              <Suspense fallback={<p role="status">Apro l’editor…</p>}>
                <Editor
                  {...{ cid, db, src, onScene }}
                  mid={past.id}
                  title={past.title}
                  onClose={() => view(undefined)}
                />
              </Suspense>
            )}
          </section>
        )}
      </div>
      {rows && !rows.length && !old.length && (
        <p>Non hai ancora caricato mappe in questa campagna.</p>
      )}
      <ul className="map-cards">
        {rows?.map((map) => (
          <li key={map.id}>
            <Thumb path={map.library.thumb} />
            <strong>{map.title}</strong>
            <div>
              <button
                type="button"
                className="to-table"
                aria-label={"Prepara " + map.title}
                onClick={() => view({ id: map.id, view: "table" })}
              >
                Prepara per il tavolo
              </button>
              <button
                type="button"
                aria-label={"Vedi " + map.title}
                onClick={() => view({ id: map.id, view: "dm" })}
              >
                Vedi
              </button>
              {map.library.player !== map.library.dm && (
                <button
                  type="button"
                  aria-label={"Versione giocatori di " + map.title}
                  onClick={() => view({ id: map.id, view: "player" })}
                >
                  Giocatori
                </button>
              )}
              <button
                type="button"
                aria-label={"Elimina " + map.title}
                onClick={() => void remove(map)}
              >
                Elimina
              </button>
            </div>
          </li>
        ))}
        {old.map((map) => (
          <li key={map.id}>
            <Thumb />
            <strong>{map.title}</strong>
            <small>Caricata con il vecchio archivio</small>
            <div>
              <button
                type="button"
                className="to-table"
                aria-label={"Prepara " + map.title}
                onClick={() => view({ id: map.id, view: "table" })}
              >
                Prepara per il tavolo
              </button>
              <button
                type="button"
                aria-label={"Elimina " + map.title}
                onClick={() => void remove(map)}
              >
                Elimina
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const shelves = { books: "Dei manuali", own: "Le tue" };
/** All the maps of a campaign, for its masters. */
export function Maps({
  version,
  ...props
}: {
  cid: string;
  db: SupabaseClient;
  /** Changes with the manuals of the campaign. */
  version: number;
  onScene?: () => void;
}) {
  const [open, toggle] = useState(false);
  const [shelf, choose] = useState<keyof typeof shelves>("books");
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="mappe" />
        Mappe
      </summary>
      {open && (
        <>
          <div className="map-shelves" role="group" aria-label="Quali mappe">
            {(Object.keys(shelves) as (keyof typeof shelves)[]).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={shelf === name}
                onClick={() => choose(name)}
              >
                {shelves[name]}
              </button>
            ))}
          </div>
          {shelf === "books" ? (
            <LibraryMaps {...props} version={version} />
          ) : (
            <OwnMaps {...props} />
          )}
        </>
      )}
    </details>
  );
}
