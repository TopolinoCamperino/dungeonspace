import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  stats,
  manual,
  values,
  explain,
  rest,
  proficiency,
} from "../../packages/domain/sheet";
type Fields = Record<string, string>;
type Sheet = {
  sheet_id: string;
  revision: number;
  author: string;
  reason: string;
  player: string;
  data: { formula: string; fields: Fields };
};
function fresh(uid: string): Sheet {
  return {
    sheet_id: crypto.randomUUID(),
    revision: 0,
    author: uid,
    player: uid,
    reason: "",
    data: {
      formula: "manual-v1",
      fields: {
        Nome: "",
        Livello: "1",
        ...Object.fromEntries(stats.map((s) => [s, "10"])),
      },
    },
  };
}
export function Sheets({
  db,
  cid,
  uid,
  players,
}: {
  db: SupabaseClient;
  cid: string;
  uid: string;
  players: string[];
}) {
  const [visible, toggle] = useState(false),
    [list, set] = useState<Sheet[]>([]),
    [sheet, edit] = useState<Sheet>(),
    [versions, history] = useState<Sheet[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [refresh, update] = useState(0);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    void db.rpc("sheets", { cid }).then(({ data, error }) => {
      if (active) {
        set(data ?? []);
        if (error) warn("Schede non disponibili.");
      }
    });
    return () => {
      active = false;
    };
  }, [db, cid, visible, refresh]);
  const fields = sheet?.data.fields ?? {};
  function change(values: Fields) {
    if (sheet) edit({ ...sheet, data: { ...sheet.data, fields: values } });
  }
  function field(name: string) {
    const score = stats.includes(name),
      max = score ? 30 : name === "Livello" ? 20 : 99999,
      min = score || name === "Livello" ? 1 : -9999;
    const val = String(fields[name] ?? ""),
      num = Number(val);
    const props = {
      value: val,
      onChange: (e: { target: { value: string } }) =>
        change({ ...fields, [name]: e.target.value }),
    };
    return (
      <label key={name}>
        {name}
        {manual.includes(name) ? (
          <textarea {...props} maxLength={3000} />
        ) : name === "Nome" ? (
          <input required maxLength={100} {...props} />
        ) : (
          <input
            required={min === 1}
            type="number"
            min={min}
            max={max}
            {...props}
          />
        )}
        {Number.isInteger(num) &&
          num >= min &&
          num <= max &&
          (score ? (
            <small>
              Modificatore {explain(num).total} · ({num} − 10) / 2 arrotondato
              in basso
            </small>
          ) : name === "Livello" ? (
            <small>
              Competenza +{proficiency(num)} · 2 + ⌊({num} − 1) / 4⌋
            </small>
          ) : null)}
      </label>
    );
  }
  return (
    <details
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        history([]);
        set([]);
      }}
    >
      <summary>Schede personaggio</summary>
      {error && <p role="alert">{error}</p>}
      {!sheet ? (
        <>
          <button onClick={() => edit(fresh(uid))}>Nuova scheda</button>
          {list.map((s) => (
            <button
              key={s.sheet_id}
              onClick={() => {
                edit(s);
                history([]);
              }}
            >
              {String(s.data.fields.Nome)} · v{s.revision}
            </button>
          ))}
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            try {
              const { error } = await db.rpc("save_sheet", {
                cid,
                sid: sheet.sheet_id,
                expected: sheet.revision,
                assignee: sheet.player,
                payload: sheet.data,
                motive: new FormData(e.currentTarget).get("reason"),
              });
              if (error) {
                warn("Salvataggio rifiutato. Controlla permessi e versione.");
                return;
              }
              warn("");
              history([]);
              edit(undefined);
              update((n) => n + 1);
            } finally {
              wait(false);
            }
          }}
        >
          <small>Manuale v1 · revisione {sheet.revision}</small>
          {field("Nome")}
          <label>
            Assegnazione
            <select
              value={sheet.player}
              onChange={(e) => edit({ ...sheet, player: e.target.value })}
            >
              {[...new Set([uid, ...players, sheet.player])].map((id) => (
                <option key={id} value={id}>
                  {id === uid ? "Io" : id}
                </option>
              ))}
            </select>
          </label>
          {[...stats, ...values, ...manual].map(field)}
          <button
            type="button"
            disabled={!fields["PF massimi"]}
            onClick={() => change(rest(fields))}
          >
            Riposo lungo · ripristina PF e azzera temporanei
          </button>
          <label>
            Motivo della modifica
            <input name="reason" required maxLength={300} />
          </label>
          <button disabled={busy}>Salva scheda</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edit(undefined);
              history([]);
              update((n) => n + 1);
            }}
          >
            Annulla
          </button>
          {sheet.revision > 0 && (
            <button
              type="button"
              onClick={async () => {
                const { data } = await db.rpc("sheets", {
                  cid,
                  history: sheet.sheet_id,
                });
                history(data ?? []);
              }}
            >
              Cronologia
            </button>
          )}
          {versions
            .filter((s) => s.sheet_id === sheet.sheet_id)
            .map((s) => (
              <details key={s.revision}>
                <summary>
                  v{s.revision} · {s.reason} · {s.author}
                </summary>
                {Object.entries(s.data.fields).map(([k, v]) => (
                  <p key={k}>
                    {k} · {String(v)}
                  </p>
                ))}
              </details>
            ))}
        </form>
      )}
    </details>
  );
}
