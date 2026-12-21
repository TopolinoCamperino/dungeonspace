import sources from "../../catalog/xphb-subclasses.json";

type Subclass = {
  label: string;
  page: number;
  srd: boolean;
  levels: { level: number; features: string[] }[];
};

const byClass: Readonly<Record<string, readonly Subclass[]>> = sources;

export function subclassesFor(entry: {
  source: string;
  edition: number;
  category: string;
  entry: string;
}): readonly Subclass[] {
  return entry.source === "XPHB" &&
    entry.edition === 2024 &&
    entry.category === "class" &&
    Object.hasOwn(byClass, entry.entry)
    ? byClass[entry.entry]
    : [];
}
