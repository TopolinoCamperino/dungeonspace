import { modifier, type Fields } from "./creation";
import {
  importChoice,
  wearArmor,
  type BookChoice,
  type BookRef,
} from "./sheet-library";

export const ancestry: Record<string, Record<string, string>> = {
  Dragonide: {
    Nero: "Acido",
    Blu: "Fulmine",
    Ottone: "Fuoco",
    Bronzo: "Fulmine",
    Rame: "Acido",
    Oro: "Fuoco",
    Verde: "Veleno",
    Rosso: "Fuoco",
    Argento: "Freddo",
    Bianco: "Freddo",
  },
  Goliath: {
    Nube: "",
    Fuoco: "",
    Gelo: "",
    Collina: "",
    Pietra: "",
    Tempesta: "",
  },
};

export function traits(species: string, fields: Fields) {
  const resistance: Record<string, string> = {
    Aasimar: "Necrotico, radiante",
    Nano: "Veleno",
    Tiefling: (
      { Abyssal: "Veleno", Chthonic: "Necrotico", Infernal: "Fuoco" } as Record<
        string,
        string
      >
    )[fields["Opzione · Tiefling"]?.split(" ")[0]],
    Dragonide: ancestry.Dragonide[fields["Opzione · Ascendenza"]],
  };
  const dark =
    ["Orco", "Nano"].includes(species) || fields["Opzione · Elf"] === "Drow"
      ? 120
      : ["Aasimar", "Dragonide", "Elfo", "Gnomo", "Tiefling"].includes(species)
        ? 60
        : 0;
  return {
    Sensi: dark ? "Scurovisione " + dark + " ft" : "",
    Resistenze: resistance[species] || "",
    Immunità: species === "Elfo" ? "Sonno magico" : "",
    "Capacità di trasporto (lb)": String(
      Number(fields.Forza) * (species === "Goliath" ? 30 : 15),
    ),
  };
}

export type Item = {
  choice: BookChoice;
  quantity?: number;

  weight?: number;
  ac?: number;
  /** Strength an armor needs. */
  strength?: number;
  martial: boolean;
  properties: string[];
  dice?: string;
  damage?: string;
};

export function itemFacts(
  choice: BookChoice,
  record: Record<string, unknown>,
): Item {
  return {
    choice,

    weight: typeof record.weight === "number" ? record.weight : undefined,
    ac: typeof record.ac === "number" ? record.ac : undefined,
    strength: Number(record.strength) || undefined,
    martial: record.weaponCategory === "martial",
    properties: Array.isArray(record.property)
      ? record.property.map((p) => String(p).split("|")[0])
      : [],
    dice: typeof record.dmg1 === "string" ? record.dmg1 : undefined,
    damage: typeof record.dmgType === "string" ? record.dmgType : undefined,
  };
}

export function equipment(
  fields: Fields,
  items: Iterable<Item>,
  trained: (item: Item) => boolean,
) {
  let next = { ...fields };
  let weight = 0;
  const inventory = new Set(
    fields.Equipaggiamento?.split("\n").map((line) =>
      line.replace(/ × \d+$/, ""),
    ),
  );
  for (const item of items) {
    const { choice, properties, dice, damage } = item;
    if (!inventory.has(choice.label)) continue;
    weight += (item.weight ?? 0) * (item.quantity ?? 1);
    if (fields["Armatura indossata"] === choice.label)
      next = wearArmor(next, choice, item.ac);
    if (!dice) continue;
    const str = modifier(fields, "Forza"),
      dex = modifier(fields, "Destrezza");
    const mod = properties.includes("F")
      ? Math.max(str, dex)
      : choice.itemType?.split("|")[0] === "R"
        ? dex
        : str;
    const archery =
      choice.itemType?.split("|")[0] === "R" &&
      [
        fields["Stile di combattimento"],
        ...(fields["Talenti aggiuntivi"] || "").split("\n"),
      ].some((name) => name === "Archery" || name === "Tiro");
    const bonus = mod + (trained(item) ? 2 : 0) + (archery ? 2 : 0);
    const kind =
      (
        { P: "perforanti", S: "taglienti", B: "contundenti" } as Record<
          string,
          string
        >
      )[damage || ""] ||
      damage ||
      "";
    for (let i = 1; i <= Number(fields["Arma o trucchetto · righe"]); i++) {
      const prefix = "Arma o trucchetto " + i + " · ";
      if (fields[prefix + "Nome"] !== choice.label) continue;
      next[prefix + "Bonus o CD"] = (bonus >= 0 ? "+" : "") + bonus;
      next[prefix + "Danno e tipo"] = (
        dice +
        (mod > 0 ? "+" + mod : mod || "") +
        " " +
        kind
      ).trim();
      next[prefix + "Note"] = properties.join(", ");
    }
  }
  next["Peso trasportato (lb)"] = String(Math.round(weight * 100) / 100);
  return next;
}

type Grant =
  | string
  | {
      item?: string;
      quantity?: number;
      value?: number;
      equipmentType?: string;
      equipmentTypes?: string[];
      special?: string;
    };
export type Kit = Record<string, Grant[]>;
export function kits(data?: Kit[] | { defaultData?: Kit[] }) {
  const groups = Array.isArray(data) ? data : data?.defaultData;
  return Object.entries(groups?.[0] ?? {}).map(([id, entries]) => {
    const items: { name: string; quantity: number }[] = [];
    let copper = 0;
    for (const entry of entries) {
      const grant = typeof entry === "string" ? { item: entry } : entry;
      copper += grant.value ?? 0;
      const name =
        grant.item?.split("|")[0] ||
        grant.special ||
        grant.equipmentType ||
        grant.equipmentTypes?.join("_");
      if (name) items.push({ name, quantity: grant.quantity ?? 1 });
    }
    const label = [
      ...items.map((i) => (i.quantity > 1 ? i.quantity + " × " : "") + i.name),
      ...(copper ? [copper / 100 + " mo"] : []),
    ].join(", ");
    return { id, items, copper, label };
  });
}

export function coins(copper: number) {
  return {
    Oro: String(Math.floor(copper / 100)),
    Argento: String(Math.floor((copper % 100) / 10)),
    Rame: String(copper % 10),
  };
}

type Load = { name: string; quantity: number };
export type ReadRecord = (entry: string) => Promise<Record<string, unknown>>;
export function kitEntry<T extends BookChoice>(index: T[], name: string) {
  return index.find(
    (r) =>
      ["baseitem", "item", "tool", "weapon", "armor"].includes(r.category) &&
      r.label.toLowerCase() === name.toLowerCase(),
  );
}
/** Replaces inventory, weapons and coins with those of the chosen kits. */
export async function outfit(
  fields: Fields,
  library: BookRef[],
  kit: { items: Load[]; copper: number },
  index: BookChoice[],
  read: ReadRecord,
) {
  const quantities = new Map<string, Load>();
  for (const item of kit.items) {
    const key = item.name.toLowerCase();
    const previous = quantities.get(key);
    quantities.set(key, {
      name: item.name,
      quantity: item.quantity + (previous?.quantity ?? 0),
    });
  }
  const resolved = await Promise.all(
    Array.from(quantities.values()).map(async ({ name, quantity }) => {
      const choice = kitEntry(index, name);
      return {
        name,
        quantity,
        choice,
        record: choice ? await read(choice.entry) : undefined,
      };
    }),
  );
  let next: Fields = {
    ...fields,
    ...coins(kit.copper),
    Equipaggiamento: "",
    "Armatura indossata": "",
    Scudo: "",
  };
  for (const key of Object.keys(next))
    if (key.startsWith("Arma o trucchetto ")) delete next[key];
  const items = new Map<string, Item>();
  for (const { name, quantity, choice, record } of resolved) {
    if (choice && record) {
      items.set(choice.label, { ...itemFacts(choice, record), quantity });
      const imported = importChoice(next, library, choice, record);
      next = imported.fields;
      library = imported.library;
    } else
      next.Equipaggiamento = [next.Equipaggiamento, name]
        .filter(Boolean)
        .join("\n");
    if (quantity > 1) next.Equipaggiamento += " × " + quantity;
  }
  return { fields: next, library, items };
}
