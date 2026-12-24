import type { Guidance } from "./guidance";
import { classes, lookup, type Fields } from "./creation";
import type { BookRef } from "./sheet-library";

export type SpellInfo = Pick<BookRef, "label" | "level" | "classes">;
type Book = Record<string, Record<string, string>>;
export const modeKey = "Modalità magia";
export const spellKey = (name: string) =>
  name.trim().replaceAll("’", "'").replace(/\s+/g, " ").toLowerCase();

export function campaignLevels(
  rows: {
    version: string;
    entry: string;
    description: string;
  }[],
) {
  const levels = new Map<string, number>();
  for (const row of rows) {
    const match = /\bLivello ([0-9])\b/i.exec(row.description);
    if (match) levels.set(row.version + "/" + row.entry, Number(match[1]));
  }
  return levels;
}

export function spellList(
  book: Book = {},
  learned: SpellInfo[],
  levels: Map<string, number>,
) {
  const spells = new Map<string, SpellInfo>();
  for (const [version, entries] of Object.entries(book))
    for (const [id, label] of Object.entries(entries))
      spells.set(spellKey(label), {
        label,
        level: levels.get(version + "/" + id),
      });
  for (const spell of learned) spells.set(spellKey(spell.label), spell);
  return spells;
}

export function classGrants(name: string, level: number) {
  const grants = [
    ["Artefice", 1, "Mending"],
    ["Druido", 1, "Speak with Animals"],
    ["Druido", 2, "Find Familiar"],
    ["Ranger", 1, "Hunter's Mark"],
    ["Paladino", 2, "Divine Smite"],
    ["Paladino", 5, "Find Steed"],
    ["Warlock", 9, "Contact Other Plane"],
    ["Bardo", 20, "Power Word Heal"],
    ["Bardo", 20, "Power Word Kill"],
  ] as const;
  const className = lookup(classes, name)?.names[0];
  return grants
    .filter(([cls, at]) => cls === className && at <= level)
    .map(([, , spell]) => spell);
}
export function automaticMagic(
  fields: Fields,
  spells: Map<string, SpellInfo>,
  guide?: Guidance,
) {
  const automatic = new Map<string, string>();
  const add = (name: string) => automatic.set(spellKey(name), name);
  classGrants(fields.Classe, Number(fields.Livello)).forEach(add);
  if (!guide && fields["Magie automatiche"])
    fields["Magie automatiche"].split("\n").filter(Boolean).forEach(add);
  for (const key of guide?.fixed.keys() ?? [])
    add(spells.get(key)?.label ?? key);
  for (const [key, spell] of spells)
    if (
      spell.level === 0 ||
      (guide?.assigned.has(key) && guide.assigned.get(key) !== "Classe")
    )
      add(spell.label);
  return automatic;
}
const huntersMark = /^(hunter's mark|marchio del cacciatore)$/;
const speciesLimits = new Map([
  ["aasimar", 1],
  ["elfo", 1],
  ["elf", 1],
  ["gnomo", 2],
  ["gnome", 2],
  ["tiefling", 2],
]);

export function checkMagic(
  fields: Fields,
  spells: Map<string, SpellInfo>,
  guide?: Guidance,
  creating = false,
) {
  const rule = lookup(classes, fields.Classe);
  const supported = !!rule && Number(fields.Livello) === 1;
  const guided = supported && fields[modeKey] === "Guidata";
  const automatic = automaticMagic(
    { ...fields, "Magie automatiche": "" },
    new Map(),
    guide,
  );
  const issues = new Set<string>();
  const review = new Set<string>();
  const counters: string[] = [];
  const names = new Set<string>();
  const book = new Set<string>();
  const feats = new Set(
    [fields.Talento, ...(fields["Talenti aggiuntivi"] ?? "").split("\n")]
      .map((s) => spellKey(s || ""))
      .filter((s) => /^(iniziato alla magia|magic initiate)\b/.test(s)),
  );
  const species = spellKey(fields.Specie || "");
  const racial = speciesLimits.get(species) ?? 0;
  const ranger = rule?.names[0] === "Ranger";
  let prepared = 0,
    cantrips = 0,
    bonus = 0,
    tricks = 0,
    innate = 0,
    mark = 0;
  const classSpell = (label: string, level: number, info?: SpellInfo) => {
    if (level > 1) issues.add(label + " · livello massimo 1");
    if (info?.classes?.length) {
      if (
        !guide?.extended(info) &&
        !rule?.names.some((n) => info.classes?.includes(n))
      )
        issues.add(label + " · fuori dalla lista di classe");
    } else review.add("Verifica con il master le liste di classe mancanti.");
    if (level > 0) book.add(spellKey(label));
  };
  function granted(key: string) {
    const from = guide?.assigned.get(key);
    return automatic.has(key) || (from && from !== "Classe");
  }
  if (guide?.className)
    for (const label of guide.invalid)
      issues.add(
        label +
          " · origine o limite incompatibile. Verifica la fonte o rimuovi la magia.",
      );
  const kind = "Incantesimo preparato";
  const rows = Math.min(50, Number(fields[kind + " · righe"]) || 0);
  for (let i = 1; i <= rows; i++) {
    const prefix = kind + " " + i + " · ";
    const label = fields[prefix + "Nome"]?.trim();
    if (!label) {
      issues.add("Riga " + i + " · inserisci il nome o rimuovi la riga");
      continue;
    }
    const key = spellKey(label);
    if (names.has(key)) issues.add(label + " · già preparato");
    names.add(key);
    const info = spells.get(key);
    const raw = fields[prefix + "Livello"];
    if (!/^[0-9]$/.test(raw ?? "")) {
      issues.add(label + " · indica il livello (0 per i trucchetti)");
      continue;
    }
    const level = Number(raw);
    if (info?.level !== undefined && level !== info.level)
      issues.add(label + " · il livello del manuale è " + info.level);
    if (granted(key)) continue;
    const origin = fields[prefix + "Origine magia"];
    if (origin === "Iniziato alla magia") {
      if (level > 1) issues.add(label + " · il talento arriva al livello 1");
      if (
        info?.classes?.length &&
        !["Wizard", "Druid", "Cleric"].some((c) => info.classes?.includes(c))
      )
        issues.add(label + " · verifica la lista del talento");
      if (level === 0) tricks++;
      else bonus++;
    } else if (origin === "Specie") {
      innate++;
      if (
        level !== 0 ||
        (species === "aasimar" && !["luce", "light"].includes(key))
      )
        issues.add(label + " · verifica il trucchetto di specie");
      review.add("Verifica i trucchetti della stirpe con il master.");
    } else if (ranger && huntersMark.test(key)) {
      mark++;
      if (level !== 1) issues.add("Marchio del cacciatore è di livello 1");
    } else {
      classSpell(label, level, info);
      if (level === 0) cantrips++;
      else prepared++;
    }
  }
  for (const [key, info] of spells) {
    if (names.has(key) || granted(key)) continue;
    if (info.level === undefined) {
      issues.add(
        info.label + " · prepara e indica il livello o usa la modalità libera",
      );
      continue;
    }
    if (ranger && huntersMark.test(key)) continue;
    classSpell(info.label, info.level, info);
    if (info.level === 0) cantrips++;
    else if (!rule?.magic)
      issues.add(info.label + " · indica la fonte nella preparazione");
  }
  function count(title: string, value: number, limit = 0, required = true) {
    if (!limit && !value) return;
    const message = title + " " + value + "/" + limit;
    counters.push(message);
    if (value > limit) issues.add(message + " · limite superato");
    if (required && value < limit) review.add(message);
  }
  count("Trucchetti", cantrips, (rule?.cantrips ?? 0) + (guide?.bonus ?? 0));
  if (!creating) count("Preparati", prepared, rule?.prepared);
  if (rule?.bookSize) count("Libro", book.size, rule.bookSize);
  if (guide?.className) {
    for (const [name, limit] of guide.limits) {
      count(
        name,
        [...guide.assigned].filter(
          ([key, from]) => from === name && !guide.fixed.has(key),
        ).length,
        limit,
      );
    }
    for (const note of guide.reviews) review.add(note);
  }
  if (!guide?.className || tricks || bonus) {
    count("Trucchetti del talento", tricks, feats.size * 2);
    count("Incantesimi del talento", bonus, feats.size);
  }
  if (!guide?.className || innate)
    count(
      "Trucchetti di specie",
      innate,
      racial,
      species !== "gnomo" && species !== "gnome",
    );
  if (ranger && mark > 1) issues.add("Marchio del cacciatore · già preparato");
  const slots = rule?.slots ?? 0;
  for (let i = 1; i <= 9; i++) {
    const total = Number(fields["Slot " + i + " totali"] || 0);
    const spent = Number(fields["Slot " + i + " spesi"] || 0);
    if (total !== (i === 1 ? slots : 0))
      issues.add(
        "Slot di livello " + i + " · previsti " + (i === 1 ? slots : 0),
      );
    if (spent < 0 || spent > total || !Number.isInteger(spent))
      issues.add("Slot di livello " + i + " · controlla quelli spesi");
  }
  if (slots)
    counters.push(
      "Slot disponibili " +
        (slots - Number(fields["Slot 1 spesi"] || 0)) +
        "/" +
        slots,
    );
  return {
    guided,
    supported,
    slots,
    counters,
    initiate: feats.size > 0,
    errors: guided ? [...issues] : [],
    review: guided ? [...review] : [],
  };
}
