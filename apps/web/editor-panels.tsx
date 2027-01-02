import type { SupabaseClient } from "@supabase/supabase-js";
import { lazy, Suspense, useState } from "react";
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
  used,
  regrid,
  align,
}: {
  step: number;
  /** Of the picture, in pixels. */
  width: number;
  /** Some campaign already has pieces on this map. */
  used?: boolean;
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
          Le linee si possono spostare solo finché la mappa non ha muri o segni e
          nessuna campagna la usa.
        </p>
      )}
      {used && (
        <p className="editor-warning">
          Una campagna usa già questa mappa. Se cambi le caselle, lì le pedine
          tornano da collocare.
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
  cid: string | null;
  mid: string;
  step: number;
  revision: number;
  take: (plan: Plan) => void;
  say: (message: string) => void;
}) {
  const [busy, wait] = useState(false);
  // The database keeps the last hundred.
  const first = Math.max(1, revision - 99);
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
            Riprendi una versione, da {first} a {revision}
            <input
              type="number"
              name="version"
              min={first}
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
