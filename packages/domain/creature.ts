import type { AreaShape } from "./area";
import { harm } from "./play";
import { skillNames } from "./sheet-library";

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

export type Roll = {
  formula: string;
  type?: string;
  /** Damage when missing. */
  kind?: "heal" | "roll";
  /** Only for who fails the save of the move. */
  save?: true;
  note?: string;
};
/** How often something can be used, and what gives it back. */
export type Limit = { uses: number; per: string; from?: number };
/** Something that a creature does. The first roll belongs to the attack. */
export type Move = {
  name: string;
  hit?: number;
  save?: { ability: string; dc: number };
  rolls: Roll[];
  limit?: Limit;
  /** How many legendary actions it takes. */
  cost?: number;
  text?: Json;
};
export type Group = { name: string; moves: Move[] };
export type Spell = {
  name: string;
  source: string;
  note: string;
  level?: number;
};
export type Casting = {
  name: string;
  text?: Json;
  hit?: number;
  dc?: number;
  groups: {
    label: string;
    uses?: number;
    /** Every spell has its own uses. */
    each?: boolean;
    spells: Spell[];
  }[];
};
export type Creature = {
  hits: number;
  formula: string;
  ac?: number;
  init: number;
  speed?: number;
  size: number;
  checks: { name: string; bonus: number }[];
  saves: { name: string; bonus: number }[];
  skills: { name: string; bonus: number }[];
  groups: Group[];
  castings: Casting[];
  legendary: number;
};
export const legendaryKey = "Azioni leggendarie";
export const groupNames = [
  "Azioni",
  "Azioni bonus",
  "Reazioni",
  legendaryKey,
  "Azioni mitiche",
  "Tratti",
];

function sentences(value: Json): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(sentences);
  const { entries, items, entry } = box(value);
  return [entries, items, entry].flatMap((part) =>
    part ? sentences(part) : [],
  );
}

/** Every group of dice in a text: "5 ({@damage 1d6 + 2}) Fire damage". */
function rolls(text: string): Roll[] {
  const found = [
    ...text.matchAll(/\{@(damage|dice) ([^}|]+)[^}]*\}\)?\s*(\w+)?/g),
  ];
  const made: Roll[] = [];
  let end = 0;
  let parts = 0;
  let open = false;
  for (const match of found) {
    const part = harm(match[2].replace(/(^|[^\d])d(?=\d)/g, "$11d"));
    const between = text.slice(end, match.index);
    const after = text.slice(
      match.index + match[0].length - (match[3] ?? "").length,
    );
    end = match.index + match[0].length;
    if (!part) {
      open = false;
      continue;
    }
    if (match[1] === "dice") {
      open = false;
      const heals =
        /^hit points/i.test(after) ||
        /regains? [^.]*hit points equal to[^.]*$/i.test(between);
      made.push({ formula: part.formula, kind: heals ? "heal" : "roll" });
      continue;
    }
    const type = kinds[(match[3] ?? "").toLowerCase()];
    const last = made.at(-1);
    // An attack hits once: a dot or an alternative starts another effect.
    if (
      last &&
      open &&
      parts < 3 &&
      /^[^.]*\bplus\b[^.]*$/.test(between) &&
      !/\bor\b/.test(between)
    ) {
      last.formula += "+" + part.formula;
      if (type && !last.type?.split(", ").includes(type))
        last.type = [last.type, type].filter(Boolean).join(", ");
      parts++;
    } else {
      made.push({ formula: part.formula, ...(type ? { type } : {}) });
      parts = 1;
    }
    open = true;
  }
  return made.filter(
    (one, i) =>
      made.findIndex(
        (other) =>
          other.formula === one.formula &&
          other.type === one.type &&
          other.kind === one.kind,
      ) === i,
  );
}

function limitOf(name: string): Limit | undefined {
  const recharge = /\{@recharge ?(\d*)|\(Recharge (\d)/i.exec(name);
  if (recharge)
    return {
      uses: 1,
      per: "ricarica",
      from: Number(recharge[1] || recharge[2]) || 6,
    };
  const daily = /\((\d+)\/Day/i.exec(name);
  if (daily) return { uses: Number(daily[1]), per: "giorno" };
  if (/\(Recharges after a (Short|Long)/i.test(name))
    return { uses: 1, per: "riposo" };
}
const clean = (text: string) =>
  text
    .replace(
      /\{@recharge ?(\d*)[^}]*\}/g,
      (_, from) => `(ricarica ${from || 6})`,
    )
    .replace(/\{@\w+ ?([^}|]*)[^}]*\}/g, "$1")
    .trim()
    .slice(0, 80);

function move(value: Json): Move {
  const { name: raw, entries } = box(value);
  const text = sentences(entries).join(" ");
  const name = String(raw ?? "Azione");
  const hit = /\{@hit ([+-]?\d+)/.exec(text)?.[1];
  const asked = /\{@dc (\d+)/.exec(text);
  const word = (
    /\{@actSave (\w{3})/.exec(text)?.[1] ??
    /(\w{3})\w* saving throw/i.exec(text)?.[1] ??
    ""
  ).toLowerCase();
  const ability = abilities.find(([key]) => key === word)?.[1];
  const save = asked && ability ? { ability, dc: Number(asked[1]) } : undefined;
  const cost = /\(costs (\d) actions/i.exec(name)?.[1];
  const limit = limitOf(name);
  // What comes before the save does not depend on it.
  const early = save
    ? rolls(text.slice(0, asked!.index)).length
    : Number.POSITIVE_INFINITY;
  return {
    name: clean(name),
    ...(hit === undefined ? {} : { hit: Number(hit) }),
    ...(save ? { save } : {}),
    rolls: rolls(text).map((roll, i) =>
      i >= early && !roll.kind ? { ...roll, save: true } : roll,
    ),
    ...(limit ? { limit } : {}),
    ...(cost ? { cost: Number(cost) } : {}),
    text: entries,
  };
}

function spellOf(value: Json): Spell[] {
  const text = String(box(value).entry ?? value);
  const found = /\{@spell ([^}|]+)\|?([^}|]*)[^}]*\}/.exec(text);
  if (!found) return [];
  const note = clean(text.replace(found[0], "")).replace(/^\((.*)\)$/, "$1");
  const level = /level (\d)|(\d)(?:st|nd|rd|th)[- ]level/i.exec(note);
  return [
    {
      name: found[1],
      source: found[2] || "PHB",
      note,
      ...(level ? { level: Number(level[1] ?? level[2]) } : {}),
    },
  ];
}
const often: Record<string, string> = {
  daily: "al giorno",
  rest: "a riposo",
  restLong: "a riposo lungo",
  recharge: "con ricarica",
  legendary: "leggendarie",
};
function casting(value: Json): Casting {
  const raw = box(value);
  const text = sentences(raw.headerEntries).join(" ");
  const hit = /\{@hit ([+-]?\d+)/.exec(text)?.[1];
  const dc = /\{@dc (\d+)/.exec(text)?.[1];
  const group = (label: string, spells: Json) => ({
    label,
    spells: list(spells).flatMap(spellOf),
  });
  return {
    name: clean(String(raw.name ?? "Incantesimi")),
    text: raw.headerEntries,
    ...(hit === undefined ? {} : { hit: Number(hit) }),
    ...(dc === undefined ? {} : { dc: Number(dc) }),
    groups: [
      group("A volontà", raw.will),
      group("Sempre attivi", raw.constant),
      ...Object.entries(often).flatMap(([key, label]) =>
        Object.entries(box(raw[key])).map(([count, spells]) => {
          const each = count.endsWith("e");
          const uses = whole(count) ?? 1;
          return {
            ...group(`${uses} ${label}${each ? ", ciascuno" : ""}`, spells),
            uses,
            each,
          };
        }),
      ),
      ...Object.entries(box(raw.spells)).map(([level, spells]) => {
        const slots = whole(box(spells).slots);
        return {
          ...group(
            level === "0" ? "Trucchetti" : "Livello " + level,
            box(spells).spells,
          ),
          ...(slots ? { uses: slots } : {}),
        };
      }),
    ].filter(({ spells }) => spells.length),
  };
}

/** What a spell rolls when this creature casts it. */
export function spellMove(record: Box, by: Casting, spell: Spell): Move {
  const text = sentences(record.entries).join(" ");
  const word = String(list(record.savingThrow)[0] ?? "").slice(0, 3);
  const ability = abilities.find(([key]) => key === word)?.[1];
  const attack = list(record.spellAttack).length > 0;
  const made = rolls(text);
  const base = whole(record.level) ?? 0;
  const more = /\{@scaledamage ([^}|]+)\|[^|}]*\|([^}|]+)/.exec(
    sentences(record.entriesHigherLevel).join(" "),
  );
  const step = more && /^(\d+)(d\d+)$/.exec(more[2].trim());
  const extra = (spell.level ?? base) - base;
  if (
    step &&
    extra > 0 &&
    made[0] &&
    harm(more[1])?.formula === made[0].formula
  )
    made[0].formula += "+" + Number(step[1]) * extra + step[2];
  // The manuals do not say the level of a creature: every step is offered.
  for (const scale of [record.scalingLevelDice].flat())
    for (const [level, dice] of Object.entries(box(box(scale).scaling))) {
      const formula = harm(String(dice))?.formula;
      if (Number(level) > 1 && formula)
        made.push({
          formula,
          ...(made[0]?.type ? { type: made[0].type } : {}),
          note: "dal livello " + level,
        });
    }
  return {
    name: spell.name.charAt(0).toUpperCase() + spell.name.slice(1),
    ...(attack && by.hit !== undefined ? { hit: by.hit } : {}),
    ...(ability && by.dc ? { save: { ability, dc: by.dc } } : {}),
    rolls: made.map((roll, i) =>
      ability && by.dc && !roll.kind && !(attack && !i)
        ? { ...roll, save: true }
        : roll,
    ),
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
    checks: abilities.map(([key, name]) => ({ name, bonus: score(key) })),
    saves: abilities.map(([key, name]) => ({
      name,
      bonus: whole(box(record.save)[key]) ?? score(key),
    })),
    skills: Object.entries(box(record.skill)).flatMap(([key, value]) => {
      const name = skillNames.get(key);
      const bonus = whole(value);
      return name && bonus !== undefined ? [{ name, bonus }] : [];
    }),
    groups: [
      record.action,
      record.bonus,
      record.reaction,
      record.legendary,
      record.mythic,
      record.trait,
    ]
      .map((moves, i) => ({
        name: groupNames[i],
        moves: list(moves).map(move),
      }))
      .filter(({ moves }) => moves.length),
    castings: list(record.spellcasting).map(casting),
    legendary: list(record.legendary).length
      ? (whole(record.legendaryActions) ?? 3)
      : 0,
  };
}

/** The sheet that a master writes for an invented creature. */
export type Block = {
  scores: number[];
  saves: (number | null)[];
  skills: string;
  legendary: number;
  moves: {
    group: string;
    name: string;
    hit?: number;
    harm?: string;
    ability?: string;
    dc?: number;
    uses?: number;
    per?: string;
    text?: string;
  }[];
};
export const blockOf = (monster: unknown): Block | undefined => {
  const block = box(box(monster).block);
  return Array.isArray(block.moves) ? (block as Block) : undefined;
};

/** "2d6+4 taglienti, 1d6 fuoco" is rolled together. */
export function harmOf(text = ""): Roll | null {
  const parts = text
    .split(/[,;]|\be\b|\bpiù\b/i)
    .filter((part) => part.trim())
    .map((part) => harm(part));
  if (!parts.length || parts.length > 3 || parts.some((part) => !part))
    return null;
  const type = [...new Set(parts.map((part) => part!.type).filter(Boolean))]
    .join(", ")
    .slice(0, 60);
  return {
    formula: parts
      .map((part) => part!.formula)
      .join("+")
      .replace(/\+-/g, "-"),
    ...(type ? { type } : {}),
  };
}
/** "Percezione +5, Furtività +6", with the names of the sheets. */
export function skillsOf(text = "") {
  return text.split(/[,;\n]/).flatMap((part) => {
    const found = /^\s*(\D+?)\s*([+-]?\d{1,2})\s*$/.exec(part);
    return found ? [{ name: found[1], bonus: Number(found[2]) }] : [];
  });
}

export function invented(
  block: Block,
): Pick<
  Creature,
  "checks" | "saves" | "skills" | "groups" | "castings" | "legendary"
> {
  const checks = abilities.map(([, name], i) => ({
    name,
    bonus: Math.floor(((block.scores?.[i] ?? 10) - 10) / 2),
  }));
  return {
    checks,
    saves: checks.map(({ name, bonus }, i) => ({
      name,
      bonus: block.saves?.[i] ?? bonus,
    })),
    skills: skillsOf(block.skills),
    groups: groupNames
      .map((name) => ({
        name,
        moves: block.moves
          .filter((one) => one.group === name)
          .map((one): Move => {
            const roll = harmOf(one.harm);
            const asks = one.ability && one.dc;
            return {
              name: one.name,
              ...(one.hit === undefined ? {} : { hit: one.hit }),
              ...(asks ? { save: { ability: one.ability!, dc: one.dc! } } : {}),
              rolls: roll
                ? [
                    asks && one.hit === undefined
                      ? { ...roll, save: true }
                      : roll,
                  ]
                : [],
              ...(one.uses && one.per
                ? {
                    limit:
                      one.per === "ricarica"
                        ? { uses: 1, per: one.per, from: one.uses }
                        : { uses: one.uses, per: one.per },
                  }
                : {}),
              ...(one.text ? { text: one.text } : {}),
            };
          }),
      }))
      .filter(({ moves }) => moves.length),
    castings: [],
    legendary: block.moves.some(({ group }) => group === legendaryKey)
      ? block.legendary || 3
      : 0,
  };
}

/** What a target has to do to escape a move, and what it risks. */
export type Blast = {
  label: string;
  formula: string;
  type?: string;
  ability: string;
  dc: number;
  /** Who succeeds takes half the damage. */
  half: boolean;
  shape?: AreaShape;
  /** In squares. */
  length?: number;
  width?: number;
  height?: number;
};
const forms: Record<string, AreaShape> = {
  sphere: "Sfera",
  sfera: "Sfera",
  radius: "Sfera",
  raggio: "Sfera",
  emanation: "Emanazione",
  emanazione: "Emanazione",
  cylinder: "Cilindro",
  cilindro: "Cilindro",
  cone: "Cono",
  cono: "Cono",
  cube: "Cubo",
  cubo: "Cubo",
  line: "Linea",
  linea: "Linea",
};
/** Read the shape and any explicit dimensions. The table can adjust them. */
export function areaOf(
  text: string,
): Pick<Blast, "shape" | "length" | "width" | "height"> {
  const found =
    /(?<feet>\d+(?:\.\d+)?)-(?:foot|feet|ft)\b[^.]{0,80}?\b(?<form>sphere|emanation|cylinder|cone|cube|line)\b/i.exec(
      text,
    ) ??
    /(?<feet>\d+(?:\.\d+)?)-(?:foot|feet|ft)[ -](?<form>radius)\b/i.exec(
      text,
    ) ??
    /\b(?<form>cono|cubo|linea|sfera|emanazione|cilindro|raggio)\b[^.\d]{0,32}(?<feet>\d+(?:[.,]\d+)?)\s*(?:ft\b|pied[ei]\b)/i.exec(
      text,
    );
  if (!found?.groups) return {};
  const dimension = (value?: string) => {
    const n = Number(value?.replace(",", "."));
    return n > 0 && n <= 500 ? n / 5 : undefined;
  };
  const shape = forms[found.groups.form.toLowerCase()];
  const length = dimension(found.groups.feet);
  if (!length) return {};
  const phrase = text
    .slice(found.index)
    .split(/\.(?!\d)/)[0]
    .slice(0, 180);
  const width =
    shape === "Linea"
      ? dimension(
          /\b(\d+(?:\.\d+)?)-(?:foot|feet|ft)[ -]wide\b/i.exec(phrase)?.[1] ??
            /\blarg[ao](?:hezza)?\s*(?:di\s*)?(\d+(?:[.,]\d+)?)\s*(?:ft|pied[ei])/i.exec(
              phrase,
            )?.[1],
        )
      : undefined;
  const height =
    shape === "Cilindro"
      ? dimension(
          /\b(\d+(?:\.\d+)?)-(?:foot|feet|ft)[ -](?:high|tall)\b/i.exec(
            phrase,
          )?.[1] ??
            /\balt[oa]\s+(\d+(?:[.,]\d+)?)\s*(?:ft|pied[ei])/i.exec(
              phrase,
            )?.[1],
        )
      : undefined;
  return { shape, length, ...(width && { width }), ...(height && { height }) };
}
/** The damage of a move that asks for a save, if it is one. */
export function blastOf({ name, save, hit, rolls, text }: Move): Blast | null {
  const damage = rolls.filter((roll) => !roll.kind);
  const roll = damage.find((one) => one.save) ?? damage[0];
  if (!save || !roll || hit !== undefined) return null;
  const words = sentences(text ?? "").join(" ");
  return {
    label: name,
    formula: roll.formula,
    ...(roll.type ? { type: roll.type } : {}),
    ...save,
    half: !words || /\bhalf\b|metà|dimezza/i.test(words),
    ...areaOf(words),
  };
}
