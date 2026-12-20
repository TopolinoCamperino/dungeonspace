import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { digest } from "./srd-projection.mjs";
import { verifyPackage } from "./stage-beta.mjs";
import {
  joinText,
  progression,
  prose,
  speciesTraits,
} from "./compendium-tables.mjs";
import { gearRows } from "./compendium-equipment.mjs";

const clean = (text) => text.replace(/\s+/gu, " ").trim();
const name = (text) => clean(text).replaceAll("’", "'").toLowerCase();

// Keep the PDF reading order, including continuations in the next column or page.
function linesOf(items) {
  const lines = [];
  for (const item of items) {
    if (!item.str?.trim() || item.transform[5] < 40) continue;
    const [size, , , , x, y] = item.transform;
    const last = lines.at(-1);
    const part = {
      text: clean(item.str),
      size,
      font: item.fontName,
      x,
      y,
      end: x + item.width,
    };
    if (last && Math.abs(last.y - y) < 2 && x >= last.parts.at(-1).x) {
      last.parts.push(part);
    } else {
      lines.push({ y, x, parts: [part] });
    }
  }
  return lines.map((line) => ({
    ...line,
    size: Math.max(...line.parts.map((part) => part.size)),
    font: line.parts[0].font,
    text: line.parts.reduce((text, part, index) => {
      const gap = index ? part.x - line.parts[index - 1].end : 0;
      return text + (gap > 1 ? " " : "") + part.text;
    }, ""),
  }));
}

const fieldsByKind = {
  spell: /^(Casting Time|Range|Components?|Duration):\s*(.*)$/,
  background:
    /^(Ability Scores|Feat|Skill Proficiencies|Tool Proficiency|Equipment):\s*(.*)$/,
  race: /^(Creature Type|Size|Speed):\s*(.*)$/,
  monster:
    /^(AC|HP|Speed|Skills|Senses|Languages|CR|Resistances|Immunities|Vulnerabilities|Gear)\s+(.*)$/,
};
const monsterSection =
  /^(Traits|Actions|Bonus Actions|Reactions|Legendary Actions|Lair Actions)$/;
const abilityPattern =
  /^(Str|Dex|Con|Int|Wis|Cha)\s*(-?\d+)\s*([+−-]\d+)\s*([+−-]\d+)/i;

function card(row, lines) {
  const details = { page: row.page, fields: [], abilities: [], sections: [] };
  const { fields, abilities, sections } = details;
  if (row.category === "class") {
    const labels =
      /^(Primary Ability|Hit Point Die|Saving Throw|Skill Proficiencies|Weapon Proficiencies|Tool Proficiencies|Armor Training|Starting Equipment)\b(.*)/;
    const bodyStart = lines.findIndex((line) => line.size >= 12);
    for (const line of lines.slice(1, bodyStart)) {
      if (line.size >= 12) break;
      const match = line.text.match(labels);
      if (match) fields.push([match[1], match[2].trim()]);
      else if (fields.length && line.text !== "Proficiencies") {
        const field = fields.at(-1);
        field[1] = joinText(field[1], line.text);
      }
    }
    details.fields = fields.filter(([, value]) => value);
    const { start, end, table } = progression(row.label, lines);
    details.tables = [table];
    details.sections = prose(
      [...lines.slice(bodyStart, start), ...lines.slice(end)],
      "class",
    );
    return details;
  }

  let pendingField;
  let section;
  let previous;
  let paragraph;
  function addParagraph(line) {
    section ??= { heading: "Description", paragraphs: [] };
    if (!sections.includes(section)) sections.push(section);
    const starts =
      !paragraph ||
      (previous && line.x - previous.x > 4) ||
      (row.category !== "monster" &&
        (line.size < 9.8 || (previous && previous.size < 9.8))) ||
      (previous && line.font !== previous.font && line.parts.length > 1);
    if (starts) section.paragraphs.push(line.text);
    else
      section.paragraphs[section.paragraphs.length - 1] = joinText(
        paragraph,
        line.text,
      );
    paragraph = section.paragraphs.at(-1);
    previous = line;
  }
  const matcher = fieldsByKind[row.category];
  const first = lines[0];
  const hasSubtitle = ["spell", "monster", "feat", "item"].includes(
    row.category,
  );
  let body = lines;
  if (hasSubtitle) {
    const end = lines.findIndex((line) => line.font !== first.font);
    if (end < 1) throw Error("Sottotitolo non delimitato");
    details.subtitle = lines
      .slice(0, end)
      .map((line) => line.text)
      .reduce(joinText);
    body = lines.slice(end);
  }
  for (const line of body) {
    const { text } = line;
    if (row.category === "monster") {
      if (line.size >= 11.8 && monsterSection.test(text)) {
        section = { heading: text, paragraphs: [] };
        paragraph = undefined;
        pendingField = undefined;
        continue;
      }
      if (/^(?:MOD\s*SAVE\s*)+$/u.test(text)) continue;
      let rest = text;
      let match;
      while ((match = rest.match(abilityPattern))) {
        abilities.push(match.slice(1));
        rest = rest.slice(match[0].length).trimStart();
      }
      if (rest !== text) {
        if (rest) throw Error("Caratteristiche non delimitate: " + text);
        continue;
      }
    }
    const field = !section && matcher && text.match(matcher);
    if (field) {
      const [value, initiative] = field[2].split(/\s+Initiative\s+/);
      pendingField = [
        field[1] === "Component" ? "Components" : field[1],
        value,
      ];
      fields.push(pendingField);
      if (initiative) fields.push(["Initiative", initiative]);
    } else if (
      pendingField &&
      (row.category === "background" ||
        (row.category === "race" && pendingField[0] === "Size") ||
        (row.category === "monster" && line.size < 9.3) ||
        (row.category === "spell" && line.size < 9.8))
    ) {
      pendingField[1] = joinText(pendingField[1], text);
    } else {
      pendingField = undefined;
      addParagraph(line);
    }
  }
  if (row.category === "race") {
    const speed = lines.findIndex(({ text }) => text.startsWith("Speed:"));
    Object.assign(details, speciesTraits(lines.slice(speed + 1)));
  }
  return details;
}

const titleSize = { monster: 14.6, class: 18 };
function isTitle(line, category) {
  const size = titleSize[category] ?? 12;
  if (category === "monster" && line.size < 14) return false;
  return line.size >= size - 0.1;
}

export async function buildDetails(document, rows) {
  const pages = new Map();
  async function getLines(page) {
    if (page > document.numPages) return [];
    if (!pages.has(page)) {
      const { items } = await (await document.getPage(page)).getTextContent();
      pages.set(page, linesOf(items));
    }
    return pages.get(page);
  }

  const result = [];
  const errors = [];
  for (const row of rows) {
    try {
      const lines = await getLines(row.page);
      const matches = [];
      for (let i = 0; i < lines.length; i++) {
        const start = lines[i];
        if (Math.abs(start.size - (titleSize[row.category] ?? 12)) > 0.1)
          continue;
        let heading = start.text;
        if (name(heading) === name(row.label)) matches.push(i + 1);
        else if (
          lines[i + 1]?.font === start.font &&
          lines[i + 1].size === start.size
        ) {
          heading += " " + lines[i + 1].text;
          if (name(heading) === name(row.label)) matches.push(i + 2);
        }
      }
      if (matches.length !== 1) throw Error("Intestazione assente o ambigua");
      const content = [
        ...lines.slice(matches[0]),
        ...(await getLines(row.page + 1)),
      ];
      if (row.category === "class") {
        for (
          let page = row.page + 2;
          page <= 83 && !content.some((line) => isTitle(line, "class"));
          page++
        ) {
          content.push(...(await getLines(page)));
        }
      }
      const end = content.findIndex((line) => isTitle(line, row.category));
      const data = card(row, end < 0 ? content : content.slice(0, end));
      if (
        (row.category === "monster" &&
          (data.abilities.length !== 6 ||
            !data.fields.some(([key]) => key === "CR"))) ||
        (row.category === "spell" &&
          !["Casting Time", "Range", "Components", "Duration"].every((key) =>
            data.fields.some(([label]) => label === key),
          )) ||
        (row.category === "race" &&
          !data.fields.some(([key]) => key === "Speed")) ||
        (["class", "background"].includes(row.category) &&
          !data.fields.length) ||
        (["spell", "feat", "item", "race", "monster"].includes(row.category) &&
          !data.sections.length)
      )
        throw Error("Scheda incompleta");
      result.push({ source: row.source, entry: row.entry, data });
    } catch (error) {
      errors.push(
        row.category +
          " " +
          row.label +
          " (p. " +
          row.page +
          "): " +
          error.message,
      );
    }
  }
  if (errors.length) throw Error(errors.join("\n"));
  // The Elf table is typeset below the beginning of Goliath on the next page.
  const species = (label) =>
    result[
      rows.findIndex((row) => row.category === "race" && row.label === label)
    ]?.data;
  const elf = species("Elf");
  const goliath = species("Goliath");
  if (elf && goliath) {
    const table = goliath.tables.find(
      ({ heading }) => heading === "Elven Lineages",
    );
    if (!table) throw Error("Tabella delle stirpi elfiche assente");
    goliath.tables = goliath.tables.filter((candidate) => candidate !== table);
    elf.tables.push(table);
  }
  return { cards: result, equipment: await gearRows(getLines) };
}

async function main() {
  const [dir, pdf, pdfjs] = process.argv.slice(2);
  if (!dir || !pdf || !pdfjs)
    throw Error("Indicare cartella staging, PDF e percorso del modulo pdf.mjs");
  verifyPackage(dir);
  const { rows, lock, version, notice } = JSON.parse(
    readFileSync(join(dir, "manifest.json"), "utf8"),
  );
  const bytes = new Uint8Array(readFileSync(pdf));
  if (digest(bytes) !== lock.sha256) throw Error("Impronta del PDF inattesa");
  const { getDocument } = await import(pathToFileURL(pdfjs).href);
  const document = await getDocument({ data: bytes }).promise;
  try {
    const { cards, equipment: additions } = await buildDetails(document, rows);
    const packed = Buffer.from(JSON.stringify(cards)).toString("base64");
    const equipment = Buffer.from(
      JSON.stringify(
        additions.map((row) => ({
          ...row,
          description:
            row.data.fields.find(([key]) => key === "Cost")?.[1] +
            "\nSRD 5.2.1 · p. " +
            row.data.page +
            "\n" +
            notice +
            "\n" +
            lock.changes,
        })),
      ),
    ).toString("base64");
    process.stdout
      .write(`-- SRD 5.2.1, CC BY 4.0. Schede estratte e formattate per DungeonSpace.
begin;
insert into ds_private.compendium_details(source,version,edition,entry,data)
select source,'${version}',2024,entry,data
from jsonb_to_recordset(convert_from(decode('${packed}','base64'),'UTF8')::jsonb)
as r(source text,entry text,data jsonb)
on conflict (source,version,edition,entry) do update set data=excluded.data;
insert into ds_private.compendium_equipment(source,version,edition,entry,category,label,description,data)
select 'XPHB','${version}',2024,entry,category,label,description,data
from jsonb_to_recordset(convert_from(decode('${equipment}','base64'),'UTF8')::jsonb)
as r(entry text,category text,label text,description text,data jsonb)
on conflict (source,version,edition,entry) do update
set category=excluded.category,label=excluded.label,description=excluded.description,data=excluded.data;
commit;
`);
  } finally {
    await document.destroy();
  }
}

if (import.meta.main) await main();
