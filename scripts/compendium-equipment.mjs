import { cells, prose } from "./compendium-tables.mjs";

function entry(category, label, page, fields, sections = []) {
  const slug = label
    .toLowerCase()
    .replaceAll(/[’']/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
  return {
    category,
    label,
    entry: "srd-equipment-" + category + "-" + slug,
    data: { page, fields, abilities: [], sections },
  };
}

function tableParts(lines, title) {
  const start = lines.findIndex(
    (line) => line.text === title && line.size > 10.4 && line.size < 10.6,
  );
  if (start < 0) throw Error("Tabella assente: " + title);
  return lines.slice(start + 1).flatMap((line) => line.parts);
}

function listTable(parts, startsRow, boundaries, expected) {
  const starts = parts.flatMap((part, i) => (startsRow(part) ? [i] : []));
  if (starts.length !== expected)
    throw Error(
      "Righe di equipaggiamento: " + starts.length + " invece di " + expected,
    );
  return starts.map((i, index) =>
    cells(parts.slice(i, starts[index + 1]), boundaries),
  );
}

function categorized(lines, title, page, category, labels, boundaries, nameX) {
  const parts = tableParts(lines, title);
  const records = [];
  let subtype;
  let row = [];
  function save() {
    if (!row.length) return;
    const [label, ...values] = cells(row, boundaries);
    if (!label || values.some((value) => !value))
      throw Error("Dati incompleti: " + label);
    records.push(
      entry(category, label, page, [
        ["Type", subtype],
        ...labels.map((key, index) => [key, values[index]]),
      ]),
    );
    row = [];
  }
  for (const part of parts) {
    if (part.size > 9.7) break;
    if (part.x < nameX && /(?:Weapons$|Armor \(|Shield \()/.test(part.text)) {
      save();
      subtype = part.text;
    } else if (subtype && part.x < boundaries[0]) {
      save();
      row = [part];
    } else if (row.length) row.push(part);
  }
  save();
  return records;
}

function headingEntries(lines, startTitle, endTitle, category) {
  const start = lines.findIndex(
    (line) => line.text === startTitle && line.size >= 18,
  );
  const stop = lines.findIndex(
    (line, i) => i > start && line.text === endTitle && line.size >= 18,
  );
  if (start < 0 || stop < 0)
    throw Error("Capitolo non delimitato: " + startTitle);
  const rows = [];
  let current;
  for (let i = start + 1; i < stop; i++) {
    const line = lines[i];
    if (line.page === 95) continue;
    if (Math.abs(line.size - 12) < 0.1) {
      let title = line.text;
      if (
        title.includes("(") &&
        !title.endsWith(")") &&
        lines[i + 1]?.size === line.size
      )
        title += " " + lines[++i].text;
      const match = title.match(/^(.+?) \(([^()]+(?: GP| SP| CP)|Varies)\)$/);
      if (match) {
        current = {
          label: match[1],
          cost: match[2],
          page: line.page,
          body: [],
        };
        rows.push(current);
        continue;
      }
    }
    if (line.size >= 13) current = undefined;
    else if (current) current.body.push(line);
  }
  return rows.map(({ label, cost, page, body }) => {
    const info = variants(body);
    const row = entry(
      category,
      label,
      page,
      [["Cost", cost]],
      prose(info.text, category),
    );
    if (info.table) row.data.tables = [info.table];
    return row;
  });
}

const gearTables = {
  Ammunition: {
    headers: ["Type", "Amount", "Storage", "Weight", "Cost"],
    columns: [135, 174, 218, 257],
    left: 67,
    count: 5,
  },
  "Arcane Focuses": {
    headers: ["Focus", "Weight", "Cost"],
    columns: [205, 255],
    left: 67,
    count: 5,
  },
  "Druidic Focuses": {
    headers: ["Focus", "Weight", "Cost"],
    columns: [214, 257],
    left: 67,
    count: 3,
  },
  "Holy Symbols": {
    headers: ["Symbol", "Weight", "Cost"],
    columns: [460, 507],
    left: 317,
    count: 3,
  },
};

function variants(lines) {
  const index = lines.findIndex(
    ({ text, size }) =>
      size < 11 && size > 10.4 && Object.hasOwn(gearTables, text),
  );
  if (index < 0) return { text: lines };
  const heading = lines[index].text;
  const { headers, columns, left, count } = gearTables[heading];
  let end = index + 1;
  while (lines[end]?.size < 9.8) end++;
  const parts = lines.slice(index + 1, end).flatMap(({ parts }) => parts);
  const rows = listTable(
    parts.slice(headers.length),
    ({ x }) => Math.abs(x - left) < 2,
    columns,
    count,
  );
  return {
    text: [...lines.slice(0, index), ...lines.slice(end)],
    table: { heading, headers, rows },
  };
}

function adventuringGear(pages, lines) {
  const [left, right] = [[], []];
  for (const part of tableParts(pages[4], "Adventuring Gear")) {
    if (part.size > 9.7) break;
    (part.x < 310 ? left : right).push(part);
  }
  const weights = new Map(
    [
      ...listTable(
        left.slice(3),
        (part) => part.x >= 65 && part.x <= 70,
        [196, 252],
        41,
      ),
      ...listTable(
        right.slice(3),
        (part) => part.x >= 317 && part.x <= 322,
        [446, 503],
        41,
      ),
    ].map(([label, weight, cost]) => [label, [weight, cost]]),
  );
  const result = headingEntries(
    lines,
    "Adventuring Gear",
    "Mounts and Vehicles",
    "baseitem",
  );
  const byName = new Map(result.map((row) => [row.label, row]));
  for (const [label, [weight, cost]] of weights) {
    const scroll =
      label.startsWith("Spell Scroll (") && byName.get("Spell Scroll");
    const row = byName.get(label);
    if (row) row.data.fields.push(["Weight", weight]);
    else
      result.push(
        entry(
          "baseitem",
          label,
          scroll?.data.page ?? 95,
          [
            ["Cost", cost],
            ["Weight", weight],
          ],
          scroll?.data.sections,
        ),
      );
  }
  return result.filter(({ label }) => label !== "Spell Scroll");
}

function mountsAndVehicles(pages) {
  const mountsTitle = "Mounts and Other Animals";
  const tackTitle = "Tack, Harness, and Drawn Vehicles";
  const shipTitle = "Airborne and Waterborne Vehicles";
  const mounts = tableParts(pages[9], mountsTitle);
  const tack = tableParts(pages[9], tackTitle);
  const ships = tableParts(pages[10], shipTitle);
  const shipEnd = ships.findIndex(({ size }) => size >= 10);
  const mountRows = listTable(
    mounts.slice(
      3,
      mounts.findIndex(({ text }) => text === tackTitle),
    ),
    ({ x }) => x >= 315 && x <= 319,
    [398, 490],
    8,
  );
  const tackRows = listTable(
    tack
      .slice(
        3,
        tack.findIndex(({ text }) => text === "Large Vehicles"),
      )
      .filter(({ text }) => text !== "Saddle"),
    ({ x }) => x >= 315 && x <= 329,
    [440, 498],
    10,
  );
  const shipRows = listTable(
    ships.slice(9, shipEnd < 0 ? undefined : shipEnd),
    ({ x }) => x >= 65 && x <= 69,
    [125, 172, 210, 265, 325, 360, 396, 484],
    7,
  );
  const entries = (rows, type, page, labels) =>
    rows.map(([label, ...values]) => {
      if (!label || values.some((value) => !value))
        throw Error(
          "Veicolo o cavalcatura incompleti: " +
            JSON.stringify([label, ...values]),
        );
      return entry("baseitem", label, page, [
        ["Type", type],
        ...labels.map((key, index) => [key, values[index]]),
      ]);
    });
  return [
    ...entries(mountRows, mountsTitle, 100, ["Carrying Capacity", "Cost"]),
    ...entries(
      tackRows.map(([name, ...values]) => [
        /^(Exotic|Military|Riding)$/.test(name) ? "Saddle, " + name : name,
        ...values,
      ]),
      tackTitle,
      100,
      ["Weight", "Cost"],
    ),
    ...entries(shipRows, shipTitle, 101, [
      "Speed",
      "Crew",
      "Passengers",
      "Cargo (Tons)",
      "AC",
      "HP",
      "Damage Threshold",
      "Cost",
    ]),
  ];
}

export async function gearRows(getLines) {
  const pages = await Promise.all(
    Array.from({ length: 11 }, (_, i) => getLines(91 + i)),
  );
  const lines = pages.flatMap((page, i) =>
    page.map((line) => ({ ...line, page: i + 91 })),
  );
  const weapons = categorized(
    pages[0],
    "Weapons",
    91,
    "weapon",
    ["Damage", "Properties", "Mastery", "Weight", "Cost"],
    [127, 200, 417, 468, 514],
    58,
  );
  const armor = categorized(
    pages[1],
    "Armor",
    92,
    "armor",
    ["AC", "Strength", "Stealth", "Weight", "Cost"],
    [177, 307, 373, 451, 499],
    72,
  );
  if (weapons.length !== 38 || armor.length !== 13)
    throw Error(
      "Conteggio armi o armature inatteso: " +
        weapons.length +
        "/" +
        armor.length,
    );
  const rules = prose(
    [...(await getLines(89)), ...(await getLines(90))],
    "weapon",
  );
  for (const weapon of weapons) {
    const properties = weapon.data.fields.find(
      ([key]) => key === "Properties",
    )[1];
    const mastery = weapon.data.fields.find(([key]) => key === "Mastery")[1];
    weapon.data.sections = rules.filter(
      ({ heading }) =>
        /^[a-z-]+$/i.test(heading) &&
        (heading === mastery ||
          new RegExp("\\b" + heading + "\\b").test(properties)),
    );
  }
  const rows = [
    ...weapons,
    ...armor,
    ...adventuringGear(pages, lines),
    ...headingEntries(lines, "Tools", "Adventuring Gear", "tool"),
    ...mountsAndVehicles(pages),
  ];
  if (new Set(rows.map((row) => row.entry)).size !== rows.length)
    throw Error("Identificativo equipaggiamento duplicato");
  return rows;
}
