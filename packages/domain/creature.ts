import { harm } from "./play";

type Json = unknown;
type Box = Record<string, Json>;
const box = (value: Json): Box =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Box)
    : {};
const list = (value: Json) => (Array.isArray(value) ? value : []);
const whole = (value: Json) => {
  const found = /-?\d+/.exec(
    typeof value === "string" || typeof value === "number" ? String(value) : "",
  );
  return found ? Number(found[0]) : undefined;
};

export const abilities = [
  ["str", "Forza"],
  ["dex", "Destrezza"],
  ["con", "Costituzione"],
  ["int", "Intelligenza"],
  ["wis", "Saggezza"],
  ["cha", "Carisma"],
] as const;
type Ability = (typeof abilities)[number][0];

const kinds: Record<string, string> = {
  acid: "acido",
  bludgeoning: "contundenti",
  cold: "freddo",
  fire: "fuoco",
  force: "forza",
  lightning: "fulmine",
  necrotic: "necrotici",
  piercing: "perforanti",
  poison: "veleno",
  psychic: "psichici",
  radiant: "radiosi",
  slashing: "taglienti",
  thunder: "tuono",
};

/** Something of a creature that rolls: an attack, a save of others, damage. */
export type Move = {
  name: string;
  hit?: number;
  harm?: string;
  type?: string;
  save?: { ability: string; dc: number };
};
export type Creature = {
  hits: number;
  formula: string;
  ac?: number;
  init: number;
  speed?: number;
  size: number;
  saves: { name: string; bonus: number }[];
  moves: Move[];
};

function sentences(value: Json): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(sentences);
  const { entries, items, entry } = box(value);
  return [entries, items, entry].flatMap((part) =>
    part ? sentences(part) : [],
  );
}

function move(value: Json): Move | null {
  const text = sentences(box(value).entries).join(" ");
  const hit = /\{@hit ([+-]?\d+)/.exec(text)?.[1];
  // Every part of the damage of the first effect: "5 ({@damage 1d6 + 2}) Fire".
  const parts: string[] = [];
  const types = new Set<string>();
  const effect = text.split(/\{@actSaveSuccess\}|\bor\b[^.]*if used with/i)[0];
  for (const found of effect.matchAll(
    /\{@damage ([^}|]+)[^}]*\}\)?\s*(\w+)?/g,
  )) {
    const part = harm(found[1]);
    if (!part || parts.length === 3) continue;
    parts.push(part.formula);
    const type = kinds[(found[2] ?? "").toLowerCase()];
    if (type) types.add(type);
    // An attack hits once: what follows a dot is another effect.
    if (!/^[^.]*\bplus\b/.test(effect.slice(found.index + found[0].length)))
      break;
  }
  const dc = /\{@dc (\d+)/.exec(text)?.[1];
  const word = (
    /\{@actSave (\w{3})/.exec(text)?.[1] ??
    /(\w{3})\w* saving throw/i.exec(text)?.[1] ??
    ""
  ).toLowerCase();
  const ability = abilities.find(([key]) => key === word)?.[1];
  if (hit === undefined && !parts.length && !(dc && ability)) return null;
  return {
    name: String(box(value).name ?? "Azione")
      .replace(
        /\{@recharge ?(\d*)[^}]*\}/g,
        (_, from) => `(ricarica ${from || 6})`,
      )
      .replace(/\{@\w+ ?([^}|]*)[^}]*\}/g, "$1")
      .trim()
      .slice(0, 100),
    ...(hit === undefined ? {} : { hit: Number(hit) }),
    ...(parts.length
      ? { harm: parts.join("+"), type: [...types].join(", ") }
      : {}),
    ...(dc && ability ? { save: { ability, dc: Number(dc) } } : {}),
  };
}

const cells: Record<string, number> = { L: 2, H: 3, G: 4 };

/** What the table needs from the record of a creature in the manuals. */
export function creature(record: Box): Creature {
  const score = (key: Ability) =>
    Math.floor(((whole(record[key]) ?? 10) - 10) / 2);
  const cr = String(box(record.cr).cr ?? record.cr ?? "0");
  const rating = cr.includes("/") ? 0 : Number(cr) || 0;
  const training = 2 + Math.floor((Math.max(1, rating) - 1) / 4);
  const hp = box(record.hp);
  const armor = list(record.ac)[0] ?? record.ac;
  const initiative = record.initiative;
  const speed = box(record.speed).walk ?? record.speed;
  return {
    hits: Math.min(
      9999,
      Math.max(
        1,
        whole(hp.average) ?? whole(hp.special) ?? whole(record.hp) ?? 1,
      ),
    ),
    formula: typeof hp.formula === "string" ? hp.formula : "",
    ac: whole(box(armor).ac ?? armor),
    init:
      typeof initiative === "number"
        ? initiative
        : score("dex") +
          (whole(box(initiative).proficiency) ?? 0) * training +
          (whole(box(initiative).bonus) ?? 0),
    speed: whole(box(speed).number ?? speed),
    size: cells[String(list(record.size)[0] ?? record.size)] ?? 1,
    saves: abilities.map(([key, name]) => ({
      name,
      bonus: whole(box(record.save)[key]) ?? score(key),
    })),
    moves: [record.action, record.bonus, record.reaction, record.legendary]
      .flatMap(list)
      .map(move)
      .filter((one): one is Move => !!one),
  };
}
