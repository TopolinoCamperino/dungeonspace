import { campaignLevels, checkMagic, modeKey, spellList } from "../../packages/domain/magic";
import { hasLibrary, readDetail } from "./static-catalog";
import {
  wearArmor,
  backgroundRule,
  bookRefs,
  importChoice,
  slotFor,
  originFields,
  sameEntry,
  type BookRef,
} from "../../packages/domain/sheet-library";
import { SheetLibrary } from "./sheet-library";
import { reveal } from "./reveal";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SheetOrigins, OriginHistory, type Origins } from "./sheet-origins";
import { SpellPicker, SpellSources, type Spellbook } from "./spellbook";
import { identity, SheetPreview } from "./sheet-preview";
import { Chapter, SheetDetails } from "./sheet-details";
import {
  backgrounds,
  classes,
  initialValues,
  rankKey,
  speciesRules,
  startingScores,
  lookup,
} from "../../packages/domain/creation";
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
    library?: BookRef[];
    spellbook?: Spellbook;
  };
};
function fresh(uid: string): Sheet {
  return {
    sheet_id: crypto.randomUUID(),
    revision: 0,
    author: uid,
    player: uid,
    reason: "Creazione personaggio",
    data: {
      formula: "manual-v1",
      fields: {
        Nome: "",
        [modeKey]: "Guidata",
        Livello: "1",
        ...Object.fromEntries(stats.map((s) => [s, "10"])),
      },
    },
  };
}
const steps = [
  "Identità",
  "Punteggi",
  "Competenze",
  "Dotazione",
  "Magia",
  "Riepilogo",
];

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
  const [extraBackground, setBackground] =
    useState<ReturnType<typeof backgroundRule>>();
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
  const previous = useRef<Fields>({});
  const suggestedScores = useRef<Fields | undefined>(undefined);
  const links = bookRefs(sheet?.data.library);
  const learned = links.filter((r) => r.category === "spell");
  const originsOf = sheet?.data.origins;
  const rule = lookup(classes, originsOf?.class?.label || fields.Classe);
  const background = lookup(
    extraBackground &&
      links.some(
        (r) =>
          r.category === "background" && r.label === extraBackground.names[0],
      )
      ? [extraBackground, ...backgrounds]
      : backgrounds,
    originsOf?.background?.label || fields.Background,
  );
  const classSkills =
    rule?.names[0] === "Ladro"
      ? 4
      : ["Bardo", "Ranger"].includes(rule?.names[0] ?? "")
        ? 3
        : 2;
  const [catalog, setCatalog] = useState<{ cid: string; levels: Map<string, number> }>();
  const needLevels = !!sheet && (!hasLibrary || !!sheet.data.spellbook) &&
    (!creating || step >= 4);
  useEffect(() => {
    if (!needLevels) return;
    const controller = new AbortController();
    void db.rpc("compendium_page", {
      cid, book: "XPHB", kind: "spell", download: true,
    }).abortSignal(controller.signal).then(({ data, error }) => {
      if (!controller.signal.aborted && !error && Array.isArray(data?.rows))
        setCatalog({ cid, levels: campaignLevels(data.rows) });
    });
    return () => controller.abort();
  }, [db, cid, needLevels]);
  const spells = spellList(sheet?.data.spellbook, learned,
    catalog?.cid === cid ? catalog.levels : new Map());
  const magic = checkMagic({
    ...fields,
    Classe: originsOf?.class?.label || fields.Classe,
    Specie: originsOf?.race?.label || fields.Specie,
    Talento: originsOf?.feat?.label || fields.Talento,
  }, spells);
  const magicInitiate = magic.initiate;
  const magicControls = (
    <fieldset className="magic-controls">
      <legend>Regole della magia</legend>
      <label>
        Modalità magia
        <select
          value={magic.guided ? "Guidata" : "Libera"}
          disabled={busy || !magic.supported}
          onChange={(e) => {
            warn("");
            change({ ...fields, [modeKey]: e.target.value });
          }}
        >
          <option>Guidata</option>
          <option>Libera</option>
        </select>
      </label>
      <small>
        {!magic.supported
          ? "Guida disponibile per le classi riconosciute al livello 1."
          : magic.guided
            ? "Le scelte restano salvabili se rispettano i limiti. Indica l’origine delle magie extra. Le altre contano per la classe."
            : "Puoi superare i limiti di classe. Tornando alla guida conserverai tutte le scelte."}
      </small>
      {magic.guided && (
        <>
          <div className="magic-counts" aria-live="polite">
            {magic.counters.map((item) => <span key={item}>{item}</span>)}
          </div>
          {magic.errors.length > 0 && (
            <ul role="alert">
              {magic.errors.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
          {magic.errors.some((item) => item.startsWith("Slot di livello")) && (
            <button type="button" onClick={() => {
              const next = { ...fields };
              for (let i = 1; i <= 9; i++)
                next["Slot " + i + " totali"] = String(i === 1 ? magic.slots : 0);
              change(next);
              warn("");
            }}>Applica i totali della classe</button>
          )}
          {magic.review.map((item) => item.startsWith("Verifica") && <small key={item}>{item}</small>)}
        </>
      )}
    </fieldset>
  );
  function outstanding() {
    const choices =
      rule?.choices.filter(
        (name) =>
          !background?.skills.includes(name) &&
          Number(fields[rankKey(name)]) > 0,
      ) ?? [];
    const missing: string[][] = [[], [], [], [], []];
    if (!originsOf?.feat && !fields.Talento)
      missing[0].push("Talento di origine");
    if (
      rule &&
      stats.every((name, i) => Number(fields[name]) === rule.array[i])
    )
      missing[1].push("Verifica i +3 del background se usi la serie standard");
    if (rule && choices.length < classSkills)
      missing[2].push(
        "Abilità di classe da scegliere: " + (classSkills - choices.length),
      );
    if (
      rule?.names[0] === "Ladro" &&
      Object.entries(fields).filter(
        ([name, v]) => name.startsWith("Competenza · ") && v === "2",
      ).length < 2
    )
      missing[2].push("Verifica le due maestrie");
    if (!fields.Linguaggi || fields.Linguaggi === "Comune")
      missing[3].push("Due lingue oltre al Comune");
    if (!fields.Equipaggiamento && !Number(fields.Oro))
      missing[3].push("Dotazione iniziale o monete");
    if (
      /^(human|umano)$/i.test(originsOf?.race?.label || fields.Specie) &&
      !fields["Talenti aggiuntivi"]
    )
      missing[3].push("Talento di origine umano");
    if (!fields["Tratti della specie"]) missing[3].push("Tratti della specie");
    if (!fields.Aspetto || !fields["Storia e personalità"])
      missing[3].push("Aspetto e storia");
    missing[4].push(...magic.errors, ...magic.review);
    return missing;
  }
  function suggestions(current: Fields) {
    return initialValues(
      { ...current, Talento: originsOf?.feat?.label || current.Talento },
      rule,
      background,
      originsOf?.race?.label || current.Specie,
    );
  }
  function applyDefaults(current: Fields) {
    const next = { ...current };
    for (const [name, value] of Object.entries(previous.current)) {
      if (next[name] === value) delete next[name];
    }
    const recommended = suggestions(next);
    for (const [name, value] of Object.entries(recommended)) {
      if (next[name] === undefined) next[name] = value;
    }
    previous.current = recommended;
    change(next);
  }
  function change(values: Fields) {
    if (!sheet) return;
    const library = links.filter((ref) => {
      if (ref.additionalFeat) return true;
      const slot = slotFor(ref.category);
      if (slot) return values[originFields[slot]] === ref.label;
      if (ref.category === "subclass")
        return (
          values.Sottoclasse === ref.label && values.Classe === fields.Classe
        );
      return true;
    });
    if (
      values.Classe !== fields.Classe &&
      links.some((r) => r.category === "subclass")
    )
      delete values.Sottoclasse;
    edit({
      ...sheet,
      data: {
        ...sheet.data,
        fields: values,
        ...(links.length ? { library } : {}),
      },
    });
  }
  function libraryPicker(section: "identity" | "gear" | "magic") {
    if (!sheet) return null;
    const { data } = sheet;
    if (!hasLibrary)
      return section === "identity" ? (
        <>
          {origins}
          {manualOrigins}
        </>
      ) : null;
    return (
      <SheetLibrary
        key={section}
        section={section}
        guidedClass={magic.guided ? rule?.names : undefined}
        fields={fields}
        origins={originsOf}
        setText={(category, value) => {
          const slot = slotFor(category);
          const origins = { ...originsOf };
          if (slot) delete origins[slot];
          const updated = {
            ...fields,
            [slot ? originFields[slot] : "Sottoclasse"]: value,
          };
          const resetSubclass =
            category === "class" &&
            value !== (originsOf?.class?.label || fields.Classe);
          if (resetSubclass) delete updated.Sottoclasse;
          const library = links.filter(
            (r) =>
              (r.category !== category || r.additionalFeat) &&
              !(resetSubclass && r.category === "subclass"),
          );
          edit({
            ...sheet,
            data: { ...data, fields: updated, origins, library },
          });
        }}
        links={links}
        characterClass={originsOf?.class?.label || fields.Classe}
        disabled={busy}
        add={async (choice, equip) => {
          wait(true);
          warn("");
          try {
            const { record } = await readDetail(choice.entry);
            const slot = choice.additionalFeat
              ? undefined
              : slotFor(choice.category);
            if (slot === "background")
              setBackground(backgroundRule(choice.label, record));
            edit((current) => {
              if (!current || current.sheet_id !== sheet.sheet_id)
                return current;
              const origins = { ...current.data.origins };
              if (slot) delete origins[slot];
              const imported = importChoice(
                current.data.fields,
                bookRefs(current.data.library),
                choice,
                record,
              );
              if (equip)
                imported.fields = wearArmor(imported.fields, choice, record.ac);
              if (slot === "race" && !lookup(speciesRules, choice.label)) {
                const walk =
                  typeof record.speed === "object" &&
                  record.speed &&
                  !Array.isArray(record.speed)
                    ? record.speed.walk
                    : record.speed;
                if (typeof walk === "number")
                  imported.fields.Velocità = String(walk * 0.3);
                if (Array.isArray(record.entries)) {
                  const traits = record.entries.flatMap((r) =>
                    r &&
                    typeof r === "object" &&
                    !Array.isArray(r) &&
                    typeof r.name === "string"
                      ? [r.name]
                      : [],
                  );
                  if (traits.length)
                    imported.fields["Tratti della specie"] = traits.join(", ");
                }
              }
              return {
                ...current,
                data: { ...current.data, ...imported, origins },
              };
            });
          } catch {
            warn("Voce non disponibile. Controlla la sessione e riprova.");
          } finally {
            wait(false);
          }
        }}
        remove={(choice) =>
          edit({
            ...sheet,
            data: {
              ...data,
              library: links.filter((r) => !sameEntry(r, choice)),
            },
          })
        }
      >
        {section === "magic" &&
          Object.entries(data.spellbook ?? {}).map(([revision, spells]) =>
            Object.entries(spells).map(([entry, label]) => (
              <p key={revision + entry}>
                {label} · Campagna
                <button
                  type="button"
                  onClick={() => {
                    const spellbook = { ...data.spellbook };
                    const remaining = { ...spells };
                    delete remaining[entry];
                    if (Object.keys(remaining).length)
                      spellbook[revision] = remaining;
                    else delete spellbook[revision];
                    edit({ ...sheet, data: { ...data, spellbook } });
                  }}
                >
                  Rimuovi {label}
                </button>
              </p>
            )),
          )}
      </SheetLibrary>
    );
  }
  const sourceKey = (name: string) => "mod-v1/" + name;
  const modifiers = (name: string) =>
    adjustments(String(fields[sourceKey(name)] ?? ""));
  function field(name: string, minimum?: number) {
    const mods = modifiers(name);
    const score = stats.includes(name),
      max = score ? (creating ? 20 : 30) : name === "Livello" ? 20 : 99999,
      min = minimum ?? (score || name === "Livello" ? 1 : -9999);
    const val = String(fields[name] ?? ""),
      num = Number(val);
    const props = {
      value: val,
      onChange: (e: { target: { value: string } }) =>
        creating && score
          ? applyDefaults({ ...fields, [name]: e.target.value })
          : change({ ...fields, [name]: e.target.value }),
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
              {creating
                ? "Modificatore " + (num >= 10 ? "+" : "") + explain(num).base
                : "Base ⌊(" + num + " − 10) / 2⌋ = " + explain(num).base}
              {mods && mods.length > 0 && (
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
    setBackground(undefined);
    warn("");
    showCreated(undefined);
    previous.current = {};
    suggestedScores.current = undefined;
    go(0);
    edit(fresh(uid));
  }
  async function save(draft: Sheet, motive: FormDataEntryValue | null) {
    if (busy) return;
    if (magic.errors.length) {
      warn("Controlla Magia e slot · " + magic.errors[0]);
      if (creating) go(4);
      return;
    }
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
      change={(origins) => {
        const updated = { ...fields };
        for (const [slot, label] of identity)
          if (origins[slot]) delete updated[label];
        const changedClass = origins.class?.label !== originsOf?.class?.label;
        if (changedClass && links.some((r) => r.category === "subclass"))
          delete updated.Sottoclasse;
        const library = links.filter((r) => {
          if (r.additionalFeat) return true;
          const slot = slotFor(r.category);
          return slot
            ? !origins[slot]
            : r.category !== "subclass" || !changedClass;
        });
        edit({
          ...sheet,
          data: {
            ...sheet.data,
            fields: updated,
            origins,
            ...(links.length ? { library } : {}),
          },
        });
      }}
    />
  );
  const spellPicker = sheet && !hasLibrary && (
    <SpellPicker
      disabled={busy}
      db={db}
      cid={cid}
      book={sheet.data.spellbook}
      levels={magic.guided && catalog?.cid === cid ? catalog.levels : undefined}
      change={(spellbook) =>
        edit({ ...sheet, data: { ...sheet.data, spellbook } })
      }
    />
  );
  function details(part: "identity" | "checks" | "gear" | "magic" | "play") {
    return (
      <SheetDetails
        part={part}
        fields={fields}
        change={change}
        spells={spells}
        guided={magic.guided}
      />
    );
  }
  const manualOrigins = sheet && (
    <div className="origin-grid">
      <datalist id="species-list">
        {speciesRules.map((c) => (
          <option key={c.names[0]} value={c.names[0]} />
        ))}
      </datalist>
      <datalist id="class-list">
        {classes.map((c) => (
          <option key={c.names[0]} value={c.names[0]} />
        ))}
      </datalist>
      <datalist id="background-list">
        {backgrounds.map((b) => (
          <option key={b.names[0]} value={b.names[0]} />
        ))}
      </datalist>
      {identity.map(
        ([slot, label]) =>
          !sheet.data.origins?.[slot] && (
            <label key={slot}>
              {label} (manuale)
              <input
                maxLength={100}
                list={
                  slot === "race"
                    ? "species-list"
                    : slot === "feat"
                      ? undefined
                      : slot + "-list"
                }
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
          {created && <SheetPreview {...created.data} playable />}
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
              if (step === 4 && magic.errors.length) {
                warn("Correggi le magie indicate o passa alla modalità libera.");
                return;
              }
              if (step < steps.length - 1) {
                if (step === 0) {
                  const current = { ...fields };
                  if (
                    rule &&
                    stats.every(
                      (name) =>
                        fields[name] ===
                        (suggestedScores.current?.[name] ?? "10"),
                    )
                  ) {
                    suggestedScores.current = startingScores(
                      rule,
                      background?.stats,
                    );
                    Object.assign(current, suggestedScores.current);
                  }
                  applyDefaults(current);
                }
                if (step === 1)
                  change({
                    ...fields,
                    PF: fields["PF massimi"],
                    "PF temporanei": "0",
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
                    <p>Scegli un profilo per sostituire i dati della bozza.</p>
                    {["Esploratrice", "Sentinella"].map((name, index) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          previous.current = {};
                          suggestedScores.current = undefined;
                          edit({
                            ...sheet,
                            data: {
                              formula: sheet.data.formula,
                              fields: {
                                Livello: "1",
                                Nome: name,
                                Classe: index ? "Guerriero" : "Ranger",
                                Specie: "Umano",
                                Background: index ? "Soldato" : "Guida",
                                Forza: index ? "16" : "12",
                                Destrezza: index ? "15" : "16",
                                Costituzione: "14",
                                CA: index ? "16" : "14",
                                Intelligenza: "8",
                                Saggezza: index ? "10" : "15",
                                Carisma: index ? "12" : "10",
                                "PF massimi": "12",
                                Velocità: "9",
                                Attacchi: index ? "Lancia" : "Arco",
                              },
                            },
                          });
                        }}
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
                  {libraryPicker("identity")}
                  <p>
                    Indica nome, classe, specie e background. Se il catalogo non
                    contiene una voce, scrivila nei campi manuali.
                  </p>
                  {background && (
                    <p>
                      Il background assegna {background.feat},{" "}
                      {background.skills.join(" e ")} e{" "}
                      {background.tool.toLowerCase()}.
                    </p>
                  )}
                  {canAssign && assignment}
                </>
              )}
              {step === 1 && (
                <>
                  {rule && (
                    <div className="array-tools">
                      <p>
                        Serie standard per {rule.names[0]} ·{" "}
                        {rule.array.join(" / ")} nell’ordine delle
                        caratteristiche.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          applyDefaults({
                            ...fields,
                            ...startingScores(rule),
                          })
                        }
                      >
                        Usa la serie standard
                      </button>
                      {background && (
                        <select
                          aria-label="Applica bonus alla serie standard"
                          value=""
                          onChange={(event) => {
                            const [major, minor] =
                              event.target.value.split("/");
                            const bonuses =
                              major === "tutti"
                                ? background.stats
                                : [major, major, minor];
                            applyDefaults({
                              ...fields,
                              ...startingScores(rule, bonuses),
                            });
                          }}
                        >
                          <option disabled value="">
                            Serie standard con bonus del background
                          </option>
                          <option value="tutti">
                            +1 a {background.stats.join(", ")}
                          </option>
                          {background.stats.flatMap((a) =>
                            background.stats
                              .filter((b) => a !== b)
                              .map((b) => (
                                <option key={a + b} value={a + "/" + b}>
                                  +2 {a} e +1 {b}
                                </option>
                              )),
                          )}
                        </select>
                      )}
                    </div>
                  )}
                  <p>
                    Inserisci i punteggi finali. Distribuisci +2 e +1 su due
                    caratteristiche diverse o +1 su tutte e tre
                    {background
                      ? " (" + background.stats.join(", ") + ")"
                      : " tra quelle del background"}
                    . Massimo 20.
                    {rule &&
                      background &&
                      stats.every(
                        (name, i) =>
                          Number(fields[name]) ===
                          rule.array[i] +
                            Number(background.stats.includes(name)),
                      ) &&
                      " I valori mostrati includono già +1 a ciascuna delle tre caratteristiche."}
                  </p>
                  <div className="score-grid">
                    {stats.map((name) => field(name))}
                  </div>
                  <p>
                    {rule
                      ? "PF massimi di base = " +
                        rule.die +
                        " + modificatore di Costituzione. "
                      : ""}
                    La CA proposta è senza armatura. Inserisci il valore finale
                    con equipaggiamento e bonus. Velocità in metri.
                  </p>
                  <div className="score-grid">
                    {field("CA", 0)}
                    {field("PF massimi", 1)}
                    {field("Velocità", 0)}
                    {field("Iniziativa", -99)}
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <p>
                    Controlla le competenze di background e i tiri salvezza.{" "}
                    {rule && (
                      <>
                        Scegli {classSkills} abilità tra{" "}
                        {rule.choices.join(", ")}.{" "}
                        {rule.names[0] === "Ladro" &&
                          "Scegli maestria in due abilità in cui sei competente."}
                      </>
                    )}
                  </p>
                  {details("checks")}
                  <Chapter title="Note sulle prove">
                    {field("Abilità")}
                    {field("Salvezze")}
                  </Chapter>
                </>
              )}
              {step === 3 && (
                <>
                  <p>
                    Scegli le dotazioni di classe e background oppure il loro
                    valore in monete. Registra le opzioni delle capacità e i
                    tratti della specie.
                  </p>
                  {details("identity")}
                  {rule && (
                    <button
                      type="button"
                      onClick={() =>
                        change({ ...fields, Oro: String(rule.gold + 50) })
                      }
                    >
                      Usa l’oro iniziale · {rule.gold} di classe + 50 di
                      background
                    </button>
                  )}
                  {libraryPicker("gear")}
                  {details("gear")}
                  {field("CA", 0)}
                  {field("Equipaggiamento")}
                  {field("Attacchi")}
                  {field("Risorse")}
                  <Chapter title="Tratti e capacità · note">
                    {field("Tratti e capacità")}
                  </Chapter>
                </>
              )}
              {step === 4 && (
                <>
                  <p>
                    {rule?.spells
                      ? rule.names[0] + " · " + rule.spells + "."
                      : "Aggiungi eventuali magie di specie o talento. Se non ne hai, continua."}
                  </p>
                  {magicInitiate && (
                    <p>
                      Iniziato alla magia aggiunge due trucchetti e un
                      incantesimo di primo livello. Scegli Intelligenza,
                      Saggezza o Carisma e annotala con le magie del talento.
                    </p>
                  )}
                  {magicControls}
                  {libraryPicker("magic")}
                  <Chapter
                    title="Incantesimi e slot"
                    expanded={
                      !!rule?.magic ||
                      !!sheet.data.spellbook ||
                      learned.length > 0 ||
                      !!fields["Caratteristica magica"]
                    }
                  >
                    {spellPicker}
                    {details("magic")}
                    {field("Slot")}
                    {field("Incantesimi")}
                  </Chapter>
                  <Chapter title="Dadi vita, ispirazione e salvezze contro morte">
                    {details("play")}
                  </Chapter>
                </>
              )}
              {step === 5 && (
                <>
                  {outstanding().some((items) => items.length > 0) && (
                    <p role="status">
                      Ci sono scelte da verificare. Trovi i rimandi ai passaggi
                      sotto la scheda.
                    </p>
                  )}
                  <SheetPreview {...sheet.data} />
                  <div className="review-links">
                    {outstanding().map((items, index) => (
                      <button
                        type="button"
                        key={steps[index]}
                        onClick={() => {
                          warn("");
                          go(index);
                        }}
                      >
                        Rivedi {steps[index].toLowerCase()}
                        <small>{items.join(" · ")}</small>
                      </button>
                    ))}
                  </div>
                  <label>
                    Motivo della creazione
                    <input
                      name="reason"
                      required
                      maxLength={300}
                      value={sheet.reason || ""}
                      onChange={(event) =>
                        edit({ ...sheet, reason: event.target.value })
                      }
                    />
                  </label>
                </>
              )}
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer className="sheet-wizard-actions">
              <button type="button" disabled={busy} onClick={discard}>
                Annulla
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
          <SheetPreview {...sheet.data} playable />
          <small>Manuale v1 · revisione {sheet.revision}</small>
          <fieldset>
            <legend>In partita</legend>
            <div className="score-grid">
              {["PF", "PF massimi", "PF temporanei"].map((name) => field(name))}
            </div>
            {details("play")}
          </fieldset>
          {field("Nome")}
          {libraryPicker("identity")}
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
          {canAssign && assignment}
          <Chapter title="Identità, storia e capacità">
            {details("identity")}
          </Chapter>
          <Chapter title="Abilità e tiri salvezza">{details("checks")}</Chapter>
          <Chapter title="Armi, armature, monete e sintonia">
            {libraryPicker("gear")}
            {details("gear")}
          </Chapter>
          <Chapter title="Magia e slot">
            {magicControls}
            {libraryPicker("magic")}
            {details("magic")}
          </Chapter>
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
            <div className="score-grid">
              {values
                .filter((name) => !name.startsWith("PF"))
                .map((name) => field(name))}
            </div>
          </fieldset>
          {spellPicker}
          <fieldset>
            <legend>Abilità e risorse</legend>
            <div className="origin-grid">
              {manual
                .filter(
                  (name) =>
                    !["Incantesimi appresi", "Linguaggi"].includes(name),
                )
                .map((name) => field(name))}
            </div>
          </fieldset>
          <button
            type="button"
            disabled={!fields["PF massimi"]}
            onClick={() => change(rest(fields))}
          >
            Riposo lungo · recupera PF, dadi vita e slot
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
                <SheetLibrary links={bookRefs(s.data.library)} />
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
