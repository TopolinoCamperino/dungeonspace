import { Editor } from "./editor";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
async function image(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return null;
  if (file.type !== "image/png" || file.size > 2097152) throw Error();
  const bytes = new Uint8Array(await file.arrayBuffer()),
    header = new DataView(bytes.buffer);
  const w = header.getUint32(16),
    h = header.getUint32(20);
  if (
    header.getUint32(0) !== 0x89504e47 ||
    !w ||
    !h ||
    w > 4096 ||
    h > 4096 ||
    w * h > 8388608
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width !== w || bitmap.height !== h) throw Error();
  } finally {
    bitmap.close();
  }
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
type Item = { id: string; title: string; has_variant: boolean };
export function Maps({ cid, db }: { cid: string; db: SupabaseClient }) {
  const [visible, toggle] = useState(false),
    [version, reload] = useState(0),
    [list, set] = useState<Item[]>([]),
    [busy, wait] = useState(false),
    [error, warn] = useState(false),
    [src, show] = useState(""),
    [selected, choose] = useState<{ mid: string; preview: boolean }>();
  useEffect(() => {
    if (!visible) return;
    let current = true;
    void db.rpc("map_list", { cid }).then(({ data, error }) => {
      if (current) {
        set(data ?? []);
        warn(!!error);
      }
    });
    return () => {
      current = false;
    };
  }, [db, cid, version, visible]);
  useEffect(() => {
    show("");
    if (!visible || !selected) return;
    let current = true;
    void db.rpc("map_image", { cid, ...selected }).then(({ data }) => {
      if (current && data) show("data:image/png;base64," + data);
    });
    return () => {
      current = false;
    };
  }, [db, cid, selected, visible]);
  return (
    <details
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        choose(undefined);
        set([]);
      }}
    >
      <summary>Mappe private · master</summary>
      <p>
        Massimo 10 mappe. PNG fino a 2 MiB, 4096 px per lato e 8 megapixel.
        L’originale resta privato.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          wait(true);
          warn(false);
          try {
            const png = await image(d.get("original")),
              player_png = await image(d.get("variant"));
            if (!png) throw Error();
            const { error } = await db.rpc("save_map", {
              cid,
              heading: d.get("title"),
              license_note: d.get("rights"),
              png,
              player_png,
            });
            if (error) throw error;
            form.reset();
            reload((n) => n + 1);
          } catch {
            warn(true);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Titolo
          <input name="title" maxLength={120} required />
        </label>
        <label>
          Originale DM
          <input type="file" name="original" accept="image/png" required />
        </label>
        <label>
          Variante senza segreti (facoltativa)
          <input type="file" name="variant" accept="image/png" />
        </label>
        <label>
          Autore, licenza e usi consentiti
          <input name="rights" required minLength={3} maxLength={500} />
        </label>
        <label>
          <input required type="checkbox" />
          Confermo i diritti di utilizzo e la verifica della variante.
        </label>
        <button disabled={busy}>Salva mappa privata</button>
      </form>
      {error && (
        <p role="alert">Controlla PNG, permessi, duplicati e limiti.</p>
      )}
      {list.map((m) => (
        <div key={m.id}>
          <button onClick={() => choose({ mid: m.id, preview: false })}>
            {m.title} · originale
          </button>
          {m.has_variant && (
            <button onClick={() => choose({ mid: m.id, preview: true })}>
              Anteprima variante
            </button>
          )}
        </div>
      ))}
      {src && selected && !selected.preview ? (
        <Editor
          key={selected.mid}
          cid={cid}
          mid={selected.mid}
          src={src}
          db={db}
        />
      ) : (
        src && (
          <img alt="Anteprima privata" style={{ maxWidth: "100%" }} src={src} />
        )
      )}
    </details>
  );
}
