import { Relic } from "./relics";
import { prepareMap, MapProblem, saveError } from "./map-upload";
import { Editor } from "./editor";
import { Alignment } from "./landmarks";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Item = { id: string; title: string; has_variant: boolean };
export function Maps({ cid, db }: { cid: string; db: SupabaseClient }) {
  const [files, align] = useState<FormData>();
  const [revision, reset] = useState(0);
  function resetAlignment() {
    align(undefined);
    reset((n) => n + 1);
  }
  const [visible, toggle] = useState(false),
    [version, reload] = useState(0),
    [list, set] = useState<Item[]>([]),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [listError, failed] = useState(false),
    [saved, notice] = useState(""),
    [src, show] = useState(""),
    [selected, choose] = useState<{ mid: string; preview: boolean }>();
  useEffect(() => {
    if (!visible) return;
    let current = true;
    void db.rpc("map_list", { cid }).then(({ data, error }) => {
      if (current) {
        set(data ?? []);
        failed(!!error);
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
      <summary>
        <Relic name="mappe" />
        Mappe private · master
      </summary>
      <p>
        Massimo 10 mappe. PNG fino a 2 MiB, 4096 px per lato e 8.388.608 pixel
        totali. L’originale resta privato.
      </p>
      <form
        onReset={resetAlignment}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          wait(true);
          warn("");
          notice("");
          try {
            if (list.length >= 10)
              throw new MapProblem(
                "Hai raggiunto il limite di 10 mappe per campagna.",
              );
            if (
              !String(d.get("title")).trim() ||
              String(d.get("rights")).trim().length < 3
            )
              throw new MapProblem(
                "Inserisci un titolo e almeno tre caratteri per i diritti di utilizzo.",
              );
            const { png, player_png, width, height } = await prepareMap(d);
            const { error, status } = await db.rpc("save_map", {
              cid,
              heading: d.get("title"),
              license_note: d.get("rights"),
              png,
              player_png,
            });
            if (error) throw new MapProblem(saveError(error.code, status));
            notice("Mappa salvata a " + width + " × " + height + " px.");
            form.reset();
            reload((n) => n + 1);
          } catch (cause) {
            warn(
              cause instanceof MapProblem
                ? cause.message
                : "Elaborazione non riuscita. Controlla il file e i parametri di allineamento.",
            );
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
          <input
            type="file"
            name="original"
            accept="image/png"
            required
            onChange={resetAlignment}
          />
        </label>
        <label>
          Variante senza segreti (facoltativa)
          <input
            type="file"
            name="variant"
            accept="image/png"
            onChange={resetAlignment}
          />
        </label>
        <details>
          <summary>Allinea la variante all’originale</summary>
          <button
            type="button"
            onClick={(e) =>
              align(files ? undefined : new FormData(e.currentTarget.form!))
            }
          >
            {files ? "Usa valori manuali" : "Allinea con punti comuni"}
          </button>
          {files && <Alignment files={files} />}
          <div key={revision} hidden={!!files}>
            <p>
              Rotazione attorno all’angolo superiore sinistro. Le aree esterne
              restano coperte.
            </p>
            <label>
              Scala
              <input
                type="number"
                step="any"
                min="0.05"
                max="20"
                name="scale"
                disabled={!!files}
                defaultValue="1"
              />
            </label>
            <label>
              Rotazione in gradi
              <input
                type="number"
                min="-360"
                max="360"
                step="any"
                name="angle"
                disabled={!!files}
                defaultValue="0"
              />
            </label>
            <label>
              Spostamento orizzontale in pixel
              <input
                type="number"
                min="-4096"
                max="4096"
                name="dx"
                disabled={!!files}
                defaultValue="0"
              />
            </label>
            <label>
              Spostamento verticale in pixel
              <input
                type="number"
                min="-4096"
                max="4096"
                name="dy"
                disabled={!!files}
                defaultValue="0"
              />
            </label>
          </div>
        </details>
        <label>
          Autore, licenza e usi consentiti
          <input name="rights" required minLength={3} maxLength={500} />
        </label>
        <label>
          <input required type="checkbox" />
          Confermo i diritti di utilizzo e la verifica della variante.
        </label>
        <label>
          <input type="checkbox" name="reduce" /> Riduci localmente le mappe
          oltre 2 MiB
        </label>
        <small>
          Se necessario riduce la risoluzione di entrambe le immagini in
          proporzione. I file sul dispositivo restano intatti. Fino a 32 MiB in
          ingresso, entro i limiti in pixel.
        </small>
        <button disabled={busy}>
          {busy ? "Salvataggio…" : "Salva mappa privata"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
      {listError && (
        <p role="alert">
          Elenco mappe non disponibile. Riapri la sezione per riprovare.
        </p>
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
