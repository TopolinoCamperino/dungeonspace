import { Relic } from "./relics";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Piece = {
  id: string;
  scene: string;
  sheet: string;
  label: string;
  hp: string;
  maximum: string;
  controller: string;
};
export function Pieces({
  cid,
  db,
  dm,
}: {
  cid: string;
  db: SupabaseClient;
  dm: boolean;
}) {
  const [rows, set] = useState<Piece[]>([]),
    [list, choose] = useState<
      { sheet_id: string; data: { fields: { Nome: string } } }[]
    >([]),
    [active, toggle] = useState(false),
    [version, reload] = useState(0),
    [busy, wait] = useState(false),
    [error, warn] = useState(false);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void Promise.all([
      db.rpc("pieces", { cid }),
      dm ? db.rpc("sheets", { cid }) : null,
    ]).then(([pieces, sheets]) => {
      if (current) {
        set(pieces.data ?? []);
        choose(sheets?.data ?? []);
        warn(!!pieces.error || !!sheets?.error);
      }
    });
    return () => {
      current = false;
    };
  }, [cid, db, dm, active, version]);
  return (
    <details
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        set([]);
        choose([]);
      }}
    >
      <summary>
        <Relic name="pedine" />
        Pedine delle scene
      </summary>
      {dm && list.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            wait(true);
            try {
              const { error } = await db.rpc("place_piece", {
                cid,
                scene_name: d.get("scene"),
                model: d.get("model"),
                clone: d.has("clone"),
              });
              warn(!!error);
              if (!error) reload((n) => n + 1);
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Scena
            <input name="scene" required maxLength={80} />
          </label>
          <label>
            Scheda
            <select name="model">
              {list.map((s) => (
                <option key={s.sheet_id} value={s.sheet_id}>
                  {String(s.data.fields.Nome)} · {s.sheet_id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="clone" />
            Crea PNG con PF indipendenti
          </label>
          <button disabled={busy}>Aggiungi alla scena</button>
        </form>
      )}
      <button onClick={() => reload((n) => n + 1)}>Aggiorna PF</button>
      {error && <p role="alert">Controlla la scena e la scheda.</p>}
      {rows.map((p) => (
        <section key={p.id}>
          <p>
            {p.scene} · {p.label} · {p.sheet.slice(0, 8)}
          </p>
          <small>Controllo · {p.controller}</small>
          <p>
            PF {p.hp ?? "?"} / {p.maximum ?? "?"}
          </p>
          {Number(p.maximum) > 0 && Number.isFinite(Number(p.hp)) && (
            <progress
              aria-label={"PF " + p.label}
              value={Math.max(0, Number(p.hp))}
              max={Number(p.maximum)}
            />
          )}
        </section>
      ))}
    </details>
  );
}
