import { reveal } from "./reveal";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SheetOrigins, OriginHistory, type Origins } from "./sheet-origins";
import { SpellPicker, SpellSources, type Spellbook } from "./spellbook";
import "./sheets.css";
import {
  stats,
  manual,
  values,
  explain,
  adjustments,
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
  data: {
    formula: string;
    fields: Fields;
    origins?: Origins;
    spellbook?: Spellbook;
  };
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
  const sourceKey = (name: string) => "mod-v1/" + name;
  const modifiers = (name: string) =>
    adjustments(String(fields[sourceKey(name)] ?? ""));
  function field(name: string) {
    const mods = modifiers(name);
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
        {name === "Incantesimi" ? "Note sugli incantesimi" : name}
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
              Base ⌊({num} − 10) / 2⌋ = {explain(num).base}
              {mods && (
                <>
                  {" "}
                  {mods
                    .map(
                      ({ id, amount }) =>
                        " " +
                        (amount >= 0 ? "+" : "") +
                        amount +
                        " (" +
                        id +
                        ")",
                    )
                    .join("")}{" "}
                  · Modificatore {explain(num, mods).total}
                </>
              )}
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
      id="schede"
      tabIndex={-1}
      className="character-sheets"
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        history([]);
        set([]);
      }}
    >
      <summary>Schede personaggio</summary>
      <button type="button" onClick={() => reveal("catalogo")}>
        Consulta il compendio
      </button>
      {!sheet && error && <p role="alert">{error}</p>}
      {!sheet ? (
        <>
          <button
            className="sheet-primary"
            onClick={() => {
              warn("");
              edit(fresh(uid));
            }}
          >
            Nuova scheda
          </button>
          <details>
            <summary>Creazione guidata · livello 1</summary>
            <p>
              Scegli un profilo di esempio. Personalizza nome e valori, scegli
              il giocatore e registra il motivo della creazione.
            </p>
            {["Esploratrice", "Sentinella"].map((name, i) => (
              <button
                key={name}
                onClick={() => {
                  const s = fresh(uid);
                  Object.assign(s.data.fields, {
                    Nome: name,
                    Forza: i ? "16" : "10",
                    Destrezza: i ? "10" : "16",
                    Costituzione: "14",
                    CA: i ? "16" : "14",
                    PF: i ? "12" : "10",
                    "PF massimi": i ? "12" : "10",
                    "PF temporanei": "0",
                    Velocità: "9",
                    Iniziativa: i ? "0" : "3",
                    Attacchi: i ? "Lancia" : "Arco",
                    Scelte:
                      "Verifica abilità, equipaggiamento e risorse con il master.",
                  });
                  edit(s);
                }}
              >
                {name}
              </button>
            ))}
          </details>
          {list.map((s) => (
            <div key={s.sheet_id}>
              <button
                onClick={() => {
                  edit(s);
                  history([]);
                }}
              >
                {String(s.data.fields.Nome)} · v{s.revision}
              </button>
            </div>
          ))}
        </>
      ) : (
        <form
          className="character-editor"
          onSubmit={async (e) => {
            e.preventDefault();
            if (stats.some((name) => !modifiers(name)))
              return warn("Correggi i modificatori prima di salvare.");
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
                warn(
                  error.code === "PT422"
                    ? "Una scelta non è più disponibile. Aggiorna le origini o gli incantesimi e controlla le voci archiviate."
                    : error.code === "PT409"
                      ? "La scheda è cambiata. Annulla e riapri la versione aggiornata prima di riprovare."
                      : "Salvataggio rifiutato. Controlla permessi e dati.",
                );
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
          <SheetOrigins
            db={db}
            cid={cid}
            origins={sheet.data.origins}
            change={(origins) =>
              edit({ ...sheet, data: { ...sheet.data, origins } })
            }
          />
          {[1, 2, 3, 4].includes(Number(fields.Livello)) && (
            <button
              type="button"
              onClick={() =>
                change({
                  ...fields,
                  Livello: String(Number(fields.Livello) + 1),
                  Scelte: [
                    fields.Scelte,
                    "Livello " +
                      (Number(fields.Livello) + 1) +
                      " · verifica PF, capacità e risorse.",
                  ]
                    .filter(Boolean)
                    .join("\n"),
                })
              }
            >
              Avanza al livello {Number(fields.Livello) + 1}
            </button>
          )}
          <label>
            Scelte pendenti
            <textarea
              maxLength={3000}
              value={String(fields.Scelte ?? "")}
              onChange={(e) => change({ ...fields, Scelte: e.target.value })}
            />
          </label>
          <label>
            Assegnazione
            <select
              aria-label="Assegnazione"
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
          <fieldset>
            <legend>Caratteristiche</legend>
            <div className="score-grid">{stats.map(field)}</div>
          </fieldset>
          <details open={stats.some((name) => !modifiers(name)) || undefined}>
            <summary>Bonus e malus · v1</summary>
            <p>
              Una fonte per riga, ad esempio “Stanchezza -1”. Ogni fonte conta
              una volta per caratteristica. Le condizioni e la loro scadenza si
              gestiscono a mano, anche dopo un riposo.
            </p>
            {stats.map((name) => (
              <label key={name}>
                Modificatori per {name.toLowerCase()}
                <textarea
                  maxLength={1000}
                  value={String(fields[sourceKey(name)] ?? "")}
                  onChange={(e) =>
                    change({ ...fields, [sourceKey(name)]: e.target.value })
                  }
                  aria-invalid={!modifiers(name)}
                />
                {!modifiers(name) && (
                  <small role="alert">
                    Indica la fonte e un intero da −9999 a 9999. Verifica
                    eventuali valori discordanti.
                  </small>
                )}
              </label>
            ))}
          </details>
          <fieldset>
            <legend>Livello e combattimento</legend>
            <div className="score-grid">{values.map(field)}</div>
          </fieldset>
          <SpellPicker
            disabled={busy}
            db={db}
            cid={cid}
            book={sheet.data.spellbook}
            change={(spellbook) =>
              edit({ ...sheet, data: { ...sheet.data, spellbook } })
            }
          />
          <fieldset>
            <legend>Abilità e risorse</legend>
            <div className="origin-grid">
              {manual
                .filter((name) => name !== "Incantesimi appresi")
                .map(field)}
            </div>
          </fieldset>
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
          {error && <p role="alert">{error}</p>}
          <button className="sheet-primary" disabled={busy}>
            Salva scheda
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edit(undefined);
              warn("");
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
                <OriginHistory origins={s.data.origins} />
                <SpellSources book={s.data.spellbook} />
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
