import { unit, type Edge, type Plan } from "../../packages/domain/plan-edit";
import type { Spot } from "../../packages/domain/raster";
import { engine, type Found } from "../../packages/domain/walls";

/** What was proposed, to keep it beside the draft that the master makes of it. */
export type Proposal = Plan & { engine: number; clicks: Spot[] };

const drawn = ({ walls, doors }: Found): Edge[] =>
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

/**
 * Looks for walls and doors in the drawing. Pixels go to a worker, which can
 * be stopped with the function returned.
 */
export function searchWalls(
  picture: HTMLImageElement,
  step: number,
  /** Walls pressed on the map to show their colour, in units. */
  pressed: Spot[],
  done: (proposal?: Proposal) => void,
) {
  const worker = new Worker(new URL("./walls-worker.ts", import.meta.url), {
    type: "module",
  });
  const stop = () => {
    worker.terminate();
    worker.onmessage = worker.onerror = null;
  };
  const end = (proposal?: Proposal) => {
    stop();
    done(proposal);
  };
  const clicks = pressed.map(({ x, y }) => ({
    x: Math.round((x * step) / unit),
    y: Math.round((y * step) / unit),
  }));
  worker.onerror = () => end();
  worker.onmessage = ({ data }: MessageEvent<Found>) =>
    end({ engine, step, clicks, edges: drawn(data) });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = picture.naturalWidth;
    canvas.height = picture.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(picture, 0, 0);
    const { width, height, data } = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    worker.postMessage({ picture: { width, height, data }, step, clicks }, [
      data.buffer,
    ]);
  } catch {
    // Not enough memory. The answer always comes after the call.
    setTimeout(() => worker.onerror && end());
  }
  return stop;
}
