import type { SupabaseClient } from "@supabase/supabase-js";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  isDoor,
  isLight,
  lookOf,
  most,
  type Draft,
  type Edge,
  type Gap,
  type Plan,
} from "../../packages/domain/plan-edit";
import { Icon, IconButton, type IconName } from "./board-icons";
import { gapsOf } from "./editor-paint";
import { squares } from "./editor-stage";
import { ImportPlan } from "./import-plan";
import { openScene } from "./scenes";
const Preview = lazy(async () => ({
  default: (await import("./preview")).Preview,
}));

const count = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);

/** What may let eyes and pieces through, and what is on the map. */
export function Check({
  draft,
  look,
  mend,
}: {
  draft: Draft;
  look: (gap: Gap) => void;
  mend: (gap: Gap, how: "wall" | "door") => void;
}) {
  const gaps = gapsOf(draft.edges);
  const solid = draft.edges.filter((e) => !isLight(e));
  const doors = solid.filter(isDoor).length;
  return (
    <>
      <p>
        {gaps.length
          ? "Da qui passano vista e pedine. Chiudi il buco o mettici una porta."
          : "Nessuna fessura fra i muri disegnati."}
      </p>
      {gaps.map((gap, i) => (
        <div className="editor-row" key={gap.a.x + "," + gap.a.y}>
          <button type="button" onClick={() => look(gap)}>
            Fessura {i + 1}, {squares(gap.d / 60)}
          </button>
          <IconButton
            icon="gap"
            label={"Chiudi la fessura " + (i + 1)}
            onClick={() => mend(gap, "wall")}
          />
          <IconButton
            icon="door"
            label={"Metti una porta nella fessura " + (i + 1)}
            onClick={() => mend(gap, "door")}
          />
        </div>
      ))}
      <p>
        {count(solid.length - doors, "tratto di muro", "tratti di muro")},{" "}
        {count(doors, "porta", "porte")},{" "}
        {count(draft.edges.length - solid.length, "luce", "luci")},{" "}
        {count(draft.marks.length, "segno", "segni")}. Il massimo è{" "}
        {most.toLocaleString("it")} tratti.
      </p>
    </>
  );
}

export function Squares({
  step,
  width,
  regrid,
  align,
}: {
  step: number;
  /** Of the picture, in pixels. */
  width: number;
  regrid: (step: number) => void;
  /** Also moves the lines. Only while nothing is drawn. */
  align?: () => void;
}) {
  const across = width / step;
  return (
    <>
      <p>Fai coincidere le linee con le caselle disegnate.</p>
      <label>
        Caselle in larghezza
        <input
          type="number"
          min={1}
          max={400}
          step="any"
          key={step}
          defaultValue={Number(across.toFixed(3))}
          onBlur={(event) => {
            const n = Number(event.currentTarget.value);
            if (n >= 1 && n <= 400 && Math.abs(n - across) > 0.0005)
              regrid(Math.max(1, width / n));
          }}
          onKeyDown={(event) =>
            event.key === "Enter" && event.currentTarget.blur()
          }
        />
      </label>
      {align ? (
        <button type="button" onClick={align}>
          Sposta anche le linee
        </button>
      ) : (
        <p>
          Le linee si possono spostare solo finché la mappa non ha muri, segni o
          scene.
        </p>
      )}
    </>
  );
}

/** Measures of what is chosen, mostly for the view from above. */
export function Measures({
  edges,
  update,
}: {
  edges: Edge[];
  update: (change: Partial<Edge>) => void;
}) {
  const [first] = edges;
  if (!first || edges.some(isLight))
    return <p>Scegli uno o più muri sulla mappa.</p>;
  const id = [edges.length, first.a.x, first.a.y, first.b.x].join();
  return (
    <div key={id}>
      <label>
        Materiale
        <input
          defaultValue={first.material}
          maxLength={40}
          onBlur={(event) =>
            event.currentTarget.value !== first.material &&
            update({ material: event.currentTarget.value })
          }
        />
      </label>
      <label>
        Altezza in caselle
        <input
          type="number"
          min={0.1}
          max={20}
          step={0.1}
          defaultValue={first.height}
          onBlur={(event) => {
            const n = Number(event.currentTarget.value);
            if (n !== first.height)
              update({ height: Math.min(20, Math.max(0.1, n || 2)) });
          }}
        />
      </label>
      <label>
        Spessore in caselle
        <select
          value={first.width}
          onChange={(event) => update({ width: Number(event.target.value) })}
        >
          {[...new Set([0.05, 0.1, 0.2, 0.3, 0.5, 1, first.width])]
            .sort((a, b) => a - b)
            .map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("it")}
              </option>
            ))}
        </select>
      </label>
      {edges.every((e) => ["door", "secret"].includes(lookOf(e))) && (
        <label className="tick">
          <input
            type="checkbox"
            checked={first.hinge}
            onChange={(event) => update({ hinge: event.target.checked })}
          />
          Cerniera dall’altra parte
        </label>
      )}
    </div>
  );
}

/** Versions already saved, and walls drawn with another program. */
export function Past({
  db,
  cid,
  mid,
  step,
  revision,
  take,
  say,
}: {
  db: SupabaseClient;
  cid: string;
  mid: string;
  step: number;
  revision: number;
  take: (plan: Plan) => void;
  say: (message: string) => void;
}) {
  const [busy, wait] = useState(false);
  return (
    <>
      {revision > 1 ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const version = Number(
              new FormData(event.currentTarget).get("version"),
            );
            wait(true);
            try {
              const { data } = await db.rpc("plan_version", {
                cid,
                mid,
                version,
              });
              if (!data) return say("Versione non disponibile");
              take(data);
              say("Versione " + version + " ripresa. Si può annullare");
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Riprendi una versione, da 1 a {revision}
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
      ) : (
        <p>Qui trovi le versioni salvate, quando ce n’è più di una.</p>
      )}
      <ImportPlan step={step} apply={take} />
    </>
  );
}

/** Takes the map to a scene, and the scene to the table. */
export function ToTable({
  db,
  cid,
  mid,
  title,
  save,
  gaps,
  check,
  onScene,
}: {
  db: SupabaseClient;
  cid: string;
  mid: string;
  title: string;
  save: () => Promise<number | undefined>;
  gaps: number;
  check: () => void;
  onScene?: () => void;
}) {
  const [scenes, list] = useState<{ id: string; title: string }[]>([]);
  const [target, aim] = useState("");
  const [changed, refresh] = useState(0);
  const [busy, wait] = useState(false);
  const [message, tell] = useState("");
  useEffect(() => {
    let current = true;
    void db.rpc("scenes", { cid }).then(({ data }) => {
      if (!current) return;
      const here = (
        (data ?? []) as { id: string; title: string; map_id: string }[]
      ).filter((scene) => scene.map_id === mid);
      list(here);
      if (!changed && here.length === 1) aim(here[0].id);
    });
    return () => {
      current = false;
    };
  }, [db, cid, mid, changed]);
  async function stage(name: string, open: boolean) {
    const version = await save();
    if (!version) return tell("Bozza non salvata: la scena resta com’era.");
    let sid = target;
    const { data, error } = target
      ? await db.rpc("update_scene", { cid, sid, version })
      : await db.rpc("add_scene", { cid, mid, heading: name, version });
    if (error)
      return tell(
        error.code === "PT409"
          ? "Concludi lo scontro prima di cambiare la griglia della scena."
          : error.code === "PT422"
            ? "Hai raggiunto il limite di 200 scene."
            : "Scena non preparata. Una mappa del vecchio archivio ha bisogno della versione giocatori: caricala di nuovo.",
      );
    if (!target) sid = data;
    refresh((n) => n + 1);
    onScene?.();
    aim(sid);
    if (!open)
      return tell(
        target ? "Scena aggiornata." : "Scena pronta: la trovi in Scene.",
      );
    const problem = await openScene(db, cid, sid);
    tell(problem ?? "Scena al tavolo.");
    if (!problem) onScene?.();
  }
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        wait(true);
        tell("");
        try {
          await stage(String(data.get("scene") ?? ""), data.has("open"));
        } catch {
          tell("Scena non preparata. Controlla la connessione.");
        } finally {
          wait(false);
        }
      }}
    >
      {gaps > 0 && (
        <p className="editor-warning">
          {count(gaps, "fessura lascia", "fessure lasciano")} passare vista e
          pedine.{" "}
          <button type="button" onClick={check}>
            Guarda
          </button>
        </p>
      )}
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
      <label className="tick">
        <input type="checkbox" name="open" />
        Mostrala subito al tavolo
      </label>
      <button className="lit" disabled={busy}>
        {target ? "Aggiorna la scena" : "Prepara la scena"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}

export function Solid({ src, plan }: { src: string; plan?: Plan }) {
  return (
    <>
      <p>Trascina per girare attorno alla mappa.</p>
      {plan && (
        <Suspense fallback={<p role="status">Caricamento…</p>}>
          <Preview src={src} plan={plan} />
        </Suspense>
      )}
    </>
  );
}

const advice: [IconName, string, string][] = [
  [
    "room",
    "Stanza",
    "Trascina a occhio attorno a una stanza: ogni lato va sul muro disegnato.",
  ],
  [
    "pen",
    "Muro a punti",
    "Un clic per angolo, anche impreciso. Invio o doppio clic per finire.",
  ],
  [
    "free",
    "Mano libera",
    "Ripassa un muro alla buona: si raddrizza, si aggancia e si chiude.",
  ],
  [
    "trace",
    "Segui il disegno",
    "Clicca un muro e poi un punto più avanti: la linea lo ricalca. Utile nelle grotte.",
  ],
  [
    "door",
    "Porta o finestra",
    "Passa su un muro: si misura da sola e lo apre. Trascina per scegliere quanto è larga.",
  ],
  [
    "wand",
    "Automatismi",
    "Cercano muri e porte, chiudono le fessure e raddrizzano. Decidi tu cosa tenere.",
  ],
];
export function Guide() {
  return (
    <>
      {advice.map(([icon, title, text]) => (
        <div className="editor-advice" key={title}>
          <Icon name={icon} size={26} />
          <strong>{title}</strong>
          <span>{text}</span>
        </div>
      ))}
      <dl>
        <dt>Rotella</dt>
        <dd>zoom verso il puntatore</dd>
        <dt>Tasto destro</dt>
        <dd>menù del muro. Trascinando sposta la vista</dd>
        <dt>Alt</dt>
        <dd>disegna senza aggancio</dd>
        <dt>Maiusc</dt>
        <dd>tiene la linea a 45°, o sceglie più cose</dd>
        <dt>N e B</dt>
        <dd>scelgono il muro dopo e quello prima. Le frecce lo spostano</dd>
        <dt>Ctrl A</dt>
        <dd>sceglie tutti i muri</dd>
      </dl>
    </>
  );
}
