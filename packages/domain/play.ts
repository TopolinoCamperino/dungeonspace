import type { Fields } from "./creation";
import { modifier } from "./creation";
import { resources } from "./character-leaves";
import { rest } from "./sheet";

/** What the table rolls: "2d6+1d4+3", with the dice the database accepts. */
const dice = "\\d{1,2}d(?:100|20|12|10|8|6|4)";
const formula = new RegExp(
  `^[+-]?(?:${dice}|\\d{1,3})(?:[+-](?:${dice}|\\d{1,3})){0,9}$`,
  "i",
);
export const isFormula = (text: string) =>
  formula.test(text.replace(/\s+/g, ""));

/** Splits "1d8 + 3 taglienti" in the dice to roll and the kind of damage. */
export function harm(text = "") {
  const found = new RegExp(
    `(?<![\\dd])[+-]?\\s*(?:${dice}|\\d{1,3})(?![\\dd])(?:\\s*[+-]\\s*(?:${dice}|\\d{1,3})(?![\\dd]))*`,
    "i",
  ).exec(text);
  if (!found) return null;
  const formula = found[0].replace(/\s+/g, "").replace(/^\+/, "").toLowerCase();
  if (!isFormula(formula)) return null;
  const type = (
    text.slice(0, found.index) + text.slice(found.index + found[0].length)
  )
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,·]+|[\s,·]+$/g, "");
  return { formula, type: type.slice(0, 60) };
}

export const d20 = (bonus: number) =>
  "1d20" + (bonus > 0 ? "+" + bonus : bonus < 0 ? bonus : "");

/** Uses or recovers one resource written as "Ira 2/3 · riposo lungo". */
export function spend(text = "", index: number, by: number) {
  let n = -1;
  return text
    .split("\n")
    .map((line) => {
      if (!line.trim() || ++n !== index) return line;
      const { left, total } = resources(line)[0];
      if (left === undefined || total === undefined) return line;
      const next = Math.min(total, Math.max(0, left + by));
      // Only the first number before the bar changes.
      return line.replace(/(\d+)(\s*\/\s*\d+)/, `${next}$2`);
    })
    .join("\n");
}

export function spendSlot(fields: Fields, level: number, by: number): Fields {
  const total = Number(fields[`Slot ${level} totali`]) || 0,
    spent = Number(fields[`Slot ${level} spesi`]) || 0;
  return {
    ...fields,
    [`Slot ${level} spesi`]: String(Math.min(total, Math.max(0, spent - by))),
  };
}

function recover(text: string | undefined, when: RegExp) {
  return (text ?? "")
    .split("\n")
    .map((line) => {
      const [row] = resources(line);
      return row?.total !== undefined && when.test(row.note)
        ? line.replace(/\d+(\s*\/\s*\d+)/, `${row.total}$1`)
        : line;
    })
    .join("\n");
}

/** A long rest also gives back the resources tied to any rest. */
export function longRest(fields: Fields): Fields {
  const next: Fields = { ...rest(fields) };
  // A sheet without a maximum keeps the hit points it has.
  if (!fields["PF massimi"]) next.PF = fields.PF;
  if (fields.Risorse) next.Risorse = recover(fields.Risorse, /lungo|breve/i);
  return next;
}

/** A short rest gives back what says so, and the slots of a pact. */
export function shortRest(fields: Fields, className = ""): Fields {
  const next: Fields = {
    ...fields,
    Riposi: [fields.Riposi, "Riposo breve"].filter(Boolean).join("\n"),
  };
  if (fields.Risorse) next.Risorse = recover(fields.Risorse, /breve/i);
  if (/^warlock$/i.test((className || fields.Classe || "").trim()))
    for (let level = 1; level <= 9; level++)
      if (fields[`Slot ${level} spesi`]) next[`Slot ${level} spesi`] = "0";
  return next;
}

/** Hit dice still available and the roll that spends one of them. */
export function hitDice(fields: Fields) {
  const sides = /d(\d+)/i.exec(fields["Dado vita"] ?? "")?.[1];
  const total = Number(fields["Dadi vita massimi"] || fields.Livello) || 0;
  const left = Math.max(0, total - (Number(fields["Dadi vita spesi"]) || 0));
  const bonus = modifier(fields, "Costituzione");
  return {
    left,
    total,
    formula:
      sides && isFormula("1d" + sides)
        ? `1d${sides}${bonus ? (bonus > 0 ? "+" : "") + bonus : ""}`
        : "",
  };
}

/** The conditions of the 2024 rules, with concentration first. */
export const conditions = [
  "Concentrazione",
  "Accecato",
  "Affascinato",
  "Afferrato",
  "Assordato",
  "Avvelenato",
  "Incapacitato",
  "Indebolimento",
  "Invisibile",
  "Paralizzato",
  "Pietrificato",
  "Privo di sensi",
  "Prono",
  "Spaventato",
  "Stordito",
  "Trattenuto",
];
