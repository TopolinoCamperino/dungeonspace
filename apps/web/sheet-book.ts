import { useEffect, useState } from "react";
import { lookup, classes, type Fields } from "../../packages/domain/creation";
import { spellKey } from "../../packages/domain/magic";
import { sameEntry, type BookRef } from "../../packages/domain/sheet-library";
import { characterRules, hasLibrary, sheetIndex } from "./static-catalog";

/** An entry of the manuals, with the facts the sheet reads from it. */
export type Voice = {
  entry: string;
  label: string;
  category: string;
  source: string;
  level?: number;
  subclass?: string;
  facts: Record<string, unknown>;
};
type Row = Awaited<ReturnType<typeof sheetIndex>>[number];
export type Book = {
  failed: boolean;
  retry: () => void;
  voices: Voice[];
  find: (label: string, kinds: readonly string[]) => Voice | undefined;
};

export const itemKinds = ["baseitem", "item", "magicvariant", "itemGroup"];
export const spellKinds = ["spell"];

/** The sheet keeps names. Everything else about them is read from the manuals. */
function related(
  index: Row[],
  links: BookRef[],
  fields: Fields,
  spells: string[],
  items: string[],
) {
  const chosen = new Map<string, Row>();
  const add = (row?: Row) => row && chosen.set(row.entry, row);
  const linked = (category: string) =>
    index.find((row) =>
      links.some((link) => link.category === category && sameEntry(link, row)),
    );
  for (const row of index)
    if (links.some((link) => sameEntry(link, row))) add(row);
  const named = (label: string, kinds: readonly string[]) => {
    const key = spellKey(label);
    const same = index.filter(
      (row) => kinds.includes(row.category) && spellKey(row.label) === key,
    );
    if (same.some((row) => chosen.has(row.entry))) return;
    add(same.find((row) => row.source.startsWith("X")) ?? same[0]);
  };
  for (const label of spells) named(label, spellKinds);
  for (const label of items) named(label, itemKinds);
  const names = lookup(classes, fields.Classe)?.names ?? [fields.Classe];
  const cls =
    linked("class") ??
    index.find((row) => row.category === "class" && names.includes(row.label));
  const subclass =
    linked("subclass") ??
    index.find(
      (row) =>
        row.category === "subclass" &&
        row.className === cls?.label &&
        row.label === fields.Sottoclasse,
    );
  add(cls);
  add(subclass);
  const level = Number(fields.Livello) || 1;
  if (cls)
    for (const row of index)
      if (
        row.featureClass === cls.label &&
        (row.level ?? 1) <= level &&
        // Placeholders that only point to the subclass.
        !/ Subclass$|^Subclass Feature$/.test(row.label) &&
        (row.category === "classFeature"
          ? row.source === cls.source
          : row.category === "subclassFeature" &&
            row.source === subclass?.source)
      )
        add(row);
  return [...chosen.values()];
}

export function useBook(
  fields: Fields,
  links: BookRef[],
  spells: string[],
  items: string[],
): Book {
  const key = JSON.stringify([
    links,
    fields.Classe,
    fields.Sottoclasse,
    fields.Livello,
    spells,
    items,
  ]);
  const [attempt, again] = useState(0);
  const [failed, fail] = useState(false);
  const [voices, set] = useState<Voice[]>([]);
  useEffect(() => {
    if (!hasLibrary) return;
    let active = true;
    const [links, Classe, Sottoclasse, Livello, spells, items] =
      JSON.parse(key);
    sheetIndex()
      .then(async (index) => {
        const rows = related(
          index,
          links,
          { Classe, Sottoclasse, Livello },
          spells,
          items,
        );
        const facts = new Map(
          (await characterRules(rows)).map((rule) => [rule.entry, rule]),
        );
        const shortName = [...facts.values()].find(
          (rule) => rule.category === "subclass",
        )?.shortName;
        return rows
          .filter(
            (row) =>
              row.category !== "subclassFeature" ||
              row.subclassShortName === shortName,
          )
          .map(({ entry, label, category, source, level }) => ({
            entry,
            label,
            category,
            source,
            level,
            facts: { ...facts.get(entry) },
          }));
      })
      .then(
        (voices) => {
          if (!active) return;
          set(voices);
          fail(false);
        },
        () => {
          if (active) fail(true);
        },
      );
    return () => {
      active = false;
    };
  }, [key, attempt]);
  return {
    failed,
    retry: () => again((n) => n + 1),
    voices,
    find(label, kinds) {
      const key = spellKey(label);
      return voices.find(
        (voice) =>
          kinds.includes(voice.category) && spellKey(voice.label) === key,
      );
    },
  };
}
