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
/** Whether an item is of the kind that a kit names. */
export function ofKitType(name: string, row: Row) {
  return (
    Object.hasOwn(kitTypes, name) &&
    row.category !== "itemGroup" &&
    kitTypes[name].includes(String(row.itemType).split("|")[0])
  );
}
/** The tool chosen where a kit only names a kind of tool. */
export function kitItem(name: string, category: string, slots: Slots) {
  if (!Object.hasOwn(kitTypes, name)) return name;
  return (
    slots.find(
      (t) =>
        t.source.category === category &&
        t.options.some(
          (o) => o.name === t.value && kitTypes[name].includes(o.type),
        ),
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
