import type { Fields } from "./creation";
import type { Source } from "./guidance";

export type ToolGrant = Record<
  string,
  boolean | number | { from: string[]; count?: number }
>;
type Row = { category: string; label: string; itemType?: string };
const kinds: Record<string, string> = {
  anyArtisansTool: "AT",
  anyGamingSet: "GS",
  anyMusicalInstrument: "INS",
  any: "*",
};
const labels: Record<string, string> = {
  AT: "Strumento da artigiano",
  GS: "Set da gioco",
  INS: "Strumento musicale",
  T: "Altro strumento",
};
export const toolKey = (source: Source, index: number) =>
  "Strumento · " + source.label + " · " + index;

export function toolChoices(rows: Row[], sources: Source[], fields: Fields) {
  const catalog = rows.flatMap((row) => {
    const type = String(row.itemType).split("|")[0];
    if (
      !Object.hasOwn(labels, type) ||
      row.category === "itemGroup" ||
      (type === "INS" && row.category !== "baseitem")
    )
      return [];
    return [{ name: row.label, type, group: labels[type] }];
  });
  const fixed = new Set<string>();
  const choices: {
    key: string;
    source: Source;
    options: typeof catalog;
    shared: boolean;
  }[] = [];
  for (const source of sources) {
    const grants =
      source.startingProficiencies?.toolProficiencies ??
      source.toolProficiencies ??
      [];
    let index = 0;
    const add = (count: number, options: typeof catalog, shared = false) => {
      for (let i = 0; i < count; i++)
        choices.push({
          source,
          key: toolKey(source, index++),
          options,
          shared,
        });
    };
    // Alternative groups (Monk) grant a single choice across their lists.
    if (grants.length > 1) {
      const types = grants.flatMap((g) => Object.keys(g).map((k) => kinds[k]));
      add(
        1,
        catalog.filter((t) => types.includes(t.type)),
      );
    } else
      for (const [key, value] of Object.entries(grants[0] ?? {})) {
        if (value === true)
          fixed.add(
            catalog.find((t) => t.name.toLowerCase() === key)?.name ?? key,
          );
        else if (typeof value === "number")
          add(
            value,
            catalog.filter((t) => kinds[key] === "*" || t.type === kinds[key]),
          );
        else if (typeof value === "object")
          add(
            value.count ?? 1,
            catalog.filter((t) => value.from.includes(t.name.toLowerCase())),
          );
      }
    if (source.category === "feat" && source.label === "Skilled")
      add(3, catalog, true);
  }
  const selected = new Set(fixed);
  const slots = choices.map((slot) => {
    const value = fields[slot.key];
    const valid =
      slot.options.some((t) => t.name === value) && !selected.has(value);
    if (valid) selected.add(value);
    return {
      ...slot,
      value: valid ? value : "",
      missing: !valid && (!slot.shared || !!value),
    };
  });
  return {
    fixed: [...fixed],
    slots,
    selected,
    summary: [...selected].join(", "),
    shared: slots.filter((s) => s.shared && s.value).length,
  };
}

type Slots = ReturnType<typeof toolChoices>["slots"];
const kitTypes: Record<string, string[]> = {
  toolArtisan: ["AT"],
  instrumentMusical: ["INS"],
  setGaming: ["GS"],
  instrumentMusical_toolArtisan: ["INS", "AT"],
};
const isKind = (name: string, type: unknown) =>
  Object.hasOwn(kitTypes, name) &&
  kitTypes[name].includes(String(type).split("|")[0]);
/** The item picked for a kit that gives one without training in it. */
export const kitPick = (category: string) => "Oggetto dotazione · " + category;
/**
 * What a kit can give where it only names a kind of tool and the source does
 * not train in it, as the gaming set of the Wayfarer. Otherwise it is empty,
 * and the kit follows the tool chosen among the proficiencies.
 */
export function looseItems<T extends Row>(
  name: string,
  category: string,
  slots: Slots,
  rows: T[],
) {
  const trained = slots.some(
    (t) =>
      t.source.category === category &&
      t.options.some((o) => isKind(name, o.type)),
  );
  if (trained) return [];
  // Among the instruments, only the common ones and not the magic items.
  return rows.filter(
    (r) =>
      isKind(name, r.itemType) &&
      r.category !== "itemGroup" &&
      (r.category === "baseitem" || !String(r.itemType).startsWith("INS")),
  );
}
/** The item meant by a kit, or nothing while its tool is to be chosen. */
export function kitItem(
  name: string,
  category: string,
  slots: Slots,
  rows: Row[],
  fields: Fields,
) {
  if (!Object.hasOwn(kitTypes, name)) return name;
  const loose = looseItems(name, category, slots, rows);
  if (loose.length)
    return (
      loose.find((r) => r.label === fields[kitPick(category)]) ?? loose[0]
    ).label;
  return (
    slots.find(
      (t) =>
        t.source.category === category &&
        t.options.some((o) => o.name === t.value && isKind(name, o.type)),
    )?.value || ""
  );
}
/** The choices a kit depends on. When they change it has to be taken again. */
export function kitKey(fields: Fields, slots: Slots) {
  return [
    fields.Classe,
    fields.Background,
    ...slots
      .filter((t) => ["class", "background"].includes(t.source.category))
      .map((t) => t.value),
  ].join(" · ");
}
