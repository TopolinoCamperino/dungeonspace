const volumes = new Set(
  "XPHB XDMG XMM RHW EFA AU IDRotF FRHoF AUD FRAiF VEoR DrDe".split(" "),
);
const counts = {
  class: 13,
  race: 19,
  background: 65,
  feat: 179,
  subclass: 76,
  spell: 446,
};
const hash = /^[a-f0-9]{64}$/;
export function verifyIndex(data: {
  revision: string;
  mediaVersion?: string;
  packs?: Record<string, string>;
  rows: {
    source: string;
    category: string;
    path: string;
    entry: string;
    label: string;
  }[];
}) {
  const { rows, packs } = data;
  const ids = new Set(Object.values(packs ?? {}));
  if (
    data.revision !== "01b77a4f43acd1de2822250d1046f1a4d83334ec" ||
    !hash.test(data.mediaVersion ?? "") ||
    !packs ||
    ids.size !== 30 ||
    [...ids].some((id) => !hash.test(id)) ||
    !Array.isArray(rows) ||
    rows.length !== 4849
  )
    throw Error("Indice R2 incompleto");
  const sources = new Set<string>();
  for (const row of rows) {
    const source = row.source.replace(/^DrDe-.+$/, "DrDe");
    if (
      !volumes.has(source) ||
      !row.entry ||
      !row.label ||
      !Object.hasOwn(packs, row.path)
    )
      throw Error("Voce R2 incompleta");
    sources.add(source);
  }
  if (
    sources.size !== volumes.size ||
    Object.entries(counts).some(
      ([kind, count]) =>
        rows.filter((row) => row.category === kind).length !== count,
    )
  )
    throw Error("Volumi o opzioni mancanti");
  return [...ids];
}
