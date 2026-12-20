export const tidy = (text) => text.replace(/\s+/gu, " ").trim();

export function joinText(left, right) {
  return /\p{L}-$/u.test(left) && /^\p{Ll}/u.test(right)
    ? left.slice(0, -1) + right
    : tidy(left + " " + right);
}

export function cells(parts, boundaries) {
  const values = Array(boundaries.length + 1).fill("");
  for (const part of parts) {
    const index = boundaries.findIndex((value) => part.x < value);
    const column = index < 0 ? boundaries.length : index;
    values[column] = joinText(values[column], part.text);
  }
  return values;
}

const extraColumns = {
  Barbarian: ["Rages", "Rage Damage", "Weapon Mastery"],
  Bard: ["Bardic Die", "Cantrips", "Prepared Spells"],
  Cleric: ["Channel Divinity", "Cantrips", "Prepared Spells"],
  Druid: ["Wild Shape", "Cantrips", "Prepared Spells"],
  Fighter: ["Second Wind", "Weapon Mastery"],
  Monk: ["Martial Arts", "Focus Points", "Unarmored Movement"],
  Paladin: ["Channel Divinity", "Prepared Spells"],
  Ranger: ["Favored Enemy", "Prepared Spells"],
  Rogue: ["Sneak Attack"],
  Sorcerer: ["Sorcery Points", "Cantrips", "Prepared Spells"],
  Warlock: [
    "Eldritch Invocations",
    "Cantrips",
    "Prepared Spells",
    "Spell Slots",
    "Slot Level",
  ],
  Wizard: ["Cantrips", "Prepared Spells"],
};
const slotCounts = {
  Bard: 9,
  Cleric: 9,
  Druid: 9,
  Paladin: 5,
  Ranger: 5,
  Sorcerer: 9,
  Wizard: 9,
};

export function progression(label, lines) {
  const start = lines.findIndex(
    (line) => line.text === label + " Features" && line.size < 11,
  );
  if (start < 0) throw Error("Tabella di progressione assente");
  let end = start + 1;
  while (lines[end]?.size < 9.8) end++;
  const parts = lines.slice(start + 1, end).flatMap((line) => line.parts);
  const first = parts.findIndex(
    (part, i) => part.text === "1" && parts[i + 1]?.text === "+2",
  );
  if (first < 0) throw Error("Prima riga di progressione assente");
  const starts = [];
  const left = parts[first].x;
  for (let i = first; i < parts.length; i++) {
    if (
      Math.abs(parts[i].x - left) < 5 &&
      parts[i].text === String(starts.length + 1)
    )
      starts.push(i);
  }
  if (starts.length !== 20)
    throw Error("La progressione deve contenere 20 livelli");
  const [level, bonus, feature, ...extra] = parts
    .slice(first, starts[1])
    .filter((part) => Math.abs(part.y - parts[first].y) < 2);
  const headers = [
    "Level",
    "Proficiency Bonus",
    "Class Features",
    ...extraColumns[label],
    ...Array.from(
      { length: slotCounts[label] ?? 0 },
      (_, i) => "Slot " + (i + 1),
    ),
  ];
  if (extra.length + 3 !== headers.length)
    throw Error("Colonne di progressione inattese");
  const boundaries = [
    (level.x + bonus.x) / 2,
    feature.x - 8,
    ...extra.map((part, index) =>
      index ? (extra[index - 1].x + part.x) / 2 : part.x - 11,
    ),
  ];
  const rows = starts.map((i, index) =>
    cells(parts.slice(i, starts[index + 1]), boundaries),
  );
  if (
    rows.some(
      ([level, bonus, ...values], i) =>
        level !== String(i + 1) ||
        bonus !== "+" + (2 + Math.floor(i / 4)) ||
        values.some((value) => !value),
    )
  )
    throw Error("Celle di progressione incomplete");
  return { start, end, table: { heading: "Progression", headers, rows } };
}

export function prose(lines, category) {
  const sections = [];
  let previous;
  let previousHeading;
  let section;
  for (const line of lines) {
    const trait =
      category === "race" &&
      line.parts.length > 1 &&
      line.parts[0].text.match(/^([^.!?]{2,45})\.$/);
    const heading = line.size >= 11.9 ? line.text : trait?.[1];
    if (heading) {
      if (
        category === "class" &&
        section?.heading.includes(" Subclass:") &&
        !section.paragraphs.length &&
        line.size === previousHeading?.size &&
        line.font === previousHeading.font &&
        Math.abs(line.x - previousHeading.x) < 2 &&
        previousHeading.y - line.y > 0 &&
        previousHeading.y - line.y < 18
      ) {
        section.heading += " " + heading;
        previousHeading = line;
        continue;
      }
      if (
        category === "class" &&
        previous === undefined &&
        section &&
        !section.paragraphs.length &&
        line.size >= 12
      ) {
        section.group = true;
      }
      section = { heading, paragraphs: [] };
      sections.push(section);
      previousHeading = line;
      previous = undefined;
      if (!trait) continue;
    }
    const text = trait ? line.text.slice(trait[0].length).trim() : line.text;
    if (!section) {
      section = { heading: "Description", paragraphs: [] };
      sections.push(section);
    }
    const paragraphs = section.paragraphs;
    if (
      !paragraphs.length ||
      !previous ||
      line.x > previous.x + 4 ||
      text.startsWith("•")
    )
      paragraphs.push(text);
    else paragraphs[paragraphs.length - 1] = joinText(paragraphs.at(-1), text);
    previous = line;
  }
  return sections.filter(({ paragraphs, group }) => paragraphs.length || group);
}

const lineageTables = {
  "Draconic Ancestors": {
    headers: ["Dragon", "Damage Type"],
    boundaries: [100, 175, 220],
    starts: [65, 72],
    count: 5,
  },
  "Elven Lineages": {
    headers: ["Lineage", "Level 1", "Level 3", "Level 5"],
    boundaries: [110, 345, 440],
    starts: [65, 72],
    count: 3,
  },
  "Fiendish Legacies": {
    headers: ["Legacy", "Level 1", "Level 3", "Level 5"],
    boundaries: [115, 310, 420],
    starts: [65, 72],
    count: 3,
  },
};

export function speciesTraits(lines) {
  const tables = [];
  const text = [];
  for (let i = 0; i < lines.length; i++) {
    const heading = lines[i].text;
    if (!Object.hasOwn(lineageTables, heading)) {
      text.push(lines[i]);
      continue;
    }
    const {
      headers,
      boundaries,
      starts: [min, max],
      count,
    } = lineageTables[heading];
    const parts = [];
    while (lines[i + 1]?.size < 9.8) parts.push(...lines[++i].parts);
    const starts = parts.flatMap((part, index) =>
      part.size >= 9.4 && part.x >= min && part.x <= max ? [index] : [],
    );
    if (starts.length !== count)
      throw Error("Tabella di specie incompleta: " + heading);
    const rows = starts.flatMap((start, index) => {
      const row = cells(parts.slice(start, starts[index + 1]), boundaries);
      return row.length === 4 && headers.length === 2
        ? [row.slice(0, 2), row.slice(2)]
        : [row];
    });
    if (rows.some((row) => row.some((value) => !value)))
      throw Error("Celle mancanti: " + heading);
    tables.push({ heading, headers, rows });
  }
  return { tables, sections: prose(text, "race") };
}
