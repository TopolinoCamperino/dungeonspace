import { createHash } from "node:crypto";
import { revision } from "./beta-books.mjs";

export const digest = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
const schools = {
  A: "Abjuration",
  C: "Conjuration",
  D: "Divination",
  E: "Enchantment",
  V: "Evocation",
  I: "Illusion",
  N: "Necromancy",
  T: "Transmutation",
};
const ranges = {
  class: ["XPHB", 28, 82],
  race: ["XPHB", 84, 86],
  feat: ["XPHB", 87, 88],
  background: ["XPHB", 83, 83],
  spell: ["XPHB", 107, 175],
  monster: ["XMM", 258, 364],
  item: ["XDMG", 209, 253],
};
const normalize = (text) =>
  text.replaceAll("’", "'").replace(/\s+/gu, " ").trim().toLowerCase();

// Emit only individually matched fields. Never render an entry's prose, aliases,
// embedded tags, external references, illustrations or inherited properties.
function matchFields(kind, record, lines) {
  if (kind === "class" && lines[0] === "Core " + record.name + " Traits") {
    const die = record.hd?.faces;
    if (
      Number.isInteger(die) &&
      lines.slice(1, 6).some((l) => l.startsWith("Hit Point Die D" + die + " "))
    )
      return { die };
  }
  if (kind === "race" && lines[0]?.startsWith("Creature Type:")) {
    const speed = record.speed;
    if (
      Number.isInteger(speed) &&
      lines.slice(1, 6).includes("Speed: " + speed + " feet")
    )
      return { speed };
  }
  if (kind === "feat") {
    const types = {
      G: "General",
      O: "Origin",
      FS: "Fighting Style",
      EB: "Epic Boon",
    };
    const type = types[record.category];
    if (
      Object.hasOwn(types, record.category) &&
      lines[0]?.startsWith(type + " Feat")
    )
      return { type };
  }
  if (kind === "background" && lines[0]?.startsWith("Ability Scores:"))
    return {};
  if (kind === "spell") {
    const level = record.level;
    const school = schools[record.school];
    if (
      !Number.isInteger(level) ||
      level < 0 ||
      level > 9 ||
      !Object.hasOwn(schools, record.school)
    )
      return;
    const title =
      level === 0 ? school + " Cantrip" : "Level " + level + " " + school;
    if (
      !lines[0]?.startsWith(title + " (") ||
      !lines.slice(1, 4).some((l) => l.startsWith("Casting Time:"))
    )
      return;
    return { level, school };
  }
  if (kind === "monster") {
    const ac = record.ac?.[0],
      hp = record.hp?.average,
      cr = record.cr?.cr ?? record.cr;
    if (
      !Number.isInteger(ac) ||
      !Number.isInteger(hp) ||
      typeof cr !== "string" ||
      !/^\d{1,2}(?:\/[248])?$/.test(cr)
    )
      return;
    if (
      !lines[1]?.startsWith("AC " + ac + " Initiative ") ||
      !lines[2]?.startsWith("HP " + hp + " (")
    )
      return;
    const rating = lines
      .slice(3)
      .find((l) => /^(?:AC |CR |Actions$|Traits$)/.test(l));
    if (!rating?.startsWith("CR " + cr + " (XP ")) return;
    return { ac, hp, cr };
  }
  if (kind === "item") {
    const rarity = record.rarity;
    if (
      ![
        "common",
        "uncommon",
        "rare",
        "very rare",
        "legendary",
        "artifact",
      ].includes(rarity)
    )
      return;
    const line = lines[0]?.toLowerCase();
    const match = line?.match(
      /^(?:armor|potion|ring|rod|scroll|staff|wand|weapon|wondrous item)(?: \([^)]*\))?, (common|uncommon|rare|very rare|legendary|artifact)(?:$| \()/,
    );
    if (match?.[1] === rarity) return { rarity };
  }
}

export function project(entries, pages) {
  const headings = new Map();
  pages.forEach((text, i) => {
    const lines = text
      .split("\n")
      .map((line) => line.trim().replace(/\s+/g, " "));
    for (let n = 0; n < lines.length; n++) {
      const key = normalize(lines[n]);
      if (!key) continue;
      if (!headings.has(key)) headings.set(key, []);
      headings.get(key).push({ page: i + 1, lines, n });
    }
  });
  const rows = [],
    excluded = {};
  const seen = new Set();
  for (const entry of entries) {
    const { id, kind, source, path, index, record } = entry;
    if (!Object.hasOwn(ranges, kind) || record.srd52 !== true) continue;
    const [book, start, end] = ranges[kind];
    if (
      source !== book ||
      record.source !== book ||
      record._copy ||
      !/^[\p{L}\p{M}\d ',’()+.-]+$/u.test(record.name)
    ) {
      excluded.scope = (excluded.scope ?? 0) + 1;
      continue;
    }
    const matches = [];
    for (const { page, lines, n } of headings.get(normalize(record.name)) ??
      []) {
      if (page < start || page > end) continue;
      const fields = matchFields(kind, record, lines.slice(n + 1, n + 25));
      if (fields) matches.push({ page, fields });
    }
    if (matches.length !== 1) {
      excluded[kind] = (excluded[kind] ?? 0) + 1;
      continue;
    }
    const key = kind + "|" + normalize(record.name);
    if (seen.has(key)) throw Error("Candidato duplicato in " + path);
    seen.add(key);
    rows.push({
      source,
      revision,
      path,
      index,
      entry: id,
      category: kind,
      label: record.name,
      dm_only: source !== "XPHB",
      ...matches[0],
    });
  }
  return { rows, excluded };
}

export function credit(text) {
  const notice = text
    .match(/This work includes material from [\s\S]+?legalcode\./)?.[0]
    ?.replaceAll("https:/ /", "https://")
    .replace(/\/\s+legalcode/, "/legalcode")
    .replace(/\s+/g, " ");
  if (
    !notice?.includes("https://www.dndbeyond.com/srd.") ||
    !notice.endsWith("https://creativecommons.org/licenses/by/4.0/legalcode.")
  )
    throw Error("Attribuzione non verificata");
  return notice;
}
