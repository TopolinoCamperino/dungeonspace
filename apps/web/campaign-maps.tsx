import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LibraryMap, Prepared } from "../../packages/domain/library-map";
import { bookOf, included, manuals } from "../../packages/domain/manuals";
import { IconButton, type IconName } from "./board-icons";
import { visions } from "./board-fog";
import { Walls } from "./board-map";
import type { Plan } from "../../packages/domain/plan-edit";
import { inline, picture } from "./library-picture";
import type { Bare } from "./map-ready";
import { readBooks } from "./manuals";
import { Thumb, useImage } from "./map-table";
import { Relic } from "./relics";
import { libraryMaps } from "./static-catalog";
import "./manuals.css";

/** A map that a master can bring to the table of this campaign. */
export type CampaignMap = {
  id: string;
  /** Its state here: pieces, doors, fog. Missing until it is used. */
  scene: string | null;
  title: string;
  /** Its small picture, or the whole one for a map of the manuals. */
  picture: string | null;
  live: boolean;
  placed: number;
  /** Prepared by who is asking, not by another master. */
  mine: boolean;
  /** Without it the editor comes first. */
  edited: boolean;
};
/** One map may still have more than one state, from when they were scenes. */
const keyOf = (map: CampaignMap) => map.scene ?? map.id;
type Place = { x: number; y: number; shared: boolean };
type Stage = Plan & {
  map: string;
  library: Prepared | null;
  width: number;
  height: number;
  positions: Record<string, Place>;
  opened: number[];
  /** Missing on a database older than this page. */
  dark?: boolean;
  own?: boolean;
  recall?: boolean;
};
type Vision = { own?: boolean; recall?: boolean };
type Piece = { id: string; label: string; size: number; party: boolean };

/** At the table a button is an icon, on the page of the campaign its words. */
function Act({
  icons,
  icon,
  words,
  label,
  ...rest
}: {
  icons?: boolean;
  icon: IconName;
  words: string;
  label?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return icons ? (
    <IconButton {...rest} icon={icon} label={label ?? words} tip={words} />
  ) : (
    <button type="button" {...rest} aria-label={label}>
      {words}
    </button>
  );
}

/** Gets a map ready here, with its latest walls, and gives its state. */
const ready = (
  db: SupabaseClient,
  cid: string,
  map: Pick<CampaignMap, "id" | "scene">,
) => db.rpc("stage_map", { cid, mid: map.id, sid: map.scene });

/** Puts a map on the table. Returns what went wrong, if anything. */
export async function openMap(
  db: SupabaseClient,
  cid: string,
  map: Pick<CampaignMap, "id" | "scene">,
) {
  const made = await ready(db, cid, map);
  if (made.error)
    return made.error.code === "PT422"
      ? "Questa campagna usa già 200 mappe. Azzera quelle che non servono."
      : "Mappa non aperta. Controlla la connessione e riprova.";
  const sid = made.data as string;
  const now = await db.rpc("scene_version", { cid });
  const { error } = now.error
    ? now
    : await db.rpc("open_scene", {
        cid,
        sid,
        expected: now.data?.[0]?.generation ?? 0,
      });
  if (!error) return;
  return error.code === "PT409"
    ? "Il tavolo è occupato: concludi lo scontro in corso, poi riprova."
    : "Mappa non aperta. Controlla la connessione e riprova.";
}

/** Pieces and doors of a map that players are not seeing. */
function Arrange({
  map,
  db,
  cid,
  icons,
  onChange,
}: {
  map: CampaignMap;
  icons?: boolean;
  db: SupabaseClient;
  cid: string;
  onChange: () => void;
}) {
  const [scene, settle] = useState("");
  const [stage, set] = useState<Stage | null>();
  const [pieces, list] = useState<Piece[]>([]);
  const [selected, pick] = useState("");
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: sid, error } = await ready(db, cid, map);
      const [read, all] = await Promise.all([
        error ? { data: null } : db.rpc("read_scene", { cid, sid }),
        db.rpc("cast_of", { cid }),
      ]);
      if (!active) return;
      settle(sid ?? "");
      set(all.error ? null : read.data);
      list(all.data ?? []);
    })().catch(() => active && set(null));
    return () => {
      active = false;
    };
  }, [db, cid, map.id]);
  const src = useImage(
    stage
      ? async () => {
          if (stage.library) return picture(stage.library, "dm");
          const { data } = await db.rpc("map_image", { cid, mid: stage.map });
          if (!data) throw Error();
          return inline(data);
        }
      : undefined,
    stage?.map ?? "",
    false,
  );
  if (stage === null || src === null)
    return <p role="alert">Mappa non disponibile. Riaprila per riprovare.</p>;
  if (!stage || !src) return <p role="status">Caricamento della mappa…</p>;
  const { width, height, step, positions, opened } = stage;
  async function save(positions: Stage["positions"], opened: number[]) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc("arrange_scene", {
        cid,
        sid: scene,
        places: positions,
        doors: opened,
      });
      if (error) {
        warn(
          error.code === "PT409"
            ? "Questa mappa è già al tavolo: continua da lì."
            : "Modifica non salvata. Riapri la mappa e riprova.",
        );
        if (error.code === "PT409") onChange();
        return;
      }
      set((now) => now && { ...now, positions, opened });
      onChange();
    } catch {
      warn("Modifica non salvata. Controlla la connessione.");
    } finally {
      wait(false);
    }
  }
  async function dim(change: { dark: boolean } | Vision) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc(
        "dark" in change ? "set_dark" : "set_vision",
        { cid, sid: scene, ...change },
      );
      if (error) warn("Luce non cambiata. Riapri la mappa e riprova.");
      else set((now) => now && { ...now, ...change });
    } catch {
      warn("Luce non cambiata. Controlla la connessione.");
    } finally {
      wait(false);
    }
  }
  const columns = Math.floor(width / step + 1e-9),
    rows = Math.floor(height / step + 1e-9);
  function put(x: number, y: number) {
    const at = pieces.find(
      ({ id, size }) =>
        positions[id] &&
        x >= positions[id].x &&
        x < positions[id].x + size &&
        y >= positions[id].y &&
        y < positions[id].y + size,
    );
    if (at) return pick(at.id === selected ? "" : at.id);
    const piece = pieces.find((p) => p.id === selected);
    if (!piece || x < 0 || y < 0) return;
    if (x + piece.size > columns || y + piece.size > rows)
      return warn("Qui la pedina esce dalla mappa.");
    void save(
      {
        ...positions,
        [selected]: {
          x,
          y,
          shared: positions[selected]?.shared ?? piece.party,
        },
      },
      opened,
    );
  }
  const token = pieces.find((p) => p.id === selected);
  const place = token && positions[token.id];
  const without = (id: string) =>
    Object.fromEntries(Object.entries(positions).filter(([key]) => key !== id));
  return (
    <div className="scene-stage">
      {pieces.length ? (
        <>
          <p>
            Scegli una pedina, poi la sua casella. Tocca il segno di una porta
            per aprirla o chiuderla. I giocatori non vedono nulla finché non
            porti la mappa al tavolo.
          </p>
          <div className="scene-pieces" role="group" aria-label="Pedine">
            {pieces.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={p.id === selected}
                onClick={() => pick(p.id === selected ? "" : p.id)}
              >
                {p.label}
                <small>
                  {positions[p.id]
                    ? `${positions[p.id].x + 1} · ${positions[p.id].y + 1}`
                    : "Da collocare"}
                </small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          Non ci sono ancora pedine. Aggiungile al tavolo, in Pedine, poi torna
          qui per metterle sulla mappa.
        </p>
      )}
      {token && place && (
        <p className="scene-piece">
          {token.label}{" "}
          {place.shared
            ? "sarà visibile a chi ha scoperto la zona."
            : "resterà nascosta agli altri giocatori."}
          <Act
            icons={icons}
            icon={place.shared ? "unseen" : "eye"}
            words={place.shared ? "Nascondi" : "Mostra"}
            disabled={busy}
            onClick={() =>
              void save(
                {
                  ...positions,
                  [token.id]: { ...place, shared: !place.shared },
                },
                opened,
              )
            }
          />
          <Act
            icons={icons}
            icon="leave"
            words="Togli dalla mappa"
            disabled={busy}
            onClick={() => void save(without(token.id), opened)}
          />
        </p>
      )}
      {stage.library && stage.dark !== undefined && (
        <p className="scene-piece">
          {stage.dark
            ? "Mappa buia: i giocatori vedono solo ciò che è illuminato o entro la loro scurovisione."
            : "Mappa illuminata: le sue luci non contano."}
          <Act
            icons={icons}
            icon="moon"
            words="Mappa buia"
            aria-pressed={stage.dark}
            disabled={busy}
            onClick={() => void dim({ dark: !stage.dark })}
          />
          {stage.dark &&
            stage.own !== undefined &&
            visions.map(({ key, icon, label }) => (
              <Act
                key={key}
                icons={icons}
                icon={icon}
                words={label}
                aria-pressed={stage[key]}
                disabled={busy}
                onClick={() => void dim({ [key]: !stage[key] })}
              />
            ))}
        </p>
      )}
      {message && <p role="alert">{message}</p>}
      <svg
        aria-label={"Allestimento di " + map.title}
        viewBox={`0 0 ${width} ${height}`}
        style={{ cursor: selected ? "crosshair" : "default" }}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          put(
            Math.floor(((e.clientX - box.left) * width) / box.width / step),
            Math.floor(((e.clientY - box.top) * height) / box.height / step),
          );
        }}
      >
        <image width={width} height={height} href={src} />
        <defs>
          <pattern
            id={"stage" + scene}
            width={step}
            height={step}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M${step} 0H0V${step}`}
              stroke="#fff9"
              strokeWidth={step / 28}
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#stage${scene})`} />
        <Walls
          plan={stage}
          opened={opened}
          onDoor={(door) =>
            void save(
              positions,
              opened.includes(door)
                ? opened.filter((i) => i !== door)
                : [...opened, door],
            )
          }
        />
        {pieces.map((p) => {
          const at = positions[p.id];
          return (
            at && (
              <g
                key={p.id}
                className={
                  "scene-token" +
                  (p.id === selected ? " selected" : "") +
                  (at.shared ? "" : " hidden")
                }
                transform={`translate(${(at.x + p.size / 2) * step} ${(at.y + p.size / 2) * step}) scale(${step * p.size})`}
              >
                <title>{p.label}</title>
                <circle r=".42" />
                <text textAnchor="middle" y=".16" fontSize=".46">
                  {p.label.slice(0, 1)}
                </text>
              </g>
            )
          );
        })}
      </svg>
    </div>
  );
}

const page = 12;
/** The maps without walls: bringing one to the table opens the editor first. */
function Unprepared({
  rows,
  manual,
  icons,
  busy,
  onBare,
}: {
  rows: CampaignMap[];
  manual: LibraryMap[];
  icons?: boolean;
  busy: boolean;
  onBare: (map: Bare) => void;
}) {
  const [query, search] = useState("");
  const [count, show] = useState(page);
  const owned = new Set(rows.map((map) => map.picture));
  const words = query.trim().toLowerCase();
  const found = [
    ...rows
      .filter((map) => !map.edited)
      .map((map) => ({
        key: map.id,
        picture: manual.find((m) => m.dm === map.picture)?.thumb ?? map.picture,
        from: "Una delle tue mappe",
        bare: { title: map.title, id: map.id } as Bare,
      })),
    ...manual
      .filter((map) => !owned.has(map.dm))
      .map((map) => ({
        key: map.dm,
        picture: map.thumb ?? null,
        from: manuals[bookOf(map.source)] + " · " + map.chapter,
        bare: { title: map.title, manual: map } as Bare,
      })),
  ].filter(({ bare, from }) =>
    (bare.title + " " + from).toLowerCase().includes(words),
  );
  if (!found.length && !words) return null;
  return (
    <section className="unprepared" aria-label="Mappe da preparare">
      <h4>Da preparare</h4>
      <p>
        Portandone una al tavolo si apre l’Editor. I giocatori continuano a
        vedere la mappa di prima finché non la salvi.
      </p>
      <label>
        Cerca una mappa da preparare
        <input
          type="search"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            show(page);
          }}
        />
      </label>
      {!found.length && <p role="status">Nessuna mappa con questo nome.</p>}
      <ul className="map-cards">
        {found.slice(0, count).map(({ key, picture, from, bare }) => (
          <li key={key}>
            <Thumb path={picture ?? undefined} />
            <strong>{bare.title}</strong>
            <small>{from}</small>
            <div>
              <Act
                icons={icons}
                icon="put"
                words="Prepara e porta al tavolo"
                label={"Prepara e porta al tavolo " + bare.title}
                disabled={busy}
                onClick={() => onBare(bare)}
              />
            </div>
          </li>
        ))}
      </ul>
      {count < found.length && (
        <button type="button" onClick={() => show(count + page)}>
          Mostra altre mappe ({found.length - count})
        </button>
      )}
    </section>
  );
}

/**
 * The maps ready for a campaign, for its masters. It stands on its own, in
 * the campaign or at the table.
 */
export function CampaignMaps({
  db,
  cid,
  icons,
  onChange,
  onPrepare,
  onBare,
}: {
  db: SupabaseClient;
  cid: string;
  /** Buttons without words, for the panel of the table. */
  icons?: boolean;
  /** The map in play, or something about it, is no longer the same. */
  onChange?: () => void;
  /** Goes where the maps get their walls. */
  onPrepare?: () => void;
  /** Opens the editor at the table, for a map without walls. */
  onBare: (map: Bare) => void;
}) {
  const [rows, set] = useState<CampaignMap[] | null>();
  const [tick, refresh] = useState(0);
  const [open, arrange] = useState<CampaignMap>();
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const [thumbs, know] = useState<Map<string, string>>();
  const [manual, stock] = useState<LibraryMap[]>([]);
  useEffect(() => {
    let active = true;
    libraryMaps()
      .then(async (maps) => {
        if (!active) return;
        know(new Map(maps.flatMap((m) => (m.thumb ? [[m.dm, m.thumb]] : []))));
        const books = await readBooks(db, cid);
        if (active) stock(maps.filter((m) => included(m.source, books)));
      })
      .catch(() => active && know((known) => known ?? new Map()));
    return () => {
      active = false;
    };
  }, [db, cid]);
  const viewer = useRef<HTMLDivElement>(null);
  const reload = useCallback(() => refresh((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    void db.rpc("campaign_maps", { cid }).then(({ data, error }) => {
      if (active) set(error ? null : (data ?? []));
    });
    return () => {
      active = false;
    };
  }, [db, cid, tick]);
  const shown = rows?.find(
    (map) =>
      !map.live &&
      map.id === open?.id &&
      (!open.scene || map.scene === open.scene),
  );
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  async function run(action: () => Promise<string | undefined>) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      warn((await action()) ?? "");
    } catch {
      warn("Operazione non riuscita. Controlla la connessione.");
    } finally {
      wait(false);
      reload();
    }
  }
  if (rows === undefined) return <p role="status">Caricamento delle mappe…</p>;
  if (rows === null)
    return (
      <p role="alert">
        Mappe non disponibili.{" "}
        <button type="button" onClick={reload}>
          Riprova
        </button>
      </p>
    );
  const usable = rows.filter((map) => map.edited);
  return (
    <div className="scenes">
      <p>
        {usable.length
          ? "Porta al tavolo la mappa che serve. Quella che lasci conserva pedine, porte aperte e viste, e la ritrovi com’era."
          : "Nessuna mappa pronta. Scegline una da preparare qui sotto, oppure preparala prima in Mappe, nella home."}
        {onPrepare && (
          <>
            {" "}
            <button type="button" onClick={onPrepare}>
              Prepara altre mappe
            </button>
          </>
        )}
      </p>
      {message && <p role="alert">{message}</p>}
      <ul className="map-cards">
        {usable.map((map) => (
          <li key={keyOf(map)} className={map.live ? "live" : undefined}>
            <Thumb
              path={
                (thumbs &&
                  map.picture &&
                  (thumbs.get(map.picture) ?? map.picture)) ||
                undefined
              }
            />
            <strong>{map.title}</strong>
            <small>
              {map.live && <em>Al tavolo ora · </em>}
              {!map.scene
                ? "Mai usata qui"
                : map.placed === 1
                  ? "1 pedina in campo"
                  : map.placed + " pedine in campo"}
              {!map.mine && " · di un altro master"}
            </small>
            {!map.live && (
              <div>
                <Act
                  icons={icons}
                  icon="put"
                  words="Porta al tavolo"
                  className="to-table"
                  disabled={busy}
                  label={"Porta al tavolo " + map.title}
                  onClick={() =>
                    void run(async () => {
                      const problem = await openMap(db, cid, map);
                      if (!problem) onChange?.();
                      return problem;
                    })
                  }
                />
                <Act
                  icons={icons}
                  icon="pawn"
                  words="Allestisci"
                  label={"Allestisci " + map.title}
                  aria-pressed={shown === map}
                  onClick={() => arrange(shown === map ? undefined : map)}
                />
                {map.scene && (
                  <Act
                    icons={icons}
                    icon={map.mine ? "erase" : "trash"}
                    words={map.mine ? "Azzera" : "Togli"}
                    disabled={busy}
                    label={(map.mine ? "Azzera " : "Togli ") + map.title}
                    onClick={() => {
                      if (
                        !confirm(
                          map.mine
                            ? `Azzerare «${map.title}» in questa campagna? Si perdono pedine, porte aperte e nebbia. Muri e luci restano.`
                            : `Togliere «${map.title}» da questa campagna? È di un altro master: solo dal suo account si può rimettere.`,
                        )
                      )
                        return;
                      void run(async () => {
                        const { error } = await db.rpc("delete_scene", {
                          cid,
                          sid: map.scene,
                        });
                        if (shown === map) arrange(undefined);
                        if (error) return "Operazione non riuscita. Riprova.";
                      });
                    }}
                  />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div ref={viewer}>
        {shown && (
          <section className="map-view" aria-label={shown.title}>
            <div className="view-title">
              <h4>{shown.title}</h4>
              <Act
                icons={icons}
                icon="close"
                words="Chiudi allestimento"
                onClick={() => arrange(undefined)}
              />
            </div>
            <Arrange
              key={keyOf(open!)}
              {...{ db, cid, icons }}
              map={shown}
              onChange={reload}
            />
          </section>
        )}
      </div>
      <Unprepared {...{ rows, manual, icons, busy, onBare }} />
    </div>
  );
}

/** The same list as a chapter of the campaign desk. */
export function MapChapter(props: {
  db: SupabaseClient;
  cid: string;
  onPrepare: () => void;
  onBare: (map: Bare) => void;
}) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="mappe" />
        Mappe
      </summary>
      {open && <CampaignMaps {...props} />}
    </details>
  );
}
