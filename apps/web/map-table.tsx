import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  squares,
  type AtlasRow,
  type MapRow,
  type Prepared,
} from "../../packages/domain/library-map";
import type { Plan } from "../../packages/domain/plan-edit";

import { picture } from "./library-picture";
import { Relic } from "./relics";
import { loadArtwork } from "./static-catalog";

export const Editor = lazy(async () => ({
  default: (await import("./editor")).Editor,
}));

/** Null when the image cannot be read. Those made here are freed on leaving. */
export function useImage(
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
export const original = (path: string) => async () =>
  URL.createObjectURL(
    new Blob([await loadArtwork(path)], { type: "image/webp" }),
  );

export function Thumb({ path }: { path?: string }) {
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

/** One picture as it is, to look at. */
export function Picture({ path, label }: { path: string; label: string }) {
  const src = useImage(original(path), path);
  if (src === undefined) return <p role="status">Caricamento della mappa…</p>;
  if (src === null)
    return <p role="alert">Mappa non disponibile. Riaprila per riprovare.</p>;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer">
      <img alt={label} src={src} />
    </a>
  );
}

/** Lays the squares of the table over those drawn on the map. */
function Grid({
  row,
  step,
  db,
  done,
}: {
  row: MapRow;
  step: number;
  db: SupabaseClient;
  done: () => void;
}) {
  const { x, y, w, width } = row.library;
  const side = (step * w) / width;
  const src = useImage(original(row.library.dm), row.library.dm);
  const [size, measure] = useState<{ w: number; h: number }>();
  const [across, count] = useState("");
  const [left, right] = useState(x / side);
  const [top, down] = useState(y / side);
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const n = Number(across.replace(",", "."));
  const valid = size && n >= 1 && n <= 400 && size.w / n >= 1;
  const square = valid ? size.w / n : 0;
  if (src === null)
    return <p role="alert">Mappa non disponibile. Riaprila per riprovare.</p>;
  return (
    <form
      className="map-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        const { step, ...image } = squares(size.w, size.h, n, left, top);
        wait(true);
        warn("");
        try {
          const { error } = await db.rpc("align_map", {
            cid: null,
            mid: row.id,
            image,
            step,
          });
          if (!error) return done();
          warn(
            error.code === "PT409"
              ? "Questa mappa ha già muri o pedine: la griglia non si può più spostare. Togli prima ciò che hai preparato."
              : "Griglia non salvata. Riprova.",
          );
        } catch {
          warn("Griglia non salvata. Controlla la connessione.");
        } finally {
          wait(false);
        }
      }}
    >
      <p>
        Fai coincidere le linee con le caselle disegnate. Se la mappa non ha una
        griglia, scegli quante caselle deve avere.
      </p>
      <div className="map-filters">
        <label>
          Caselle in larghezza
          <input
            type="number"
            min={1}
            max={400}
            step="any"
            required
            value={across}
            onChange={(e) => count(e.target.value)}
          />
        </label>
        <label>
          Sposta le linee a destra
          <input
            type="range"
            min={0}
            max={0.99}
            step={0.01}
            value={left}
            onChange={(e) => right(Number(e.target.value))}
          />
        </label>
        <label>
          Sposta le linee in basso
          <input
            type="range"
            min={0}
            max={0.99}
            step={0.01}
            value={top}
            onChange={(e) => down(Number(e.target.value))}
          />
        </label>
      </div>
      {src === undefined && <p role="status">Caricamento della mappa…</p>}
      {src && (
        <div className="map-sheet">
          <img
            alt={"Griglia di " + row.title}
            src={src}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              measure({ w, h });
              count(String(Number((w / side).toFixed(3))));
            }}
          />
          {valid && (
            <svg viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
              <defs>
                <pattern
                  id={"squares" + row.id}
                  x={left * square}
                  y={top * square}
                  width={square}
                  height={square}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M${square} 0H0V${square}`}
                    fill="none"
                    stroke="#ffb03b"
                    strokeWidth={size.w / 500}
                  />
                </pattern>
              </defs>
              <rect
                width="100%"
                height="100%"
                fill={`url(#squares${row.id})`}
              />
            </svg>
          )}
        </div>
      )}
      {message && <p role="alert">{message}</p>}
      <button disabled={busy || !valid}>Usa questa griglia</button>
    </form>
  );
}

/** Everything a master does on a map before playing it. It holds for all its campaigns. */
export function Prepare({
  row,
  db,
  fresh,
  bring,
  onAligned,
  onClose,
}: {
  row: AtlasRow & { library: Prepared };
  db: SupabaseClient;
  /** The grid is still to be found. */
  fresh?: boolean;
  /** At the table: what puts the map there, once it is saved. */
  bring?: () => Promise<string | undefined>;
  onAligned: () => void;
  onClose: () => void;
}) {
  const { x, y, w, h, dm } = row.library;
  const [aligning, align] = useState(!!fresh);
  const [step, find] = useState<number>();
  const [version, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const src = useImage(
    () => picture(row.library, "dm"),
    [dm, x, y, w, h].join(),
    false,
  );
  useEffect(() => {
    let active = true;
    void db
      .rpc("plan_draft", { cid: null, mid: row.id })
      .then(({ data, error }) => {
        if (!active) return;
        fail(!!error);
        find((data?.[0]?.data as Plan | undefined)?.step ?? 50);
      });
    return () => {
      active = false;
    };
  }, [db, row.id, version]);
  const framed = (inside: ReactNode) =>
    bring ? (
      <div className="board-empty grid-first">
        <h2>{row.title}</h2>
        {inside}
        <button type="button" onClick={onClose}>
          Annulla
        </button>
      </div>
    ) : (
      <>{inside}</>
    );
  if (src === null || failed)
    return framed(
      <p role="alert">Mappa non disponibile. Riaprila per riprovare.</p>,
    );
  if (src === undefined || step === undefined)
    return framed(<p role="status">Caricamento della mappa…</p>);
  if (aligning)
    return framed(
      <>
        <Grid
          key={version}
          {...{ row, step, db }}
          done={() => {
            align(false);
            find(undefined);
            refresh((n) => n + 1);
            onAligned();
          }}
        />
        <button type="button" onClick={() => align(false)}>
          Lascia la griglia com’è
        </button>
      </>,
    );
  return (
    <Suspense fallback={<p role="status">Apro l’editor…</p>}>
      <Editor
        key={version + src}
        cid={null}
        mid={row.id}
        title={row.title}
        src={src}
        db={db}
        used={row.campaigns > 0}
        bring={bring}
        onAlign={() => align(true)}
        onClose={onClose}
      />
    </Suspense>
  );
}
