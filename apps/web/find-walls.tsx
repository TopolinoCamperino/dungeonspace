import { useEffect, useRef, useState } from "react";
import { engine, type Found } from "../../packages/domain/walls";
import type { Spot } from "../../packages/domain/raster";
import type { Plan } from "./editor";

/** What was proposed, to keep it beside the draft that the master makes of it. */
export type Proposal = Plan & { engine: number; clicks: Spot[] };

async function pixels(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Memoria insufficiente");
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const drawn = ({ walls, doors }: Found): Plan["edges"] =>
  [
    ...walls.map(
      (ends) => ({ ends, kind: "wall", material: "Pietra" }) as const,
    ),
    ...doors.map(
      (ends) => ({ ends, kind: "door", material: "Legno" }) as const,
    ),
  ].map(({ ends: [a, b], ...edge }) => ({
    ...edge,
    a,
    b,
    height: 2,
    width: 0.1,
    hinge: false,
  }));

const count = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);

/** Looks for walls and doors in the drawing. The master corrects the result. */
export function FindWalls({
  src,
  plan,
  clicks,
  press,
  use,
}: {
  src: string;
  plan: Plan;
  /** Walls pressed on the map to show their colour, while they are asked. */
  clicks?: Spot[];
  press: (clicks?: Spot[]) => void;
  use: (plan: Plan, proposal: Proposal) => void;
}) {
  const worker = useRef<Worker | undefined>(undefined);
  const [running, run] = useState(false),
    [found, set] = useState<Proposal>(),
    [message, warn] = useState("");
  const stop = () => {
    worker.current?.terminate();
    worker.current = undefined;
    run(false);
  };
  useEffect(() => () => worker.current?.terminate(), []);
  // A proposal belongs to the squares it was made with.
  useEffect(() => set(undefined), [plan.step]);

  function take(proposal: Proposal, before: Plan["edges"]) {
    set(undefined);
    use({ step: plan.step, edges: [...before, ...proposal.edges] }, proposal);
  }
  async function search(clicks: Spot[]) {
    stop();
    press(undefined);
    set(undefined);
    warn("");
    run(true);
    const { step } = plan,
      mine = new Worker(new URL("./walls-worker.ts", import.meta.url), {
        type: "module",
      });
    worker.current = mine;
    const fail = () => {
      if (worker.current !== mine) return;
      stop();
      warn("Ricerca non riuscita. Riprova da un computer con più memoria.");
    };
    mine.onerror = fail;
    mine.onmessage = ({ data }: MessageEvent<Found>) => {
      if (worker.current !== mine) return;
      stop();
      const edges = drawn(data);
      if (!edges.length)
        return warn(
          "Nessun muro riconosciuto. Se i muri sono colorati, indicane uno.",
        );
      warn(
        "Trovati " +
          count(data.walls.length, "tratto di muro", "tratti di muro") +
          " e " +
          count(data.doors.length, "porta", "porte") +
          ".",
      );
      set({ engine, step, clicks, edges });
    };
    try {
      const picture = await pixels(src);
      if (worker.current !== mine) return;
      mine.postMessage(
        {
          picture: {
            width: picture.width,
            height: picture.height,
            data: picture.data,
          },
          step,
          clicks,
        },
        [picture.data.buffer],
      );
    } catch {
      fail();
    }
  }
  return (
    <section className="find-walls" aria-label="Proponi i muri">
      <h4>Proponi i muri</h4>
      <p>
        Cerca muri e porte nel disegno e ne fa una bozza da correggere. Funziona
        bene su dungeon, grotte ed edifici, meno all’aperto. Prima controlla che
        la griglia combaci con le caselle disegnate.
      </p>
      <div className="plan-tools">
        {running ? (
          <button type="button" onClick={stop}>
            Interrompi
          </button>
        ) : clicks ? (
          <>
            <button
              type="button"
              disabled={!clicks.length}
              onClick={() => void search(clicks)}
            >
              Cerca questo colore
            </button>
            <button type="button" onClick={() => press(undefined)}>
              Lascia perdere
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => void search([])}>
              Proponi i muri
            </button>
            <button type="button" onClick={() => press([])}>
              I muri sono colorati
            </button>
          </>
        )}
        {found && !running && (
          <>
            <button type="button" onClick={() => take(found, [])}>
              {plan.edges.length ? "Sostituisci i tratti" : "Usa la proposta"}
            </button>
            {plan.edges.length > 0 && (
              <button type="button" onClick={() => take(found, plan.edges)}>
                Aggiungi ai tratti
              </button>
            )}
          </>
        )}
      </div>
      <p role="status">
        {running
          ? "Cerco muri e porte. Può servire un minuto."
          : clicks
            ? "Clicca sulla mappa uno o più muri, al massimo cinque. Scelti: " +
              clicks.length +
              "."
            : message}
      </p>
    </section>
  );
}
