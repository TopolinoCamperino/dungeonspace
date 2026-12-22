import { classes, lookup, modifier } from "./creation";
import { stats } from "./sheet";

export type BookRef = {
  source: string;
  entry: string;
  label: string;
  revision: string;
  category: string;
  level?: number;
  classes?: string[];
  additionalFeat?: boolean;
};
export type BookChoice = BookRef & {
  className?: string;
  itemType?: string;
};

export const originFields = {
  class: "Classe",
  background: "Background",
  race: "Specie",
  feat: "Talento",
} as const;
type Slot = keyof typeof originFields;

export function slotFor(category: string) {
  return Object.hasOwn(originFields, category) ? (category as Slot) : undefined;
}

export function acceptsSubclass(row: BookChoice, name: string) {
  return (
    row.category !== "subclass" ||
    (!!name &&
      !!row.className &&
      (row.className.toLowerCase() === name.trim().toLowerCase() ||
        !!lookup(classes, name)?.names.includes(row.className)))
  );
}

export function sameEntry(a: BookRef, b: BookRef) {
  return (
    a.entry === b.entry &&
    a.source === b.source &&
    a.category === b.category &&
    a.label === b.label &&
    a.revision === b.revision
  );
}

export function bookRefs(value: unknown): BookRef[] {
  return Array.isArray(value)
    ? value.filter(
        (r) =>
          r &&
          [r.entry, r.source, r.category, r.label, r.revision].every(
            (v) => typeof v === "string" && v.length > 0,
          ),
      )
    : [];
}

export function importChoice(
  fields: Record<string, string>,
  refs: BookRef[],
  choice: BookChoice,
  record: Record<string, unknown> = {},
) {
  const { category, source, entry, label, revision } = choice;
  const extra = category === "feat" && choice.additionalFeat;
  const slot = extra ? undefined : slotFor(category);
  const target = slot
    ? originFields[slot]
    : category === "subclass"
      ? "Sottoclasse"
      : undefined;
  const next = { ...fields };
  let links = refs.filter((r) => !sameEntry(r, choice));
  if (target) {
    if (
      category === "class" &&
      fields.Classe !== label &&
      links.some((r) => r.category === "subclass")
    ) {
      delete next.Sottoclasse;
      links = links.filter((r) => r.category !== "subclass");
    }
    next[target] = label;
    links = links.filter((r) => r.category !== category || r.additionalFeat);
  }
  function append(key: string) {
    const values = next[key]?.split("\n") ?? [];
    if (!values.includes(label))
      next[key] = [...values.filter(Boolean), label].join("\n");
  }
  if (
    [
      "item",
      "baseitem",
      "magicvariant",
      "itemGroup",
      "weapon",
      "armor",
      "tool",
    ].includes(category)
  ) {
    append("Equipaggiamento");
    const type = choice.itemType?.split("|")[0];
    if (type === "M" || type === "R" || category === "weapon") {
      const kind = "Arma o trucchetto";
      const count = Number(next[kind + " · righe"]) || 0;
      if (
        count < 50 &&
        !Array.from(
          { length: count },
          (_, i) => next[kind + " " + (i + 1) + " · Nome"],
        ).includes(label)
      ) {
        next[kind + " · righe"] = String(count + 1);
        const prefix = kind + " " + (count + 1) + " · ";
        next[prefix + "Nome"] = label;
        if (typeof record.dmg1 === "string") {
          const damage = new Map([
            ["P", "perforanti"],
            ["S", "taglienti"],
            ["B", "contundenti"],
          ]);
          next[prefix + "Danno e tipo"] = [
            record.dmg1,
            damage.get(String(record.dmgType)) ?? record.dmgType,
          ]
            .filter(Boolean)
            .join(" ");
        }
      }
    }
  }
  if (category === "language") append("Linguaggi");
  if (
    [
      "optionalfeature",
      "classFeature",
      "subclassFeature",
      "charoption",
      "itemMastery",
    ].includes(category)
  )
    append("Tratti e capacità");
  const ref: BookRef = { category, source, entry, label, revision };
  if (extra) {
    append("Talenti aggiuntivi");
    ref.additionalFeat = true;
  }
  if (category === "spell" && Number.isInteger(choice.level))
    ref.level = choice.level;
  if (category === "spell" && choice.classes?.length)
    ref.classes = choice.classes;
  return { fields: next, library: [...links, ref] };
}

const skillNames = new Map(
  Object.entries({
    athletics: "Atletica",
    acrobatics: "Acrobazia",
    stealth: "Furtività",
    "sleight of hand": "Rapidità di mano",
    arcana: "Arcano",
    investigation: "Indagare",
    nature: "Natura",
    religion: "Religione",
    history: "Storia",
    "animal handling": "Addestrare animali",
    insight: "Intuizione",
    medicine: "Medicina",
    perception: "Percezione",
    survival: "Sopravvivenza",
    deception: "Inganno",
    intimidation: "Intimidire",
    performance: "Intrattenere",
    persuasion: "Persuasione",
  }),
);

export function backgroundRule(label: string, record: Record<string, unknown>) {
  const first = (key: string) =>
    Array.isArray(record[key]) ? record[key][0] : undefined;
  const from = first("ability")?.choose?.weighted?.from;
  if (!Array.isArray(from) || from.length !== 3) return;
  const bonuses = from.map(
    (key) => stats[["str", "dex", "con", "int", "wis", "cha"].indexOf(key)],
  );
  const skills = Object.keys(first("skillProficiencies") ?? {}).map((key) =>
    skillNames.get(key),
  );
  const tool = Object.keys(first("toolProficiencies") ?? {})[0];
  const feat = Object.keys(first("feats") ?? {})[0]?.split("|")[0];
  if (
    !bonuses.every(Boolean) ||
    skills.length !== 2 ||
    !skills.every((s): s is string => !!s) ||
    !tool ||
    !feat
  )
    return;
  return {
    names: [label],
    stats: bonuses,
    skills,
    tool: tool.replace(/([A-Z])/g, " $1").replace(/^any /, "A scelta · "),
    feat,
  };
}

export function wearArmor(
  fields: Record<string, string>,
  choice: BookChoice,
  ac: unknown,
) {
  const type = choice.itemType?.split("|")[0];
  if (!type || !["LA", "MA", "HA"].includes(type) || typeof ac !== "number")
    return fields;
  const dex = modifier(fields, "Destrezza");
  return {
    ...fields,
    "Armatura indossata": choice.label,
    CA: String(
      ac +
        (type === "LA" ? dex : type === "MA" ? Math.min(2, dex) : 0) +
        (fields.Scudo === "Sì" ? 2 : 0),
    ),
  };
}
