import { reveal } from "./reveal";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SheetOrigins, OriginHistory, type Origins } from "./sheet-origins";
import { SpellPicker, SpellSources, type Spellbook } from "./spellbook";
import { identity, SheetPreview } from "./sheet-preview";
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
const steps = ["Identità", "Caratteristiche", "Dotazione", "Riepilogo"];

export function Sheets({
  db,
  cid,
  uid,
  players,
  canAssign,
}: {
  db: SupabaseClient;
  cid: string;
  uid: string;
  players: string[];
  canAssign: boolean;
}) {
  const [visible, toggle] = useState(false),
    [list, set] = useState<Sheet[]>([]),
    [sheet, edit] = useState<Sheet>(),
    [versions, history] = useState<Sheet[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [step, go] = useState(0),
    [consulting, consult] = useState(false),
    [created, showCreated] = useState<Sheet>(),
    [refresh, update] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const creating = sheet?.revision === 0;
  useEffect(() => {
    if (!creating || consulting || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.scrollTop = 0;
    heading.current?.focus();
  }, [consulting, creating, step]);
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
  function field(name: string, minimum?: number) {
    const mods = modifiers(name);
    const score = stats.includes(name),
      max = score ? 30 : name === "Livello" ? 20 : 99999,
      min = minimum ?? (score || name === "Livello" ? 1 : -9999);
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
            required={minimum !== undefined || min === 1}
            type="number"
            min={min}
            max={max}
            step={name === "Velocità" ? "any" : 1}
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
  function discard() {
    dialog.current?.close();
    edit(undefined);
    consult(false);
    warn("");
  }
  function start() {
    warn("");
    showCreated(undefined);
    go(0);
    edit(fresh(uid));
  }
  async function save(draft: Sheet, motive: FormDataEntryValue | null) {
    if (busy) return;
    if (stats.some((name) => !modifiers(name))) {
      warn("Correggi i modificatori prima di salvare.");
      return;
    }
    wait(true);
    try {
      const { error } = await db.rpc("save_sheet", {
        cid,
        sid: draft.sheet_id,
        expected: draft.revision,
        assignee: draft.player,
        payload: draft.data,
        motive,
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
      if (draft.revision === 0) {
        const saved = { ...draft, revision: 1 };
        showCreated(saved);
        set((latest) => [saved, ...latest]);
      }
      discard();
      history([]);
      update((n) => n + 1);
    } finally {
      wait(false);
    }
  }
  const assignment = sheet && (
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
  );
  const origins = sheet && (
    <SheetOrigins
      db={db}
      cid={cid}
      origins={sheet.data.origins}
      change={(origins) => edit({ ...sheet, data: { ...sheet.data, origins } })}
    />
  );
  const spellPicker = sheet && (
    <SpellPicker
      disabled={busy}
      db={db}
      cid={cid}
      book={sheet.data.spellbook}
      change={(spellbook) =>
        edit({ ...sheet, data: { ...sheet.data, spellbook } })
      }
    />
  );
  const manualOrigins = sheet && (
    <div className="origin-grid">
      {identity.map(
        ([slot, label]) =>
          !sheet.data.origins?.[slot] && (
            <label key={slot}>
              {label} (manuale)
              <input
                maxLength={100}
                value={fields[label] ?? ""}
                onChange={(e) => change({ ...fields, [label]: e.target.value })}
              />
            </label>
          ),
      )}
    </div>
  );
  return (
    <details
      id="schede"
      tabIndex={-1}
      className="character-sheets"
      onFocus={(event) => {
        if (event.target === event.currentTarget && consulting) consult(false);
      }}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        history([]);
      }}
    >
      <summary>Schede personaggio</summary>
      <button
        type="button"
        hidden={creating}
        onClick={() => reveal("catalogo")}
      >
        Consulta il compendio
      </button>
      {consulting && (
        <button type="button" onClick={() => consult(false)}>
          Riprendi la creazione
        </button>
      )}
      {!sheet && error && <p role="alert">{error}</p>}
      {!sheet && (
        <>
          <button type="button" className="sheet-primary" onClick={start}>
            Nuova scheda
          </button>
          {created && <SheetPreview {...created.data} />}
          {list.map((s) => (
            <div key={s.sheet_id}>
              <button
                type="button"
                onClick={() => {
                  edit(s);
                  showCreated(undefined);
                  warn("");
                  history([]);
                }}
              >
                {String(s.data.fields.Nome)} · v{s.revision}
              </button>
            </div>
          ))}
        </>
      )}
      {sheet && creating && (
        <dialog
          className="sheet-dialog"
          aria-labelledby="sheet-wizard-title"
          ref={dialog}
          onCancel={(event) => {
            event.preventDefault();
            if (!busy) discard();
          }}
        >
          <header className="sheet-dialog-header">
            <h2 id="sheet-wizard-title">Nuovo personaggio</h2>
            <p>
              Livello 1 · Passaggio {step + 1} di {steps.length}
            </p>
            <ol>
              {steps.map((label, index) => (
                <li
                  key={label}
                  aria-current={index === step ? "step" : undefined}
                >
                  {label}
                </li>
              ))}
            </ol>
          </header>
          <form
            className="character-editor sheet-wizard"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                step === 0 &&
                (!fields.Nome.trim() ||
                  identity
                    .slice(0, 3)
                    .some(
                      ([slot, label]) =>
                        !sheet.data.origins?.[slot] && !fields[label]?.trim(),
                    ))
              ) {
                warn(
                  "Indica nome, classe, specie e background per continuare.",
                );
                return;
              }
              warn("");
              if (step < steps.length - 1) {
                if (step === 1)
                  change({
                    ...fields,
                    PF: fields["PF massimi"],
                    "PF temporanei": "0",
                    Iniziativa: String(explain(Number(fields.Destrezza)).base),
                  });
                go(step + 1);
                return;
              }
              const motive = new FormData(event.currentTarget)
                .get("reason")
                ?.toString()
                .trim();
              if (!motive) {
                warn("Indica il motivo della creazione.");
                return;
              }
              void save(
                {
                  ...sheet,
                  data: {
                    ...sheet.data,
                    fields: { ...fields, Nome: fields.Nome.trim() },
                  },
                },
                motive,
              );
            }}
          >
            <h3 ref={heading} tabIndex={-1}>
              {steps[step]}
            </h3>
            <fieldset key={step} disabled={busy} className="wizard-step">
              {step === 0 && (
                <>
                  <details>
                    <summary>Profili di esempio</summary>
                    {["Esploratrice", "Sentinella"].map((name, index) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() =>
                          change({
                            ...fields,
                            Nome: name,
                            Classe: index ? "Guerriero" : "Ranger",
                            Specie: "Umano",
                            Background: index ? "Soldato" : "Guida",
                            Forza: index ? "16" : "10",
                            Destrezza: index ? "10" : "16",
                            Costituzione: "14",
                            CA: index ? "16" : "14",
                            "PF massimi": index ? "12" : "10",
                            Velocità: "9",
                            Attacchi: index ? "Lancia" : "Arco",
                          })
                        }
                      >
                        {name}
                      </button>
                    ))}
                  </details>
                  {field("Nome")}
                  <button
                    type="button"
                    onClick={() => {
                      dialog.current?.close();
                      consult(true);
                      reveal("catalogo");
                    }}
                  >
                    Consulta il compendio
                  </button>
                  {origins}
                  {manualOrigins}
                  {canAssign && assignment}
                </>
              )}
              {step === 1 && (
                <>
                  <p>
                    Inserisci i punteggi finali, compresi i bonus delle origini.
                  </p>
                  <div className="score-grid">
                    {stats.map((name) => field(name))}
                  </div>
                  <p>
                    I PF iniziali coincidono con i PF massimi. L’iniziativa
                    parte dal modificatore di Destrezza.
                  </p>
                  <div className="score-grid">
                    {field("CA", 0)}
                    {field("PF massimi", 1)}
                    {field("Velocità", 0)}
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <p>
                    Registra le competenze e la dotazione iniziale. Se la classe
                    lancia incantesimi, aggiungi anche quelli appresi e gli
                    slot.
                  </p>
                  <div className="origin-grid">
                    {[
                      "Abilità",
                      "Salvezze",
                    "Linguaggi",
                    "Tratti e capacità",
                      "Equipaggiamento",
                      "Attacchi",
                      "Risorse",
                    ].map((name) => field(name))}
                  </div>
                  <details
                    open={
                      Object.keys(sheet.data.spellbook ?? {}).length > 0 ||
                      undefined
                    }
                  >
                    <summary>Incantesimi e slot</summary>
                    {spellPicker}
                    <div className="origin-grid">
                      {field("Slot")}
                      {field("Incantesimi")}
                    </div>
                  </details>
                </>
              )}
              {step === 3 && (
                <>
                  <SheetPreview {...sheet.data} />
                  <label>
                    Motivo della creazione
                    <input
                      name="reason"
                      required
                      maxLength={300}
                      defaultValue="Creazione personaggio"
                    />
                  </label>
                </>
              )}
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer className="sheet-wizard-actions">
              <button type="button" disabled={busy} onClick={discard}>
                Annulla creazione
              </button>
              {step > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    warn("");
                    go(step - 1);
                  }}
                >
                  Indietro
                </button>
              )}
              <button className="sheet-primary" disabled={busy}>
                {step === steps.length - 1 ? "Salva scheda" : "Continua"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
      {sheet && !creating && (
        <form
          className="character-editor"
          onSubmit={(event) => {
            event.preventDefault();
            void save(sheet, new FormData(event.currentTarget).get("reason"));
          }}
        >
          <SheetPreview {...sheet.data} />
          <small>Manuale v1 · revisione {sheet.revision}</small>
          {field("Nome")}
          {origins}
          {manualOrigins}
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
          {assignment}
          <fieldset>
            <legend>Caratteristiche</legend>
            <div className="score-grid">{stats.map((name) => field(name))}</div>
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
            <div className="score-grid">{values.map((name) => field(name))}</div>
          </fieldset>
          {spellPicker}
          <fieldset>
            <legend>Abilità e risorse</legend>
            <div className="origin-grid">
              {manual
                .filter((name) => name !== "Incantesimi appresi")
                .map((name) => field(name))}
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
