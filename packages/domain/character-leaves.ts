import { classes, lookup, modifier, training, type Fields } from "./creation";
import { spellKey, type SpellInfo } from "./magic";

/** One entry per line, or per comma outside brackets when there is one line. */
export function entries(text = "") {
  const lines = text.split("\n").filter((line) => line.trim());
  return (lines.length > 1 ? lines : text.split(/,\s*(?![^()]*\))/))
    .map((part) => part.trim())
    .filter(Boolean);
}

export type InventoryRow = { name: string; quantity: number; note: string };
/** Reads "Corda × 2 · Zaino", one item per line. */
export function inventory(text = ""): InventoryRow[] {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [item, ...note] = line.trim().split(" · ");
      const match = /^(.+?)\s*[×x]\s*(\d+)$/.exec(item);
      return {
        name: match ? match[1] : item,
        quantity: match ? Number(match[2]) : 1,
        note: note.join(" · "),
      };
    });
}

export type Resource = {
  name: string;
  left?: number;
  total?: number;
  note: string;
};
/** Reads "Ira 2/3 · riposo lungo". Any other line stays as it was written. */
export function resources(text = ""): Resource[] {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const match = /^(.+?)[\s:·]+(\d+)\s*\/\s*(\d+)\s*(.*)$/.exec(line.trim());
      if (!match || Number(match[2]) > Number(match[3]))
        return { name: line.trim(), note: "" };
      return {
        name: match[1],
        left: Number(match[2]),
        total: Number(match[3]),
        note: match[4].replace(/^·\s*/, ""),
      };
    });
}

/** Extra Attack of the 2024 classes. Subclasses can grant more. */
export function attacksPerAction(className: string, level: number) {
  const name = lookup(classes, className)?.names[0];
  if (name === "Guerriero")
    return level >= 20 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  return ["Barbaro", "Monaco", "Paladino", "Ranger"].includes(name ?? "") &&
    level >= 5
    ? 2
    : 1;
}

/** Finds in the text of a manual when a capability is used. */
export function activation(text: string) {
  const plain = text.replace(/\{@\w+ ([^|}]+)[^}]*\}/g, "$1");
  return {
    bonus: /\b(?:as|take|use|with) (?:a|your) bonus action\b/i.test(plain),
    reaction:
      /(?<!(?:can't|cannot|can’t) )\b(?:as|take|use|with) (?:a|your) reaction\b/i.test(
        plain,
      ),
  };
}

export function carrying(fields: Fields, species = "") {
  const strength = Number(fields.Forza);
  if (!Number.isInteger(strength) || strength < 1)
    return Number(fields["Capacità di trasporto (lb)"]) || undefined;
  const sizes: Record<string, number> = {
    Minuscola: 7.5,
    Grande: 30,
    Enorme: 60,
    Mastodontica: 120,
  };
  const factor = sizes[fields.Taglia] ?? 15;
  return strength * (/^goliath$/i.test(species.trim()) ? factor * 2 : factor);
}

export function slots(fields: Fields) {
  return Array.from({ length: 9 }, (_, i) => {
    const total = Math.max(0, Number(fields[`Slot ${i + 1} totali`]) || 0);
    const spent = Math.max(0, Number(fields[`Slot ${i + 1} spesi`]) || 0);
    return { level: i + 1, total, left: Math.max(0, total - spent) };
  });
}

/** A feat or a species can cast with its own ability. */
export function extraCasting(fields: Fields) {
  return (
    [
      ["Talento", fields["Caratteristica del talento"]],
      ["Specie", fields["Caratteristica della specie"]],
    ] as const
  ).flatMap(([source, ability]) => {
    if (!ability) return [];
    const attack = modifier(fields, ability) + training(fields);
    return [{ source, ability, dc: 8 + attack, attack }];
  });
}

/** Shortens a casting time to A, AB or Re when it is one of those. */
export function castingTime(text = "") {
  const time = text.trim().toLowerCase();
  if (/^(ab|(1 )?(azione bonus|bonus action))\b/.test(time)) return "AB";
  if (/^(re|(1 )?(reazione|reaction))\b/.test(time)) return "Re";
  if (/^(a|(1 )?(azione|action))$/.test(time)) return "A";
  return text.trim();
}

export type SpellRow = {
  label: string;
  level?: number;
  state: "Preparato" | "Sempre disponibile" | "Nel libro" | "Conosciuto";
  source: string;
  time: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  components: string;
  note: string;
};
/** Joins prepared, granted and known spells, each of them once. */
export function spellRows(
  fields: Fields,
  known: Map<string, SpellInfo>,
  granted: Map<string, string>,
) {
  const rows = new Map<string, SpellRow>();
  const kind = "Incantesimo preparato";
  const count = Math.min(50, Number(fields[kind + " · righe"]) || 0);
  const blank = {
    source: "",
    time: "",
    range: "",
    duration: "",
    concentration: false,
    ritual: false,
    components: "",
    note: "",
  };
  for (let i = 1; i <= count; i++) {
    const get = (name: string) =>
      (fields[`${kind} ${i} · ${name}`] ?? "").trim();
    const label = get("Nome") || "Senza nome";
    const named = spellKey(label);
    const key = get("Nome") && !rows.has(named) ? named : named + " " + i;
    const level = get("Livello");
    rows.set(key, {
      label,
      level: level === "" ? known.get(named)?.level : Number(level),
      state: granted.has(named) ? "Sempre disponibile" : "Preparato",
      source: get("Origine magia"),
      time: get("Tempo di lancio"),
      range: get("Gittata"),
      duration: get("Durata"),
      concentration: get("Concentrazione") === "Sì",
      ritual: get("Rituale") === "Sì",
      components: get("Componenti") || (get("Materiale") === "Sì" ? "M" : ""),
      note: get("Note"),
    });
  }
  for (const [key, label] of granted)
    if (!rows.has(key))
      rows.set(key, {
        ...blank,
        label,
        level: known.get(key)?.level,
        state: "Sempre disponibile",
      });
  const book = !!lookup(classes, fields.Classe)?.bookSize;
  for (const [key, { label, level }] of known)
    if (!rows.has(key))
      rows.set(key, {
        ...blank,
        label,
        level,
        state: book && level !== 0 ? "Nel libro" : "Conosciuto",
      });
  return [...rows.values()];
}
