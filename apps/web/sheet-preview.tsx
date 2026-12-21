import {
  adjustments,
  explain,
  proficiency,
  stats,
  values,
  manual,
} from "../../packages/domain/sheet";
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
}: {
  fields: Record<string, string>;
  origins?: Origins;
  spellbook?: Spellbook;
}) {
  const level = Number(fields.Livello);
  const combat = values.slice(1).filter((name) => fields[name]?.trim());
  const spells = Object.values(spellbook ?? {}).flatMap(Object.values);
  const notes = manual.filter(
    (name) =>
      fields[name]?.trim() &&
      (name !== "Incantesimi appresi" || !spells.length),
  );
  return (
    <div className="sheet-preview">
      <header>
        <small>
          {level >= 1 && level <= 20 && Number.isInteger(level)
            ? `Livello ${level} · Competenza +${proficiency(level)}`
            : "Scheda personaggio"}
        </small>
        <h3>{fields.Nome}</h3>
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
      {!!combat.length && (
        <dl className="sheet-statline" aria-label="Combattimento">
          {combat.map((name) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{fields[name]}</dd>
            </div>
          ))}
        </dl>
      )}
      {(notes.length > 0 || spells.length > 0) && (
        <dl className="sheet-notes" aria-label="Abilità e risorse">
          {notes.map((name) => (
            <div key={name}>
              <dt>
                {name === "Incantesimi" ? "Note sugli incantesimi" : name}
              </dt>
              <dd>{fields[name]}</dd>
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
