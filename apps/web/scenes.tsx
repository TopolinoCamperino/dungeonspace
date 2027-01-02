import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Prepared } from "../../packages/domain/library-map";
import { IconButton, type IconName } from "./board-icons";
import { visions } from "./board-fog";
import { Walls } from "./board-map";
import type { Plan } from "../../packages/domain/plan-edit";
import { inline, picture } from "./library-picture";
import { Thumb, useImage } from "./map-table";
import { Relic } from "./relics";
import { libraryMaps } from "./static-catalog";
import "./manuals.css";

export type Scene = {
  id: string;
  title: string;
  map_title: string;
  /** Its small picture, or the whole one for a map of the manuals. */
  picture: string | null;
  revision: number;
  latest: number;
  live: boolean;
  placed: number;
};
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

/** Puts a scene on the table. Returns what went wrong, if anything. */
export async function openScene(db: SupabaseClient, cid: string, sid: string) {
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
    : "Scena non aperta. Controlla la connessione e riprova.";
}

/** Pieces and doors of a scene that players are not seeing. */
function Arrange({
  scene,
  db,
  cid,
  icons,
  onChange,
}: {
  scene: Scene;
  icons?: boolean;
  db: SupabaseClient;
  cid: string;
  onChange: () => void;
}) {
  const [stage, set] = useState<Stage | null>();
  const [pieces, list] = useState<Piece[]>([]);
  const [selected, pick] = useState("");
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.all([
      db.rpc("read_scene", { cid, sid: scene.id }),
      db.rpc("cast_of", { cid }),
    ]).then(([read, all]) => {
      if (!active) return;
      set(read.error || all.error ? null : read.data);
      list(all.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [db, cid, scene.id, scene.revision]);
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
    return <p role="alert">Scena non disponibile. Riaprila per riprovare.</p>;
  if (!stage || !src) return <p role="status">Caricamento della scena…</p>;
  const { width, height, step, positions, opened } = stage;
  async function save(positions: Stage["positions"], opened: number[]) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc("arrange_scene", {
        cid,
        sid: scene.id,
        places: positions,
        doors: opened,
      });
      if (error) {
        warn(
          error.code === "PT409"
            ? "Questa scena è già al tavolo: continua da lì."
            : "Modifica non salvata. Riapri la scena e riprova.",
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
        { cid, sid: scene.id, ...change },
      );
      if (error) warn("Luce non cambiata. Riapri la scena e riprova.");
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
            porti la scena al tavolo.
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
            ? "Scena buia: i giocatori vedono solo ciò che è illuminato o entro la loro scurovisione."
            : "Scena illuminata: le luci della mappa non contano."}
          <Act
            icons={icons}
            icon="moon"
            words="Scena buia"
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
        aria-label={"Allestimento di " + scene.title}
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
            id={"stage" + scene.id}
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
        <rect width="100%" height="100%" fill={`url(#stage${scene.id})`} />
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

/**
 * The scenes of a campaign, for its masters. It stands on its own, in the
 * campaign or at the table. A new `version` reads the list again.
 */
export function Scenes({
  db,
  cid,
  version = 0,
  icons,
  onChange,
}: {
  db: SupabaseClient;
  cid: string;
  version?: number;
  /** Buttons without words, for the panel of the table. */
  icons?: boolean;
  /** The scene in play, or something about it, is no longer the same. */
  onChange?: () => void;
}) {
  const [rows, set] = useState<Scene[] | null>();
  const [tick, refresh] = useState(0);
  const [open, arrange] = useState("");
  const [renaming, rename] = useState("");
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const [thumbs, know] = useState<Map<string, string>>();
  useEffect(() => {
    let active = true;
    libraryMaps()
      .then((maps) => {
        if (active)
          know(
            new Map(maps.flatMap((m) => (m.thumb ? [[m.dm, m.thumb]] : []))),
          );
      })
      .catch(() => active && know(new Map()));
    return () => {
      active = false;
    };
  }, []);
  const viewer = useRef<HTMLDivElement>(null);
  const reload = useCallback(() => refresh((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    void db.rpc("scenes", { cid }).then(({ data, error }) => {
      if (active) set(error ? null : (data ?? []));
    });
    return () => {
      active = false;
    };
  }, [db, cid, version, tick]);
  const shown = rows?.find((scene) => scene.id === open && !scene.live);
  useEffect(() => {
    if (shown) viewer.current?.scrollIntoView({ block: "nearest" });
  }, [shown?.id]);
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
  if (rows === undefined) return <p role="status">Caricamento delle scene…</p>;
  if (rows === null)
    return (
      <p role="alert">
        Scene non disponibili.{" "}
        <button type="button" onClick={reload}>
          Riprova
        </button>
      </p>
    );
  return (
    <div className="scenes">
      <p>
        {rows.length
          ? "Porta al tavolo la scena che serve. Quella che lasci conserva pedine, porte aperte e viste, e la ritrovi com’era."
          : "Nessuna scena pronta. Scegli una mappa in Mappe, poi usa «Prepara la scena»."}
      </p>
      {message && <p role="alert">{message}</p>}
      <ul className="map-cards">
        {rows.map((scene) => (
          <li key={scene.id} className={scene.live ? "live" : undefined}>
            <Thumb
              path={
                (thumbs &&
                  scene.picture &&
                  (thumbs.get(scene.picture) ?? scene.picture)) ||
                undefined
              }
            />
            {renaming === scene.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const heading = String(
                    new FormData(e.currentTarget).get("heading"),
                  );
                  void run(async () => {
                    const { error } = await db.rpc("rename_scene", {
                      cid,
                      sid: scene.id,
                      heading,
                    });
                    if (error) return "Nome non salvato. Riprova.";
                    rename("");
                    if (scene.live) onChange?.();
                  });
                }}
              >
                <label>
                  Nome della scena
                  <input
                    name="heading"
                    required
                    autoFocus
                    maxLength={80}
                    defaultValue={scene.title}
                  />
                </label>
                <button disabled={busy}>Salva nome</button>
              </form>
            ) : (
              <strong>{scene.title}</strong>
            )}
            <small>
              {scene.live && <em>Al tavolo ora · </em>}
              {scene.map_title !== scene.title && scene.map_title + " · "}
              {scene.placed === 1
                ? "1 pedina in campo"
                : scene.placed + " pedine in campo"}
            </small>
            <div>
              {!scene.live && (
                <Act
                  icons={icons}
                  icon="put"
                  words="Porta al tavolo"

                  className="to-table"
                  disabled={busy}
                  label={"Porta al tavolo " + scene.title}
                  onClick={() =>
                    void run(async () => {
                      const problem = await openScene(db, cid, scene.id);
                      if (!problem) onChange?.();
                      return problem;
                    })
                  }
                />
              )}
              {scene.latest > scene.revision && (
                <Act
                  icons={icons}
                  icon="refresh"
                  words="Usa l’ultima versione della mappa"

                  className="to-table"
                  disabled={busy}
                  label={"Aggiorna la mappa di " + scene.title}
                  onClick={() =>
                    void run(async () => {
                      const { error } = await db.rpc("update_scene", {
                        cid,
                        sid: scene.id,
                        version: scene.latest,
                      });
                      if (error)
                        return error.code === "PT409"
                          ? "Concludi lo scontro prima di cambiare la griglia."
                          : "Mappa non aggiornata. Riprova.";
                      if (scene.live) onChange?.();
                    })
                  }
                />
              )}
              {!scene.live && (
                <Act
                  icons={icons}
                  icon="pawn"
                  words="Allestisci"

                  label={"Allestisci " + scene.title}
                  aria-pressed={open === scene.id}
                  onClick={() => arrange(open === scene.id ? "" : scene.id)}
                />
              )}
              <Act
                icons={icons}
                icon="write"
                words="Rinomina"

                label={"Rinomina " + scene.title}
                onClick={() => rename(renaming === scene.id ? "" : scene.id)}
              />
              {!scene.live && (
                <>
                  <Act
                    icons={icons}
                    icon="trash"
                    words="Elimina"

                    disabled={busy}
                    label={"Elimina " + scene.title}
                    onClick={() => {
                      if (
                        !confirm(
                          "Eliminare la scena «" +
                            scene.title +
                            "»? La mappa e le schede restano.",
                        )
                      )
                        return;
                      void run(async () => {
                        const { error } = await db.rpc("delete_scene", {
                          cid,
                          sid: scene.id,
                        });
                        if (error) return "Scena non eliminata. Riprova.";
                      });
                    }}
                  />
                </>
              )}
            </div>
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
                onClick={() => arrange("")}
              />
            </div>
            <Arrange
              key={shown.id + shown.revision}
              {...{ db, cid, icons }}
              scene={shown}
              onChange={reload}
            />
          </section>
        )}
      </div>
    </div>
  );
}

/** The same list as a chapter of the campaign desk. */
export function SceneChapter(props: {
  db: SupabaseClient;
  cid: string;
  version: number;
}) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="scene" />
        Scene
      </summary>
      {open && <Scenes {...props} />}
    </details>
  );
}
