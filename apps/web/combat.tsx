import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
const labels = {
  initiative: "Iniziativa",
  attack: "Attacco",
  damage: "Danno",
  heal: "Cura",
  correction: "Correzione PF",
  mastery: "Maestria",
  concentration: "Concentrazione",
  reaction: "Reazione",
  resource: "Risorsa",
};
type Entry = {
  piece: string;
  actor: string;
  kind: keyof typeof labels;
  points: number;
  reason: string;
  seq: number;
};
type Piece = { id: string; scene: string; label: string; hp: string };
export function Combat({
  cid,
  sid,
  active,
  db,
}: {
  cid: string;
  sid: string;
  active: boolean;
  db: SupabaseClient;
}) {
  const [visible, toggle] = useState(false),
    [busy, wait] = useState(false),
    [version, reload] = useState(0),
    [list, set] = useState<Entry[]>([]),
    [pieces, place] = useState<Piece[]>([]),
    [error, warn] = useState(false);
  const last = useRef({ key: "", id: "" });
  useEffect(() => {
    if (!visible) return;
    let current = true;
    void Promise.all([
      db.rpc("pieces", { cid }),
      db.rpc("combat_log", { cid, sid }),
    ]).then(([p, l]) => {
      if (current) {
        place(p.data ?? []);
        set(l.data ?? []);
        warn(!!p.error || !!l.error);
      }
    });
    return () => {
      current = false;
    };
  }, [visible, cid, sid, version, db, active]);
  function rank(id: string) {
    return list.find((e) => e.piece === id && e.kind === "initiative")?.points;
  }
  function effects(id: string) {
    const history = list.filter((e) => e.piece === id);
    const balances = new Map<string, number>();
    for (const e of history)
      if (e.kind === "resource")
        balances.set(e.reason, (balances.get(e.reason) ?? 0) + e.points);
    const current = ["concentration", "reaction", "mastery"]
      .map((kind) => history.find((e) => e.kind === kind))
      .filter((e) => e && e.points > 0)
      .map((e) => e && labels[e.kind] + " · " + e.reason);
    return [
      ...current,
      ...Array.from(balances, ([name, n]) => name + " · " + n),
    ].join(" / ");
  }
  const order = [...pieces].sort(
    (a, b) =>
      (rank(b.id) ?? -1001) - (rank(a.id) ?? -1001) || a.id.localeCompare(b.id),
  );
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Combattimento · master</summary>
      <button onClick={() => reload((v) => v + 1)}>Aggiorna incontro</button>
      <p>
        Risorse per incontro · inserisci il nome nel motivo e una quantità
        positiva per caricare o negativa per consumare. Mantieni lo stesso nome.
        Per concentrazione, maestria e reazione usa 1 per attivare e 0 per
        terminare.
      </p>
      <ol>
        {order.map((p) => (
          <li key={p.id}>
            {rank(p.id) ?? "–"} · {p.scene} · {p.label} {p.id.slice(0, 6)} · PF{" "}
            {p.hp}
            <p>{effects(p.id)}</p>
          </li>
        ))}
      </ol>
      {active && order.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget,
              d = new FormData(form),
              args = {
                cid,
                sid,
                piece: d.get("piece"),
                kind: d.get("kind"),
                points: Number(d.get("points")),
                reason: d.get("reason"),
              };
            const key = JSON.stringify(args);
            if (last.current.key !== key)
              last.current = { key, id: crypto.randomUUID() };
            wait(true);
            try {
              const { error } = await db.rpc("combat_command", {
                ...args,
                rid: last.current.id,
              });
              warn(!!error);
              if (!error) {
                form.reset();
                last.current = { key: "", id: "" };
                reload((n) => n + 1);
              }
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Pedina
            <select name="piece">
              {order.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.scene} · {p.label} {p.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Azione
            <select name="kind">
              {Object.entries(labels).map(([v, l]) => (
                <option value={v} key={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Valore
            <input
              type="number"
              min={-1000}
              max={1000}
              name="points"
              required
            />
          </label>
          <label>
            Motivo
            <input name="reason" maxLength={200} required />
          </label>
          <button disabled={busy}>Conferma azione</button>
        </form>
      )}
      {error && (
        <p role="alert">
          Controlla sessione, pedina e valori prima di riprovare.
        </p>
      )}
      {list.map((e) => (
        <p key={e.seq}>
          {e.piece.slice(0, 6)} · {labels[e.kind]} {e.points} · {e.reason} ·{" "}
          {e.actor.slice(0, 8)}
        </p>
      ))}
    </details>
  );
}
