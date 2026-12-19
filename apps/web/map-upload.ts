import {
  checkedMatrix,
  registration,
} from "../../packages/domain/registration";

const limit = 2097152;
const size = (n: number) =>
  (n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 2 }) + " MiB";
export class MapProblem extends Error {}

export async function readMap(
  file: FormDataEntryValue | null,
  label: string,
  reduce: boolean,
) {
  if (!(file instanceof File) || !file.size)
    throw new MapProblem(label + " mancante o vuoto.");
  if (file.size > 16 * limit)
    throw new MapProblem(
      label +
        " di " +
        size(file.size) +
        ". Esporta un PNG entro 32 MiB per la riduzione locale.",
    );
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  if (
    header.byteLength < 24 ||
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(12) !== 0x49484452
  )
    throw new MapProblem(
      label + " in formato non valido. Esporta un file PNG.",
    );
  const w = header.getUint32(16),
    h = header.getUint32(20);
  if (!w || !h || w > 4096 || h > 4096 || w * h > 8388608)
    throw new MapProblem(
      label +
        " di " +
        w +
        " × " +
        h +
        " px. Riduci a 4096 px per lato e 8.388.608 pixel totali al massimo.",
    );
  if (file.size > limit && !reduce)
    throw new MapProblem(
      label +
        " di " +
        size(file.size) +
        " oltre il limite di 2 MiB. Attiva la riduzione locale o scegli un PNG più leggero.",
    );
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new MapProblem(label + " illeggibile. Esporta di nuovo il PNG.");
  });
  if (bitmap.width !== w || bitmap.height !== h) {
    bitmap.close();
    throw new MapProblem(
      label + " con dimensioni incoerenti. Esporta di nuovo il PNG.",
    );
  }
  return { bitmap, file };
}
async function same(a: Blob, b: Blob) {
  const first = new Uint8Array(await a.arrayBuffer()),
    second = new Uint8Array(await b.arrayBuffer());
  return first.every((v, i) => v === second[i]);
}
async function encode(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
export function drawVariant(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  matrix: ReturnType<typeof registration>,
  ratio = 1,
) {
  ctx.save();
  ctx.fillStyle = "#10161e";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(ratio, ratio);
  ctx.transform(...matrix);
  ctx.drawImage(bitmap, 0, 0);
  ctx.restore();
}
async function render(
  bitmap: ImageBitmap,
  w: number,
  h: number,
  ratio: number,
  variant?: ReturnType<typeof registration>,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new MapProblem("Memoria insufficiente per elaborare la mappa.");
  ctx.imageSmoothingQuality = "high";
  if (variant) {
    drawVariant(ctx, bitmap, variant, ratio);
  } else ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new MapProblem("Esportazione PNG non riuscita.")),
      "image/png",
    ),
  );
}
export async function prepareMap(data: FormData) {
  if (data.has("automatic") && !data.has("matrix"))
    throw new MapProblem(
      "Completa i punti di riferimento o passa ai valori manuali.",
    );
  const reduce = data.has("reduce");
  const original = await readMap(data.get("original"), "Originale DM", reduce);
  let variant: typeof original | undefined;
  try {
    const v = data.get("variant");
    if (v instanceof File && v.name) {
      variant = await readMap(v, "PNG giocatori", reduce);
      if (v.size === original.file.size && (await same(v, original.file)))
        throw new MapProblem(
          "La variante deve essere diversa dall’originale. Puoi lasciarla vuota.",
        );
    }
    const transform = variant
      ? data.has("automatic")
        ? checkedMatrix(data.getAll("matrix").map(Number))
        : registration(
            Number(data.get("scale")),
            Number(data.get("angle")),
            Number(data.get("dx")),
            Number(data.get("dy")),
          )
      : undefined;
    let ratio = 1;
    for (let i = 0; i < 10; i++) {
      const w = Math.max(1, Math.round(original.bitmap.width * ratio)),
        h = Math.max(1, Math.round(original.bitmap.height * ratio));
      const dm =
        i === 0 ? original.file : await render(original.bitmap, w, h, ratio);
      const player = variant
        ? await render(variant.bitmap, w, h, ratio, transform)
        : null;
      const largest = Math.max(dm.size, player?.size ?? 0);
      if (largest <= limit) {
        const png = await encode(dm),
          player_png = player ? await encode(player) : null;
        if (png === player_png)
          throw new MapProblem(
            "Dopo l’allineamento la variante è identica all’originale. Scegli un’altra variante.",
          );
        return { png, player_png, width: w, height: h };
      }
      if (!reduce)
        throw new MapProblem(
          "La variante allineata pesa " +
            size(largest) +
            " e supera 2 MiB. Attiva la riduzione locale.",
        );
      ratio *= Math.min(0.95, 0.97 * Math.sqrt(limit / largest));
    }
    throw new MapProblem("Riduzione insufficiente. Scegli un PNG più piccolo.");
  } finally {
    original.bitmap.close();
    variant?.bitmap.close();
  }
}
export function saveError(code: string, status: number) {
  if (code === "23505")
    return "Questo originale è già presente nella campagna. Apri la mappa esistente.";
  if (status === 401) return "Sessione scaduta. Accedi di nuovo.";
  if (code === "42501" || status === 403)
    return "Solo il proprietario o il master può salvare mappe.";
  if (status === 413)
    return "Richiesta troppo grande. Prova con un PNG più leggero.";
  if (code === "22023")
    return "Salvataggio rifiutato. Aggiorna l’elenco per verificare il limite di 10 mappe e controlla che i PNG siano validi e distinti.";
  if (code === "23514")
    return "Controlla il titolo e la dichiarazione sui diritti di utilizzo.";
  return "Mappa non salvata. Verifica la connessione e riprova.";
}
