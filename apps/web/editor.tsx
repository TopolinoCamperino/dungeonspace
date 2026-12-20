import {
  joined,
  moved,
  type MoveTarget,
} from "../../packages/domain/registration";
import { ImportPlan } from "./import-plan";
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
export type Plan = { step: number; edges: Edge[] };
export function Editor({
  cid,
  mid,
  db,
  src,
}: {
  cid: string;
  mid: string;
  db: SupabaseClient;
  src: string;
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
  function update(change: Partial<Edge>) {
    apply({
      ...plan,
      edges: plan.edges.map((e, i) => (i === index ? { ...e, ...change } : e)),
    });
  }
  function click(x: number, y: number) {
    if (!size || revision === undefined) return;
    const step = snap && (moving || mode !== "measure") ? plan.step : 1;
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
          : first
            ? "Indica la fine"
            : "Indica l’inizio"}{" "}
        · {plan.step.toFixed(2)} px per casella
      </p>
      {moving && (
        <>
          {invalidMove && (
            <p role="alert">Mantieni entrambi gli estremi sulla mappa e separati.</p>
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
                strokeWidth={Math.max(e.width * plan.step, size.x / 150)}
                onClick={(ev) => {
                  if (!moving && !first && mode !== "measure") {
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
            {first && (
              <circle cx={first.x} cy={first.y} r={size.x / 90} fill="orange" />
            )}
          </svg>
        )}
      </div>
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
      {edge && (
        <>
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
        </>
      )}
      <button
        disabled={busy || revision === undefined}
        onClick={async () => {
          wait(true);
          try {
            const { data, error } = await db.rpc("save_plan", {
              cid,
              mid,
              expected: revision,
              plan,
            });
            if (error)
              warn("Controlla la geometria e la versione della bozza.");
            else {
              rev(data);
              saved(plan);
              warn("Bozza salvata · v" + data);
            }
          } finally {
            wait(false);
          }
        }}
      >
        Salva bozza
      </button>
      <ImportPlan
        step={plan.step}
        apply={(next) => {
          apply(next);
          pick(-1);
          mark(undefined);
        }}
      />
      <button onClick={() => view(!three)}>
        {three ? "Chiudi anteprima" : "Anteprima 3D"}
      </button>
      {three && (
        <Suspense fallback={<p>Caricamento…</p>}>
          <Preview src={src} plan={plan} />
        </Suspense>
      )}
      {revision !== undefined && revision > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const version = Number(
              new FormData(e.currentTarget).get("version"),
            );
            if (
              !confirm(
                "Pubblicare la revisione salvata " +
                  version +
                  "? Verifica la variante giocatori. La nuova scena azzera posizioni, aperture e viste condivise. Le schede restano disponibili.",
              )
            )
              return;
            wait(true);
            try {
              const current = await db.rpc("scene_version", { cid });
              if (current.error) {
                warn("Versione non disponibile.");
                return;
              }
              const { error } = await db.rpc("publish_plan", {
                cid,
                mid,
                version,
                expected: current.data?.[0]?.generation ?? 0,
              });
              warn(
                error
                  ? "Pubblicazione rifiutata. Verifica variante e revisione."
                  : "Revisione pubblicata · v" + version,
              );
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Revisione salvata da pubblicare o ripristinare
            <input
              key={revision}
              type="number"
              name="version"
              min={1}
              max={revision}
              required
              defaultValue={revision}
            />
          </label>
          <button disabled={busy || snapshot !== plan}>
            Pubblica revisione
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
