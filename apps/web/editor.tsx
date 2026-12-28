import {
  joined,
  moved,
  type MoveTarget,
} from "../../packages/domain/registration";
import { FindWalls, type Proposal } from "./find-walls";
import { ImportPlan } from "./import-plan";
import { openScene } from "./scenes";
import { lazy, Suspense } from "react";
const Preview = lazy(async () => ({
  default: (await import("./preview")).Preview,
}));
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
type Point = { x: number; y: number };
const kinds = {
  wall: "Muro",
  door: "Porta",
  secret: "Porta segreta",
  light: "Luce",
  obstacle: "Ostacolo",
};
type Edge = {
  a: Point;
  b: Point;
  kind: keyof typeof kinds;
  height: number;
  width: number;
  material: string;
  hinge: boolean;
};
/** Segments that the database accepts in a draft. */
const most = 1500;
export type Plan = { step: number; edges: Edge[] };
export function Editor({
  cid,
  mid,
  title,
  db,
  src,
  onScene,
}: {
  cid: string;
  mid: string;
  title: string;
  db: SupabaseClient;
  src: string;
  onScene?: () => void;
}) {
  const [size, resize] = useState<Point>(),
    [past, undo] = useState<Plan[]>([]),
    [future, redo] = useState<Plan[]>([]),
    [plan, set] = useState<Plan>({ step: 50, edges: [] }),
    [revision, rev] = useState<number>(),
    [message, warn] = useState("");
  const [mode, tool] = useState("wall"),
    [first, mark] = useState<Point>(),
    [snap, align] = useState(true),
    [index, pick] = useState(-1),
    [busy, wait] = useState(false);
  const [three, view] = useState(false);
  const [snapshot, saved] = useState<Plan>();
  const [scenes, list] = useState<{ id: string; title: string }[]>([]);
  const [target, aim] = useState("");
  const [changed, refresh] = useState(0);
  useEffect(() => {
    let current = true;
    void db.rpc("scenes", { cid }).then(({ data }) => {
      if (current)
        list(
          (
            (data ?? []) as { id: string; title: string; map_id: string }[]
          ).filter((scene) => scene.map_id === mid),
        );
    });
    return () => {
      current = false;
    };
  }, [db, cid, mid, changed]);
  const [clicks, press] = useState<Point[]>();
  const [proposal, offer] = useState<Proposal>();
  const edge = plan.edges[index];
  const [moving, move] = useState<MoveTarget>();
  const [invalidMove, rejectMove] = useState(false);
  const partner = edge
    ? plan.edges.findIndex((e, i) => i !== index && joined(edge, e) !== null)
    : -1;
  useEffect(() => {
    let current = true;
    void db.rpc("plan_draft", { cid, mid }).then(({ data, error }) => {
      if (!current) return;
      if (error) {
        warn("Bozza non disponibile.");
        return;
      }
      if (data?.length) {
        set(data[0].data);
        saved(data[0].data);
      }
      rev(data?.[0]?.revision ?? 0);
    });
    return () => {
      current = false;
    };
  }, [cid, mid, db]);
  function apply(next: Plan) {
    move(undefined);
    undo([...past.slice(-49), plan]);
    redo([]);
    set(next);
    warn("Modifiche da salvare");
  }
  /** The revision saved, or undefined when the draft was refused. */
  async function save() {
    const { data, error } = await db.rpc("save_plan", {
      cid,
      mid,
      expected: revision,
      plan,
    });
    if (error) {
      warn(
        plan.edges.length > most
          ? "La bozza ha " +
              plan.edges.length +
              " tratti e il massimo è " +
              most +
              ". Cancella quelli che non servono."
          : "Controlla la geometria e la versione della bozza.",
      );
      return;
    }
    rev(data);
    saved(plan);
    warn("Bozza salvata · v" + data);
    if (proposal && plan.edges.length) {
      // It helps to improve the search. The draft is safe even without it.
      void db
        .rpc("keep_proposal", { cid, mid, version: data, proposal })
        .then(() => undefined);
      offer(undefined);
    }
    return data as number;
  }
  async function stage(name: string, open: boolean) {
    const version = snapshot === plan && revision ? revision : await save();
    if (!version) return;
    let sid = target;
    const { data, error } = target
      ? await db.rpc("update_scene", { cid, sid, version })
      : await db.rpc("add_scene", { cid, mid, heading: name, version });
    if (error) {
      warn(
        error.code === "PT409"
          ? "Concludi lo scontro prima di cambiare la griglia della scena."
          : error.code === "PT422"
            ? "Hai raggiunto il limite di 200 scene."
            : "Scena non preparata. Una mappa del vecchio archivio ha bisogno della versione giocatori: caricala di nuovo.",
      );
      return;
    }
    if (!target) sid = data;
    refresh((n) => n + 1);
    onScene?.();
    aim(sid);
    if (!open) {
      warn(target ? "Scena aggiornata." : "Scena pronta: la trovi in Scene.");
      return;
    }
    const problem = await openScene(db, cid, sid);
    warn(problem ?? "Scena al tavolo.");
    if (!problem) onScene?.();
  }
  function update(change: Partial<Edge>) {
    apply({
      ...plan,
      edges: plan.edges.map((e, i) => (i === index ? { ...e, ...change } : e)),
    });
  }
  function click(x: number, y: number) {
    if (!size || revision === undefined) return;
    if (clicks) {
      if (clicks.length < 5) press([...clicks, { x, y }]);
      return;
    }
    const free = mode === "measure" || mode === "erase";
    const step = snap && (moving || !free) ? plan.step : 1;
    const p = {
      x: Math.min(size.x, Math.round(x / step) * step),
      y: Math.min(size.y, Math.round(y / step) * step),
    };
    if (moving && edge) {
      const next = moved(edge, moving, p, size);
      if (!next) {
        rejectMove(true);
        return;
      }
      update(next);
      return;
    }
    if (!first) {
      mark(p);
      return;
    }
    mark(undefined);
    const d = Math.hypot(first.x - p.x, first.y - p.y);
    if (!d) return;
    if (mode === "measure") {
      if (d >= 10) apply({ ...plan, step: d / 10 });
      else warn("Scegli una distanza di almeno 10 pixel.");
      return;
    }
    if (mode === "erase") {
      const within = ({ a, b }: Edge) => {
        const x = (a.x + b.x) / 2,
          y = (a.y + b.y) / 2;
        return (
          x >= Math.min(first.x, p.x) &&
          x <= Math.max(first.x, p.x) &&
          y >= Math.min(first.y, p.y) &&
          y <= Math.max(first.y, p.y)
        );
      };
      const edges = plan.edges.filter((edge) => !within(edge));
      const gone = plan.edges.length - edges.length;
      if (gone) {
        apply({ ...plan, edges });
        pick(-1);
      }
      warn(
        gone
          ? "Tratti cancellati: " + gone + ". Modifiche da salvare"
          : "Nessun tratto in questa zona.",
      );
      return;
    }
    apply({
      ...plan,
      edges: [
        ...plan.edges,
        {
          a: first,
          b: p,
          kind: mode as Edge["kind"],
          height: 2,
          width: 0.1,
          material: "Pietra",
          hinge: false,
        },
      ],
    });
    pick(plan.edges.length);
  }
  return (
    <div>
      <label>
        Strumento
        <select
          value={mode}
          onChange={(e) => {
            tool(e.target.value);
            move(undefined);
            mark(undefined);
          }}
        >
          <option value="measure">Misura 10 caselle</option>
          {Object.entries(kinds).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
          <option value="erase">Cancella una zona</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={snap}
          onChange={(e) => align(e.target.checked)}
        />
        Aggancia alla griglia
      </label>
      <p>
        {moving
          ? moving === "segment"
            ? "Indica il nuovo inizio per spostare tutto il segmento"
            : "Indica la nuova posizione dell’estremo evidenziato"
          : clicks
            ? "Clicca un muro colorato"
            : mode === "erase"
              ? first
                ? "Indica l’angolo opposto"
                : "Indica un angolo della zona da cancellare"
              : first
                ? "Indica la fine"
                : "Indica l’inizio"}{" "}
        · {plan.step.toFixed(2)} px per casella
      </p>
      {moving && (
        <>
          {invalidMove && (
            <p role="alert">
              Mantieni entrambi gli estremi sulla mappa e separati.
            </p>
          )}
          <button onClick={() => move(undefined)}>Annulla spostamento</button>
        </>
      )}
      <div style={{ position: "relative" }}>
        <img
          alt="Mappa privata"
          style={{ width: "100%", display: "block" }}
          src={src}
          onLoad={(e) =>
            resize({
              x: e.currentTarget.naturalWidth,
              y: e.currentTarget.naturalHeight,
            })
          }
        />
        {size && (
          <svg
            aria-label="Griglia di modifica della mappa"
            viewBox={"0 0 " + size.x + " " + size.y}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
            }}
            onClick={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              click(
                ((e.clientX - b.left) * size.x) / b.width,
                ((e.clientY - b.top) * size.y) / b.height,
              );
            }}
          >
            <defs>
              <pattern
                id={"grid" + mid}
                width={plan.step}
                height={plan.step}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={"M " + plan.step + " 0 H 0 V " + plan.step}
                  fill="none"
                  stroke="#fff8"
                  strokeWidth={size.x / 800}
                />
              </pattern>
            </defs>
            {snap && (
              <rect width="100%" height="100%" fill={"url(#grid" + mid + ")"} />
            )}
            {plan.edges.map((e, i) => (
              <line
                key={i}
                x1={e.a.x}
                y1={e.a.y}
                x2={e.b.x}
                y2={e.b.y}
                stroke={
                  i === index
                    ? "#ffa852"
                    : e.kind === "wall"
                      ? "#4fe3fd"
                      : "#f48ddb"
                }
                strokeWidth={Math.max(
                  e.width * plan.step,
                  size.x / (plan.edges.length > 150 && i !== index ? 300 : 150),
                )}
                onClick={(ev) => {
                  if (
                    !moving &&
                    !first &&
                    !clicks &&
                    !["measure", "erase"].includes(mode)
                  ) {
                    ev.stopPropagation();
                    pick(i);
                  }
                }}
              />
            ))}
            {moving && edge && (
              <circle
                cx={moving === "b" ? edge.b.x : edge.a.x}
                cy={moving === "b" ? edge.b.y : edge.a.y}
                r={size.x / 70}
                fill="white"
                stroke="#10161e"
                strokeWidth={size.x / 300}
              />
            )}
            {[...(first ? [first] : []), ...(clicks ?? [])].map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={size.x / 90} fill="orange" />
            ))}
          </svg>
        )}
      </div>
      <div className="plan-tools">
        <button
          disabled={!past.length}
          onClick={() => {
            redo([plan, ...future]);
            move(undefined);
            set(past[past.length - 1]);
            undo(past.slice(0, -1));
            mark(undefined);
            warn("Modifiche da salvare");
          }}
        >
          Annulla tratto
        </button>
        <button
          disabled={!future.length}
          onClick={() => {
            undo([...past, plan]);
            set(future[0]);
            move(undefined);
            redo(future.slice(1));
            mark(undefined);
            warn("Modifiche da salvare");
          }}
        >
          Ripeti
        </button>
        <button
          disabled={busy || revision === undefined}
          onClick={async () => {
            wait(true);
            try {
              await save();
            } finally {
              wait(false);
            }
          }}
        >
          Salva bozza
        </button>
        <button onClick={() => view(!three)}>
          {three ? "Chiudi anteprima" : "Anteprima 3D"}
        </button>
      </div>
      {edge && (
        <fieldset className="edge-tools">
          <legend>Tratto scelto</legend>
          {(["segment", "a", "b"] as const).map((target) => (
            <button
              key={target}
              aria-pressed={moving === target}
              onClick={() => {
                mark(undefined);
                rejectMove(false);
                move(moving === target ? undefined : target);
              }}
            >
              {target === "segment"
                ? "Sposta segmento"
                : target === "a"
                  ? "Sposta inizio"
                  : "Sposta fine"}
            </button>
          ))}
          <label>
            Segmento {index + 1}
            <select
              value={edge.kind}
              onChange={(e) => update({ kind: e.target.value as Edge["kind"] })}
            >
              {Object.entries(kinds).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Materiale
            <input
              value={edge.material}
              maxLength={40}
              onChange={(e) => update({ material: e.target.value })}
            />
          </label>
          <label>
            Altezza in caselle
            <input
              type="number"
              min={0.1}
              max={20}
              step={0.1}
              value={edge.height}
              onChange={(e) =>
                update({
                  height: Math.min(20, Math.max(0.1, Number(e.target.value))),
                })
              }
            />
          </label>
          <label>
            Spessore in caselle
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={edge.width}
              onChange={(e) => update({ width: Number(e.target.value) })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={edge.hinge}
              onChange={(e) => update({ hinge: e.target.checked })}
            />
            Cerniera alla fine
          </label>
          <button
            onClick={() => {
              const m = {
                x: (edge.a.x + edge.b.x) / 2,
                y: (edge.a.y + edge.b.y) / 2,
              };
              const edges = plan.edges.slice();
              edges.splice(index, 1, { ...edge, b: m }, { ...edge, a: m });
              apply({ ...plan, edges });
            }}
          >
            Dividi a metà
          </button>
          <button
            disabled={partner < 0}
            onClick={() => {
              const merged = joined(edge, plan.edges[partner]);
              if (!merged) return;
              apply({
                ...plan,
                edges: plan.edges
                  .map((e, i) => (i === index ? merged : e))
                  .filter((_, i) => i !== partner),
              });
              pick(partner < index ? index - 1 : index);
            }}
          >
            Unisci muro contiguo
          </button>
          <button
            onClick={() => {
              apply({
                ...plan,
                edges: plan.edges.filter((_, i) => i !== index),
              });
              pick(-1);
            }}
          >
            Elimina tratto
          </button>
        </fieldset>
      )}
      <FindWalls
        {...{ src, plan, clicks }}
        press={(points) => {
          mark(undefined);
          move(undefined);
          press(points);
        }}
        use={(next, found) => {
          apply(next);
          offer(found);
          pick(-1);
          mark(undefined);
          warn("Proposta sulla mappa: correggila, poi salva la bozza.");
        }}
      />
      <ImportPlan
        step={plan.step}
        apply={(next) => {
          apply(next);
          offer(undefined);
          pick(-1);
          mark(undefined);
        }}
      />
      {three && (
        <Suspense fallback={<p>Caricamento…</p>}>
          <Preview src={src} plan={plan} />
        </Suspense>
      )}
      {revision !== undefined && revision > 1 && (
        <details>
          <summary>Riprendi una versione salvata</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const version = Number(
                new FormData(e.currentTarget).get("version"),
              );
              const { data } = await db.rpc("plan_version", {
                cid,
                mid,
                version,
              });
              if (!data) return warn("Versione non disponibile.");
              pick(-1);
              mark(undefined);
              apply(data);
              offer(undefined);
              warn("Versione " + version + " ripresa: salvala per usarla.");
            }}
          >
            <label>
              Versione, da 1 a {revision}
              <input
                type="number"
                name="version"
                min={1}
                max={revision}
                required
                defaultValue={revision - 1}
                key={revision}
              />
            </label>
            <button disabled={busy}>Riprendi</button>
          </form>
        </details>
      )}
      {revision !== undefined && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            wait(true);
            try {
              await stage(String(data.get("scene") ?? ""), data.has("open"));
            } catch {
              warn("Scena non preparata. Controlla la connessione.");
            } finally {
              wait(false);
            }
          }}
        >
          <h4>Porta la mappa in una scena</h4>
          {scenes.length > 0 && (
            <label>
              Scena
              <select value={target} onChange={(e) => aim(e.target.value)}>
                <option value="">Nuova scena</option>
                {scenes.map((scene) => (
                  <option key={scene.id} value={scene.id}>
                    Aggiorna «{scene.title}»
                  </option>
                ))}
              </select>
            </label>
          )}
          {!target && (
            <label>
              Nome della scena
              <input
                name="scene"
                required
                maxLength={80}
                defaultValue={title.slice(0, 80)}
              />
            </label>
          )}
          <label>
            <input type="checkbox" name="open" />
            Mostrala subito al tavolo
          </label>
          <button disabled={busy}>
            {target ? "Aggiorna la scena" : "Prepara la scena"}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
