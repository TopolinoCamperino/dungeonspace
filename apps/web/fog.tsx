import type { Prepared } from "../../packages/domain/library-map";
import { inline, picture, shareable } from "./library-picture";
import { Relic } from "./relics";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
type Source = { image: HTMLImageElement; generation: number };
export function Fog({
  db,
  cid,
  dm,
  players,
  names,
}: {
  db: SupabaseClient;
  cid: string;
  dm: boolean;
  players: string[];
  names: Record<string, string>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, toggle] = useState(false),
    [version, reload] = useState(0),
    [recipient, select] = useState(""),
    [message, warn] = useState(""),
    [source, set] = useState<Source>(),
    [shown, show] = useState(""),
    [revealed, reveal] = useState<number[]>([]);
  useEffect(() => {
    show("");
    set(undefined);
    reveal([]);
    warn("");
    if (!active) return;
    let current = true;
    async function load() {
      if (dm) {
        const { data } = await db.rpc("scene_version", { cid });
        const scene = data?.[0];
        if (!scene) {
          if (current) warn("Pubblica una revisione per preparare la vista.");
          return;
        }
        const variant = await db.rpc("map_image", {
          cid,
          mid: scene.mid,
          preview: true,
        });
        const image = new Image();
        if (variant.data) image.src = inline(variant.data);
        else {
          // The map stays in the library: only its address is in the database.
          const { data: maps } = await db.rpc("library_maps", { cid });
          const map = (
            maps as { id: string; library: Prepared }[] | null
          )?.find((m) => m.id === scene.mid);
          if (!map) throw new Error();
          image.src = await picture(map.library, "player");
        }
        await image.decode();
        if (current) set({ image, generation: scene.generation });
        if (!recipient) return;
      }
      const { data, error } = await db.rpc("player_view", {
        cid,
        preview: dm ? recipient : null,
      });
      if (error) throw error;
      if (current) show(data ? inline(data) : "");
    }
    void load().catch(() => {
      if (current) warn("Vista non disponibile.");
    });
    const refresh = () => reload((n) => n + 1);
    const timer = dm ? undefined : setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, [active, dm, cid, db, recipient, version]);
  useEffect(() => {
    if (!source || !canvas.current) return;
    const c = canvas.current,
      image = source.image;
    c.width = image.naturalWidth;
    c.height = image.naturalHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#10161e";
    ctx.fillRect(0, 0, c.width, c.height);
    for (const i of revealed) {
      const x = i % 8,
        y = Math.floor(i / 8),
        left = Math.floor((x * c.width) / 8),
        top = Math.floor((y * c.height) / 8);
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        left,
        top,
        Math.floor(((x + 1) * c.width) / 8) - left,
        Math.floor(((y + 1) * c.height) / 8) - top,
      );
      ctx.clip();
      ctx.drawImage(image, 0, 0);
      ctx.restore();
    }
  }, [source, revealed]);
  async function share(hide: boolean) {
    if (!source || !canvas.current || !recipient) return;
    let png: string | null = null;
    try {
      if (!hide) png = shareable(canvas.current);
    } catch {
      warn("Immagine troppo grande da condividere.");
      return;
    }
    const { error } = await db.rpc("share_board", {
      cid,
      version: source.generation,
      recipient,
      visible_zones: hide ? [] : revealed,
      png,
    });
    if (error) warn("Verifica revisione, destinatario e limite di 2 MiB.");
    else reload((n) => n + 1);
  }
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="vista" />
        Vista giocatore
      </summary>
      {dm && source && (
        <>
          <label>
            Destinatario
            <select value={recipient} onChange={(e) => select(e.target.value)}>
              <option value="">Seleziona</option>
              {players.map((p) => (
                <option key={p} value={p}>
                  {names[p] ?? p}
                </option>
              ))}
            </select>
          </label>
          <p>
            Seleziona le zone da rivelare sulla variante. Una nuova vista parte
            coperta e sostituisce la precedente. Solo qui appariranno le pedine
            del giocatore e quelle rese visibili dal master.
          </p>
          <canvas
            ref={canvas}
            aria-label="Anteprima da inviare"
            style={{ width: "100%", height: "auto", position: "static" }}
          />
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(8,1fr)" }}
          >
            {Array.from({ length: 64 }, (_, i) => (
              <button
                key={i}
                style={{ padding: 4, margin: 1, minWidth: 0 }}
                aria-label={"Zona " + (i + 1)}
                aria-pressed={revealed.includes(i)}
                onClick={() =>
                  reveal(
                    revealed.includes(i)
                      ? revealed.filter((n) => n !== i)
                      : [...revealed, i],
                  )
                }
              >
                {revealed.includes(i) ? "●" : "○"}
              </button>
            ))}
          </div>
          <button disabled={!recipient} onClick={() => share(false)}>
            Condividi anteprima
          </button>
          <button disabled={!recipient} onClick={() => share(true)}>
            Revoca vista
          </button>
        </>
      )}
      {!dm && (
        <button onClick={() => reload((v) => v + 1)}>Aggiorna vista</button>
      )}
      {message && <p role="status">{message}</p>}
      {shown ? (
        <img alt="Vista condivisa" style={{ maxWidth: "100%" }} src={shown} />
      ) : (
        <p>Nessuna vista condivisa.</p>
      )}
    </details>
  );
}
