import {
  automaticMagic,
  spellList,
  type SpellInfo,
} from "../../packages/domain/magic";
import type { Fields } from "../../packages/domain/creation";
import type { Guidance } from "../../packages/domain/guidance";
import { bookRefs, type BookRef } from "../../packages/domain/sheet-library";
import { SheetLibrary } from "./sheet-library";
import { Figure } from "./figure";
import {
  measure,
  adjustments,
  explain,
  stats,
  values,
  manual,
} from "../../packages/domain/sheet";
import { calculated, training } from "../../packages/domain/creation";
import {
  Chapter,
  Checks,
  coins,
  counters,
  gear,
  profile,
  narrative,
  identityFields,
  records,
  rows,
  slotLevels,
  story,
} from "./sheet-details";
import type { Origins } from "./sheet-origins";
import type { Spellbook } from "./spellbook";

export const identity = [
  ["class", "Classe"],
  ["race", "Specie"],
  ["background", "Background"],
  ["feat", "Talento"],
] as const;

const signed = (amount: number) => (amount < 0 ? String(amount) : "+" + amount);

export function SheetPreview({
  fields,
  origins,
  spellbook,
  library,
  guide,
  playable = false,
}: {
  fields: Record<string, string>;
  origins?: Origins;
  spellbook?: Spellbook;
  library?: BookRef[];
  playable?: boolean;
  guide?: Guidance;
}) {
  const level = Number(fields.Livello);
  const display = { ...calculated(fields) };
  for (const [name, value] of Object.entries(fields))
    if (String(value ?? "").trim()) display[name] = String(value);
  const combat = [
    ...values.slice(1),
    "Percezione passiva",
    "Taglia",
    "Dado vita",
  ].filter((name) => display[name]);
  function group(title: string, names: string[]) {
    const filled = names.filter((name) => display[name]);
    if (!filled.length) return null;
    return (
      <Chapter title={title}>
        <dl className="sheet-notes">
          {filled.map((name) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{measure(name, display[name])}</dd>
            </div>
          ))}
        </dl>
      </Chapter>
    );
  }
  const links = bookRefs(library);
  const spells = [
    ...new Set([
      ...Object.values(spellbook ?? {}).flatMap(Object.values),
      ...links.filter((r) => r.category === "spell").map((r) => r.label),
    ]),
  ];
  const notes = manual.filter(
    (name) =>
      display[name] && (name !== "Incantesimi appresi" || !spells.length),
  );
  return (
    <div className="sheet-preview">
      <div className="sheet-hero">
        <header>
          <small>
            {level >= 1 && level <= 20 && Number.isInteger(level)
              ? `Livello ${level} · Competenza +${training(fields)}`
              : "Scheda personaggio"}
          </small>
          <h3>{fields.Nome}</h3>
          {fields.Ritratto?.startsWith("data:image/webp;base64,") && (
            <img width="128" src={fields.Ritratto} alt="Ritratto" />
          )}
          <dl className="sheet-identity">
            {identity.map(([slot, label]) => {
              const value = origins?.[slot]?.label || fields[label];
              return (
                value && (
                  <div key={slot}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                )
              );
            })}
          </dl>
        </header>
        <Figure
          fields={display}
          names={{
            class: origins?.class?.label,
            race: origins?.race?.label,
          }}
        />
        <dl className="sheet-statline" aria-label="Caratteristiche">
          {stats.map((name) => {
            const score = Number(fields[name]);
            const valid = Number.isInteger(score) && score >= 1 && score <= 30;
            return (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{valid ? score : "—"}</dd>
                {valid && (
                  <dd className="sheet-modifier">
                    {signed(
                      explain(
                        score,
                        adjustments(fields["mod-v1/" + name] ?? "") ?? [],
                      ).total,
                    )}
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      </div>
      <SheetLibrary links={links} />
      {!!combat.length && (
        <dl className="sheet-statline sheet-combat" aria-label="Combattimento">
          {combat.map((name) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{measure(name, display[name])}</dd>
            </div>
          ))}
        </dl>
      )}
      <Chapter
        title={
          playable ? "Tira una prova o un tiro salvezza" : "Abilità e salvezze"
        }
      >
        <Checks fields={fields} readOnly playable={playable} />
      </Chapter>
      {group("Stato e dadi vita", [
        "Ispirazione eroica",
        ...counters,
        "Armatura indossata",
        "Scudo",
      ])}
      {Object.entries(records).map(([kind, keys]) => {
        const entries = rows(fields, kind as keyof typeof records);
        return (
          entries.length > 0 && (
            <Chapter
              key={kind}
              title={
                kind === "Arma o trucchetto"
                  ? "Armi e trucchetti"
                  : "Incantesimi preparati"
              }
              expanded
            >
              {entries.map((prefix) => (
                <dl className="sheet-notes" key={prefix}>
                  {keys.map((key) => {
                    const value = display[prefix + " · " + key];
                    return (
                      value && (
                        <div key={key}>
                          <dt>{key}</dt>
                          <dd>{measure(prefix + " · " + key, value)}</dd>
                        </div>
                      )
                    );
                  })}
                </dl>
              ))}
            </Chapter>
          )
        );
      })}
      <AutomaticMagic
        fields={{ ...fields, Classe: origins?.class?.label ?? fields.Classe }}
        spells={spellList(
          spellbook,
          links.filter((r) => r.category === "spell"),
          new Map(),
        )}
        guide={guide}
      />
      {group("Magia e slot", [
        "Caratteristica magica",
        "Modificatore magico",
        "CD incantesimi",
        "Attacco magico",
        ...slotLevels.flatMap((level) => [
          "Slot " + level + " totali",
          "Slot " + level + " spesi",
        ]),
      ])}
      {group("Competenze, sintonia e monete", [...gear, ...coins])}
      {group("Identità, tratti e capacità", [
        ...identityFields.slice(1),
        ...profile,
        ...narrative,
        "Ordine",
        "Stile di combattimento",
        "Maestrie nelle armi",
        "Magie concesse",
        "Sensi",
        "Resistenze",
        "Immunità",
        "Capacità di trasporto (lb)",
        "Peso trasportato (lb)",
        "Focus e componenti",
        "Armi impugnate",
        "Caratteristica del talento",
        "Caratteristica della specie",
        ...Object.keys(fields).filter((k) => k.startsWith("Opzione · ")),
        ...story,
      ])}
      {(notes.length > 0 || spells.length > 0) && (
        <dl className="sheet-notes" aria-label="Abilità e risorse">
          {notes.map((name) => (
            <div key={name}>
              <dt>
                {name === "Incantesimi" ? "Note sugli incantesimi" : name}
              </dt>
              <dd>{measure(name, display[name])}</dd>
            </div>
          ))}
          {!!spells.length && (
            <div>
              <dt>Incantesimi appresi</dt>
              <dd>{spells.join(", ")}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

export function AutomaticMagic({
  fields,
  spells,
  guide,
}: {
  fields: Fields;
  spells: Map<string, SpellInfo>;
  guide?: Guidance;
}) {
  const automatic = automaticMagic(fields, spells, guide);
  if (!automatic.size) return null;
  return (
    <Chapter title="Magie disponibili senza preparazione" expanded>
      <ul>
        {[...automatic].map(([key, name]) => (
          <li key={key}>{name}</li>
        ))}
      </ul>
    </Chapter>
  );
}
