import {
  checkedMatrix,
  registration,
} from "../../packages/domain/registration";
import {
  frame,
  guessSquares,
  reduced,
} from "../../packages/domain/library-map";
import type { SupabaseClient } from "@supabase/supabase-js";
import { campaignFile } from "./static-catalog";

const input = 40 * 1048576; // bytes of a file to open
const output = 8 * 1048576; // bytes that the bucket accepts
export class MapProblem extends Error {}

/** Opens a picture and brings it, once and for all, to the size of the table. */
export async function readMap(file: FormDataEntryValue | null, label: string) {
  if (!(file instanceof File) || !file.size)
    throw new MapProblem(label + ": scegli un’immagine.");
  if (file.size > input)
    throw new MapProblem(
      label +
        " di " +
        (file.size / 1048576).toLocaleString("it-IT", {
          maximumFractionDigits: 0,
        }) +
        " MiB. Il massimo è 40 MiB: esportala come WebP o JPEG.",
    );
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new MapProblem(
      label + ": immagine illeggibile. Usa un file PNG, JPEG o WebP.",
    );
  });
  const { width, height } = reduced(bitmap.width, bitmap.height);
  if (width === bitmap.width && height === bitmap.height)
    return { bitmap, file };
  try {
    const { canvas, ctx } = sheet(width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return { bitmap: await createImageBitmap(canvas), file };
  } finally {
    bitmap.close();
  }
}
function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new MapProblem("Memoria insufficiente per elaborare la mappa.");
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}
async function same(a: Blob, b: Blob) {
  const first = new Uint8Array(await a.arrayBuffer()),
    second = new Uint8Array(await b.arrayBuffer());
  return first.every((v, i) => v === second[i]);
}
export function drawVariant(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  matrix: ReturnType<typeof registration>,
) {
  ctx.save();
  ctx.fillStyle = "#10161e";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.transform(...matrix);
  ctx.drawImage(bitmap, 0, 0);
  ctx.restore();
}

/** WebP, or JPEG where the browser cannot write it. */
async function encode(canvas: HTMLCanvasElement, most: number) {
  const blob = (type: string, quality: number) =>
    new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  for (const quality of [0.92, 0.8, 0.65, 0.5]) {
    let result = await blob("image/webp", quality);
    if (result?.type !== "image/webp")
      result = await blob("image/jpeg", quality);
    if (result && result.size <= most) return result;
  }
  throw new MapProblem("Mappa troppo pesante. Scegli un’immagine più piccola.");
}

/** The pictures to store. Writing them again also drops hidden metadata. */
export async function prepareMap(data: FormData) {
  if (data.has("automatic") && !data.has("matrix"))
    throw new MapProblem(
      "Completa i punti di riferimento o passa ai valori manuali.",
    );
  const original = await readMap(data.get("original"), "Mappa del master");
  let variant: typeof original | undefined;
  try {
    const { width, height } = original.bitmap;
    const dm = sheet(width, height);
    dm.ctx.drawImage(original.bitmap, 0, 0);
    const small = Math.min(1, 480 / Math.max(width, height));
    const thumb = sheet(
      Math.max(1, Math.round(width * small)),
      Math.max(1, Math.round(height * small)),
    );
    thumb.ctx.drawImage(
      original.bitmap,
      0,
      0,
      thumb.canvas.width,
      thumb.canvas.height,
    );
    let player: Blob | null = null;
    const file = data.get("variant");
    if (file instanceof File && file.name) {
      variant = await readMap(file, "Versione giocatori");
      if (file.size === original.file.size && (await same(file, original.file)))
        throw new MapProblem(
          "La versione giocatori è lo stesso file del master. Se la mappa non ha segreti, lasciala vuota.",
        );
      const values = ["scale", "angle", "dx", "dy"].map((name) =>
        Number(data.get(name)),
      );
      const aligned = data.has("automatic") || values.join() !== "1,0,0,0";
      const { canvas, ctx } = sheet(width, height);
      if (aligned)
        drawVariant(
          ctx,
          variant.bitmap,
          data.has("automatic")
            ? checkedMatrix(data.getAll("matrix").map(Number))
            : registration(values[0], values[1], values[2], values[3]),
        );
      else {
        const stretch =
          (variant.bitmap.width * height) / (variant.bitmap.height * width);
        if (Math.abs(stretch - 1) > 0.01)
          throw new MapProblem(
            "Le due immagini hanno proporzioni diverse. Apri «Allinea la versione giocatori» e indica i punti comuni.",
          );
        // The same drawing at another resolution.
        ctx.drawImage(variant.bitmap, 0, 0, width, height);
      }
      player = await encode(canvas, output);
    }
    return {
      dm: await encode(dm.canvas, output),
      player,
      thumb: await encode(thumb.canvas, 262144),
      width,
      height,
    };
  } finally {
    original.bitmap.close();
    variant?.bitmap.close();
  }
}

/** Asks the bucket to forget the maps deleted. A failure is retried later. */
export const clearDiscarded = () =>
  void campaignFile("clean", { method: "POST" }).catch(() => undefined);

/** Stores the pictures of a map. It appears only when all of them are there. */
export async function uploadMap(
  db: SupabaseClient,
  uid: string,
  data: FormData,
) {
  const { dm, player, thumb, width, height } = await prepareMap(data);
  const squares = guessSquares(
    (data.get("original") as File).name,
    width,
    height,
  );
  const { step, ...image } = frame(
    width,
    height,
    squares ? [width / squares, 0, 0] : undefined,
  );
  const {
    data: mid,
    error,
    status,
  } = await db.rpc("add_campaign_map", {
    cid: null,
    heading: data.get("title"),
    license_note: data.get("rights"),
    image,
    step,
    variant: !!player,
  });
  if (error) throw new MapProblem(saveError(error.code, status));
  try {
    const parts = Object.entries({ dm, player, thumb });
    await Promise.all(
      parts.map(
        ([part, body]) =>
          body &&
          campaignFile([uid, mid, part].join("/"), { method: "PUT", body }),
      ),
    );
    const { error } = await db.rpc("finish_campaign_map", {
      cid: null,
      mid,
    });
    if (error) throw error;
  } catch {
    await db.rpc("delete_map", { cid: null, mid });
    clearDiscarded();
    throw new MapProblem(
      "Caricamento interrotto. Controlla la connessione e riprova.",
    );
  }
  return { id: mid as string, squares };
}

export function saveError(code: string, status: number) {
  if (status === 401) return "Sessione scaduta. Accedi di nuovo.";
  if (code === "42501" || status === 403)
    return "Conferma l’email del tuo account prima di caricare mappe.";
  if (code === "PT422")
    return "Hai raggiunto il limite di 200 mappe o di 100 caricamenti al giorno.";
  if (code === "23514")
    return "Controlla il titolo e la nota sui diritti di utilizzo.";
  return "Mappa non salvata. Verifica la connessione e riprova.";
}
