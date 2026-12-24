import { throwDice } from "./dice";
import type { Guidance } from "../../packages/domain/guidance";
import { useState, type ReactNode } from "react";
import { stats } from "../../packages/domain/sheet";
import {
  calculated,
  checkBonus,
  rankKey,
  saveKey,
  skills,
  training,
  type Fields,
} from "../../packages/domain/creation";
import { hasLibrary } from "./static-catalog";
import { spellKey, type SpellInfo } from "../../packages/domain/magic";

type Props = {
  locked?: boolean;
  guide?: Guidance;
  fields: Fields;
  change: (fields: Fields) => void;
};
export const coins = ["Rame", "Argento", "Electrum", "Oro", "Platino"];
export const profile = [
  "Nome del giocatore",
  "Genere",
  "Età",
  "Altezza (cm)",
  "Peso (kg)",
  "Occhi",
  "Pelle",
  "Capelli",
  "Fede",
];
export const narrative = [
  "Personalità",
  "Ideali",
  "Legami",
  "Difetti",
  "Storia personale",
  "Alleati e organizzazioni",
];
export const story = [
  "Aspetto",
  "Storia e personalità",
  "Tratti della specie",
  "Capacità di classe",
  "Talenti aggiuntivi",
];
export const gear = [
  "Addestramento armature",
  "Competenza armi",
  "Strumenti",
  "Sintonia 1",
  "Sintonia 2",
  "Sintonia 3",
];
export const counters = [
  "Dadi vita massimi",
  "Dadi vita spesi",
  "Successi contro morte",
  "Fallimenti contro morte",
];
export const identityFields = [
  "Taglia",
  "Allineamento",
  "Punti esperienza",
  "Sottoclasse",
];
export const checks = [
  ...stats.map((s) => [saveKey(s), s]),
  ...Object.entries(skills),
];
export const signed = (n: number) => (n >= 0 ? "+" + n : String(n));
const attacks = ["Nome", "Bonus o CD", "Danno e tipo", "Note"];
const spellFields = [
  "Nome",
  "Livello",
  "Origine magia",
  "Tempo di lancio",
  "Gittata",
  "Concentrazione",
  "Rituale",
  "Materiale",
  "Note",
];
export const records = {
  "Arma o trucchetto": attacks,
  "Incantesimo preparato": spellFields,
};
export const slotLevels = Array.from({ length: 9 }, (_, i) => i + 1);
function makeInput({ fields, change }: Props) {
  function input(
    name: string,
    options: {
      label?: string;
      choices?: string[];
      large?: boolean;
      min?: number;
      max?: number;
      hint?: string;
      check?: boolean;
    } = {},
  ) {
    const { label = name, choices, large, min, max, hint, check } = options;
    const value = fields[name] ?? "";
    const set = (v: string) => {
      const next = { ...fields, [name]: v };
      if (name === "Scudo" && fields.CA)
        next.CA = String(Number(fields.CA) + (v ? 2 : -2));
      change(next);
    };
    return (
      <label key={name}>
        {label}
        {check ? (
          <input
            type="checkbox"
            checked={value === "Sì"}
            onChange={(e) => set(e.target.checked ? "Sì" : "")}
          />
        ) : choices ? (
          <select value={value} onChange={(e) => set(e.target.value)}>
            <option value="">—</option>
            {choices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : large ? (
          <textarea
            maxLength={3000}
            placeholder={hint}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        ) : (
          <input
            type={min !== undefined ? "number" : "text"}
            min={min}
            max={max}
            maxLength={300}
            placeholder={hint}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        )}
      </label>
    );
  }
  return input;
}
export function Checks({
  guide,
  locked,
  fields,
  change,
  readOnly = false,
  playable = false,
}:
  | (Props & { readOnly?: false; playable?: never })
  | {
      locked?: never;
      guide?: never;
      fields: Fields;
      readOnly: true;
      playable: boolean;
      change?: never;
    }) {
  const [roll, setRoll] = useState("");
  return (
    <div className="check-list">
      {readOnly && playable && (
        <output aria-live="polite">
          {roll || "Seleziona una prova per tirare 1d20."}
        </output>
      )}
      {checks.map(([name, stat]) => {
        const rank = rankKey(name);
        const key = "Bonus · " + name;
        const bonus = checkBonus(fields, name, stat);
        if (!change && !playable)
          return (
            <div className="check-result" key={name}>
              <span>{name}</span>
              <b>{signed(bonus)}</b>
            </div>
          );
        if (!change)
          return (
            <button
              key={name}
              type="button"
              onClick={(event) => {
                const die = 1 + Math.floor(Math.random() * 20);
                setRoll(
                  name +
                    " · " +
                    die +
                    " " +
                    signed(bonus) +
                    " = " +
                    (die + bonus),
                );
                throwDice(
                  { sides: 20, dice: [die], bonus, total: die + bonus },
                  event.currentTarget.ownerDocument,
                );
              }}
            >
              <span>
                {name}
                {fields[rank] === "1"
                  ? " ◆"
                  : fields[rank] === "2"
                    ? " ◆◆"
                    : ""}
              </span>
              <b>{signed(bonus)}</b>
            </button>
          );
        if (
          guide &&
          (!skills[name] ||
            !guide.canTrain(name) ||
            (guide.background.includes(name) && !guide.canMaster(name)))
        )
          return null;
        return (
          <div className="check-row" key={name}>
            <span>
              {name}
              <small>
                {stat.slice(0, 3).toUpperCase()} · {signed(bonus)}
              </small>
            </span>
            <select
              aria-label={"Competenza " + name}
              disabled={
                (locked && !skills[name]) ||
                (!!guide &&
                  (!skills[name] ||
                    !guide.canTrain(name) ||
                    (guide.background.includes(name) &&
                      !guide.canMaster(name))))
              }
              value={fields[rank] || "0"}
              onChange={(e) => change({ ...fields, [rank]: e.target.value })}
            >
              {!guide?.background.includes(name) && (
                <option value="0">Base</option>
              )}
              <option value="1">Competenza</option>
              {skills[name] && (!guide || guide.canMaster(name)) && (
                <option value="2">Maestria</option>
              )}
            </select>
            <input
              readOnly={locked}
              aria-label={"Bonus finale " + name}
              type="number"
              placeholder={signed(bonus)}
              value={fields[key] ?? ""}
              onChange={(e) => change({ ...fields, [key]: e.target.value })}
            />
          </div>
        );
      })}
    </div>
  );
}
type Kind = keyof typeof records;
export function rows(fields: Fields, kind: Kind) {
  return Array.from(
    { length: Math.min(50, Number(fields[kind + " · righe"]) || 0) },
    (_, i) => kind + " " + (i + 1),
  );
}
function Entries({
  fields,
  change,
  kind,
  spells,
  guided,
}: Props & { kind: Kind; spells?: Map<string, SpellInfo>; guided?: boolean }) {
  const input = makeInput({ fields, change });
  const entries = rows(fields, kind);
  const count = kind + " · righe";
  const add = (name = "") => {
    const level = spells?.get(spellKey(name))?.level;
    change({
      ...fields,
      ...(Number.isInteger(level)
        ? { [kind + " " + (entries.length + 1) + " · Livello"]: String(level) }
        : {}),
      [count]: String(entries.length + 1),
      [kind + " " + (entries.length + 1) + " · Nome"]: name,
    });
  };
  function remove(index: number) {
    const next = { ...fields, [count]: String(entries.length - 1) };
    for (let i = index; i < entries.length; i++)
      for (const key of records[kind]) {
        const target = entries[i] + " · " + key;
        if (i === entries.length - 1) delete next[target];
        else next[target] = fields[entries[i + 1] + " · " + key] ?? "";
      }
    change(next);
  }
  const names = Array.from(spells?.values() ?? [], (s) => s.label);
  const used = new Set(
    entries.map((prefix) => spellKey(fields[prefix + " · Nome"] ?? "")),
  );
  return (
    <div className="sheet-entries">
      {entries.map((prefix, i) => (
        <fieldset key={prefix}>
          <legend>{prefix}</legend>
          <div className="origin-grid">
            {records[kind].map((label) =>
              input(prefix + " · " + label, {
                label,
                check: ["Concentrazione", "Rituale", "Materiale"].includes(
                  label,
                ),
                ...(label === "Origine magia"
                  ? { choices: ["Classe", "Iniziato alla magia", "Specie"] }
                  : {}),
                ...(label === "Gittata" ? { label: "Gittata (ft)" } : {}),
                ...(label === "Livello" ? { min: 0, max: 9 } : {}),
              }),
            )}
          </div>
          <button type="button" onClick={() => remove(i)}>
            Rimuovi {prefix.toLowerCase()}
          </button>
        </fieldset>
      ))}
      {names.length > 0 && (
        <label>
          Prepara dal grimorio
          <select
            disabled={entries.length >= 50}
            value=""
            onChange={(e) => add(e.target.value)}
          >
            <option disabled value="">
              Scegli incantesimo
            </option>
            {names.map((n, i) => (
              <option key={i} disabled={guided && used.has(spellKey(n))}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        disabled={entries.length >= 50}
        onClick={() => add()}
      >
        Aggiungi {kind.toLowerCase()}
      </button>
    </div>
  );
}
export function Chapter({
  title,
  children,
  expanded = false,
}: {
  title: string;
  children: ReactNode;
  expanded?: boolean;
}) {
  return (
    <details className="sheet-chapter" open={expanded || undefined}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
export function SheetDetails({
  guide,
  fields,
  change,
  part,
  spells,
  guided,
  lockFeats,
}: Props & {
  lockFeats?: boolean;
  spells?: Map<string, SpellInfo>;
  guided?: boolean;
  part:
    "profile" | "languages" | "identity" | "checks" | "gear" | "magic" | "play";
}) {
  const props = { fields, change };
  const input = makeInput(props);
  const derived = calculated(fields);
  switch (part) {
    case "languages":
      if (lockFeats) {
        const selected = (fields.Linguaggi || "Comune").split(", ");
        const languages = [
          "Comune gestuale",
          "Draconico",
          "Elfico",
          "Gigante",
          "Gnomesco",
          "Goblin",
          "Halfling",
          "Nanico",
          "Orchesco",
        ];
        return (
          <>
            <p>Lingue · Comune e altre due a scelta</p>
            {[1, 2].map((i) => (
              <label key={i}>
                Lingua {i}
                <select
                  value={selected[i] || ""}
                  onChange={(event) => {
                    selected[i] = event.target.value;
                    change({ ...fields, Linguaggi: selected.join(", ") });
                  }}
                >
                  <option value="">Scegli</option>
                  {languages.map((name) => (
                    <option disabled={selected[3 - i] === name} key={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {!hasLibrary && input("Strumenti")}
          </>
        );
      }
      return (
        <>
          {input("Linguaggi", { hint: "Comune, Elfico, Nanico" })}
          <small>Comune e altre due lingue separate da virgole.</small>
          {!hasLibrary && input("Strumenti")}
        </>
      );
    case "profile":
    case "identity":
      return (
        <>
          <div className="origin-grid">
            {part === "identity" &&
              input("Taglia", {
                choices: [
                  "Minuscola",
                  "Piccola",
                  "Media",
                  "Grande",
                  "Enorme",
                  "Mastodontica",
                ],
              })}
            {input("Allineamento", { hint: "Es. Neutrale buono" })}
            {part === "identity" && input("Punti esperienza", { min: 0 })}
            {profile.map((name, i) =>
              input(name, i >= 2 && i <= 4 ? { min: 0 } : {}),
            )}
            {!hasLibrary && Number(fields.Livello) >= 3 && input("Sottoclasse")}
          </div>
          {part === "identity" && (
            <>
              {input("Linguaggi", {
                large: true,
                hint: "Comune e due lingue a scelta",
              })}
              <p>
                Parti dal Comune e scegli altre due lingue. Annota eventuali
                lingue extra della classe.
              </p>
            </>
          )}
          <div className="origin-grid">
            {[...narrative, ...(part === "profile" ? ["Aspetto"] : story)]
              .filter((name) => !lockFeats || name !== "Talenti aggiuntivi")
              .map((name) => input(name, { large: true }))}
          </div>
        </>
      );
    case "checks":
      return (
        <>
          <div className="origin-grid">
            {!lockFeats && (
              <>
                {input("Bonus di competenza", {
                  min: 0,
                  hint: "+" + training(fields),
                })}
                {input("Percezione passiva", {
                  min: 0,
                  hint: derived["Percezione passiva"],
                })}
              </>
            )}
          </div>
          <p>
            Il numero accanto a ogni prova include la competenza.{" "}
            {!lockFeats && (
              <>
                Inserisci un totale nel campo a destra per sostituirlo. Svuotalo
                per ripristinare il calcolo.
              </>
            )}
          </p>
          {guide && (
            <p>
              Maestrie {guide.masters.length}/{guide.expertise}. Le competenze
              del background sono già incluse.
            </p>
          )}
          {guide &&
            (guide.skillErrors.length > 0 ||
              guide.masters.length > guide.expertise) && (
              <p role="alert">
                Controlla le competenze e le maestrie. Riduci le scelte o passa
                a Libera. {guide.skillErrors.join(", ")}
              </p>
            )}
          <Checks {...props} locked={lockFeats} guide={guide} />
        </>
      );
    case "gear":
      return (
        <>
          <div className="origin-grid">
            {!lockFeats && gear.slice(0, 3).map((name) => input(name))}
            {input("Scudo", { check: true })}
          </div>
          <p>
            Lo scudo aggiunge 2 alla CA. Verifica il totale dopo aver scelto
            l’armatura.
          </p>
          {input("Armatura indossata")}
          <p>
            Per un’arma somma al modificatore di Forza o Destrezza il bonus di
            competenza, se applicabile. Per i trucchetti indica l’attacco magico
            o la CD.
          </p>
          <Entries {...props} kind="Arma o trucchetto" />
          <div className="score-grid">
            {coins.map((name) => input(name, { min: 0 }))}
          </div>
          <Chapter title="Sintonia con oggetti magici">
            {gear.slice(3).map((name) => input(name))}
          </Chapter>
        </>
      );
    case "magic":
      return (
        <>
          <div className="origin-grid">
            {lockFeats ? (
              <p>
                {fields["Caratteristica magica"]} · CD{" "}
                {derived["CD incantesimi"] || "—"} · Attacco{" "}
                {derived["Attacco magico"] || "—"} · Slot di primo livello{" "}
                {fields["Slot 1 totali"] || 0}
              </p>
            ) : (
              <>
                {input("Caratteristica magica", { choices: stats })}
                {[
                  "Modificatore magico",
                  "CD incantesimi",
                  "Attacco magico",
                ].map((name) => input(name, { min: -99, hint: derived[name] }))}
              </>
            )}
          </div>
          {!lockFeats && (
            <>
              <p>
                Per i trucchetti indica livello 0. Registra gli slot totali e
                quelli già spesi.
              </p>
              <div className="slot-grid">
                {slotLevels.map((level) => (
                  <div key={level}>
                    <b>{level}°</b>
                    {input("Slot " + level + " totali", {
                      label: "Totali",
                      min: 0,
                    })}
                    {input("Slot " + level + " spesi", {
                      label: "Spesi",
                      min: 0,
                      max: Number(fields["Slot " + level + " totali"] || 0),
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
          <Entries
            {...props}
            kind="Incantesimo preparato"
            spells={spells}
            guided={guided}
          />
        </>
      );
    case "play":
      return (
        <div className="origin-grid">
          {input("Ispirazione eroica", { check: true })}
          {input("Dado vita", { choices: ["d6", "d8", "d10", "d12"] })}
          {counters.map((name) =>
            input(name, {
              min: 0,
              max: name.includes("morte")
                ? 3
                : name.endsWith("spesi")
                  ? Number(fields["Dadi vita massimi"] || fields.Livello || 1)
                  : undefined,
            }),
          )}
        </div>
      );
  }
}
