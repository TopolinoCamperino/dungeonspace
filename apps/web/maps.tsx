import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AtlasRow, Prepared } from "../../packages/domain/library-map";
import { Alignment } from "./landmarks";
import { LibraryMaps } from "./library-maps";
import { inline } from "./library-picture";
import { Editor, Picture, Prepare, Thumb } from "./map-table";
import { clearDiscarded, MapProblem, uploadMap } from "./map-upload";
import "./manuals.css";

type Shown = { id: string; view: "dm" | "player" | "table"; fresh?: boolean };

/** The maps of the account, and a way to read them again. */
export function useAtlas(db: SupabaseClient, open: boolean) {
  const [rows, set] = useState<AtlasRow[]>();
  const [failed, fail] = useState(false);
  const reload = useCallback(async () => {
    try {
      const { data, error } = await db.rpc("atlas");
      if (error) throw error;
      set(data ?? []);
      fail(false);
    } catch {
      fail(true);
    }
  }, [db]);
  // Somebody may have worked on them at a table in the meantime.
  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);
  return { rows, failed, reload };
}
export type Atlas = ReturnType<typeof useAtlas>;

/** Whether the campaigns can use a map, readable also without color. */
export const Ready = ({ row }: { row?: AtlasRow }) => (
  <small className={row?.edited ? "map-ready" : undefined}>
    {row?.edited ? "● Pronta per le campagne" : "○ Senza muri e luci"}
  </small>
);

/** Takes a map, or only what was prepared on it, away from the account. */
export async function dropMap(
  db: SupabaseClient,
  row: AtlasRow,
  question: string,
) {
  const where =
    row.campaigns === 1
      ? " Una campagna la usa: lì si perdono anche pedine e nebbia su questa mappa."
      : row.campaigns
        ? ` ${row.campaigns} campagne la usano: lì si perdono anche pedine e nebbia su questa mappa.`
        : "";
  if (!confirm(question + where + " Non si può recuperare.")) return;
  const { error } = await db.rpc("delete_map", { cid: null, mid: row.id });
  if (!error) clearDiscarded();
  return !error
    ? ""
    : error.code === "PT409"
      ? `«${row.title}» è al tavolo in una campagna. Porta prima al tavolo un’altra mappa.`
      : "Operazione non riuscita. Controlla la connessione e riprova.";
}

function Upload({
  uid,
  db,
  done,
}: {
  uid: string;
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
          const { id, squares } = await uploadMap(db, uid, data);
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

/** The maps that a master adds to its account. Players never open them. */
function OwnMaps({
  uid,
  db,
  atlas: { rows: all, failed, reload },
}: {
  uid: string;
  db: SupabaseClient;
  atlas: Atlas;
}) {
  // The maps of the manuals are on the other shelf. The oldest ones have their
  // picture in the database.
  const rows = all?.filter(
    ({ library }) => !library || library.dm.startsWith("campaign/"),
  );
  const [shown, view] = useState<Shown>();
  const [src, show] = useState("");
  const [message, warn] = useState("");
  const viewer = useRef<HTMLDivElement>(null);
  useEffect(() => clearDiscarded(), []);
  const row = rows?.find((r) => r.id === shown?.id);
  const past = row && !row.library ? row.id : undefined;
  useEffect(() => {
    show("");
    if (!past) return;
    let active = true;
    void db.rpc("map_image", { cid: null, mid: past }).then(({ data }) => {
      if (!active) return;
      if (data) show(inline(data));
      else warn("Mappa non disponibile. Riaprila per riprovare.");
    });
    return () => {
      active = false;
    };
  }, [db, past]);
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [shown?.id, shown?.view, !!row]);
  const close = () => {
    view(undefined);
    void reload();
  };
  async function remove(map: AtlasRow) {
    const problem = await dropMap(db, map, "Eliminare «" + map.title + "»?");
    if (problem === undefined) return;
    warn(problem);
    if (problem) return;
    if (shown?.id === map.id) view(undefined);
    void reload();
  }
  return (
    <div className="library-maps">
      <details className="add-map" open={rows && !rows.length}>
        <summary>Carica una mappa</summary>
        <p>
          Carica le tue mappe in PNG, JPEG o WebP, fino a 40 MiB. Restano
          private: le aprono solo il tuo account e i master delle campagne in
          cui le usi.
        </p>
        <Upload
          uid={uid}
          db={db}
          done={(id, squares) => {
            warn("");
            void reload().then(() =>
              view({ id, view: "table", fresh: !squares }),
            );
          }}
        />
      </details>
      {failed && (
        <p role="alert">
          Elenco non disponibile.{" "}
          <button type="button" onClick={() => void reload()}>
            Riprova
          </button>
        </p>
      )}
      {message && <p role="alert">{message}</p>}
      <div ref={viewer}>
        {row && shown && (
          <section
            className="map-view"
            aria-label={row.title}
            key={shown.id + shown.view}
          >
            <div className="view-title">
              <h4>{row.title}</h4>
              <button type="button" onClick={close}>
                Chiudi mappa
              </button>
            </div>
            {row.library && shown.view !== "table" && (
              <Picture
                path={row.library[shown.view]}
                label={
                  row.title +
                  (shown.view === "player"
                    ? " · versione giocatori"
                    : " · originale")
                }
              />
            )}
            {row.library && shown.view === "table" && (
              <Prepare
                db={db}
                row={row as AtlasRow & { library: Prepared }}
                fresh={shown.fresh}
                onClose={close}
                onAligned={() => void reload()}
              />
            )}
            {past &&
              src &&
              (shown.view === "table" ? (
                <Suspense fallback={<p role="status">Apro l’editor…</p>}>
                  <Editor
                    {...{ db, src }}
                    cid={null}
                    mid={past}
                    title={row.title}
                    used={row.campaigns > 0}
                    onClose={close}
                  />
                </Suspense>
              ) : (
                <img alt={row.title + " · originale"} src={src} />
              ))}
          </section>
        )}
      </div>
      {rows && !rows.length && <p>Non hai ancora caricato mappe.</p>}
      <ul className="map-cards">
        {rows?.map((map) => (
          <li key={map.id}>
            <Thumb path={map.library?.thumb} />
            <strong>{map.title}</strong>
            {!map.library && <small>Caricata con il vecchio archivio</small>}
            <Ready row={map} />
            <div>
              <button
                type="button"
                className="to-table"
                aria-label={"Prepara " + map.title}
                onClick={() => view({ id: map.id, view: "table" })}
              >
                Prepara
              </button>
              <button
                type="button"
                aria-label={"Vedi originale di " + map.title}
                onClick={() => view({ id: map.id, view: "dm" })}
              >
                Vedi originale
              </button>
              {map.library && map.library.player !== map.library.dm && (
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
      </ul>
    </div>
  );
}

const shelves = { books: "Dei manuali", own: "Le tue" };
/** The maps of the account. What is prepared here is ready in all its campaigns. */
export function Maps({
  db,
  uid,
  open,
}: {
  db: SupabaseClient;
  uid: string;
  /** The room is the one in view. */
  open: boolean;
}) {
  const [shelf, choose] = useState<keyof typeof shelves>("books");
  const atlas = useAtlas(db, open);
  return (
    <div className="map-room">
      <p>
        Con «Prepara» disegni muri, porte, luci e note. Da quel momento la mappa
        è pronta in tutte le campagne di cui sei master.
      </p>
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
        <LibraryMaps db={db} atlas={atlas} />
      ) : (
        <OwnMaps {...{ db, uid, atlas }} />
      )}
    </div>
  );
}
