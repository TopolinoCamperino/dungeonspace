import { createHash } from "node:crypto";

const sources =
  "XPHB XDMG XMM RHW EFA AU IDRotF FRHoF AUD FRAiF VEoR DrDe".split(" ");
/** An index with the shape the site expects. */
export function libraryIndex() {
  const counts = {
    class: 13,
    race: 19,
    background: 65,
    feat: 179,
    subclass: 76,
    spell: 446,
  };
  const kinds = Object.entries(counts).flatMap(([kind, n]) =>
    Array<string>(n).fill(kind),
  );
  const packs = Object.fromEntries(
    Array.from({ length: 30 }, (_, i) => [
      "p" + i,
      createHash("sha256").update(String(i)).digest("hex"),
    ]),
  );
  return {
    revision: "01b77a4f43acd1de2822250d1046f1a4d83334ec",
    mediaVersion: "a".repeat(64),
    packs,
    references: {},
    hashes: {},
    rows: Array.from({ length: 4849 }, (_, i) => ({
      source: sources[i % 12],
      category: kinds[i] ?? "item",
      path: "p0",
      entry: "e" + i,
      label: "Voce " + i,
      description: "",
      index: i,
    })),
  };
}
