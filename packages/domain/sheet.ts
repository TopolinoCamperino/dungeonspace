export const stats = [
  "Forza",
  "Destrezza",
  "Costituzione",
  "Intelligenza",
  "Saggezza",
  "Carisma",
];
export const manual = [
  "Abilità",
  "Salvezze",
  "Linguaggi",
  "Tratti e capacità",
  "Equipaggiamento",
  "Attacchi",
  "Incantesimi",
  "Incantesimi appresi",
  "Slot",
  "Risorse",
  "Condizioni",
  "Riposi",
  "Salvezze contro morte",
];
export const values = [
  "Livello",
  "CA",
  "PF",
  "PF massimi",
  "PF temporanei",
  "Velocità",
  "Iniziativa",
];
export function explain(
  score: number,
  bonuses: { id: string; amount: number }[] = [],
) {
  if (!Number.isInteger(score) || score < 1 || score > 30)
    throw Error("Punteggio non valido");
  const unique = new Map<string, number>();
  for (const b of bonuses) {
    if (
      !Number.isInteger(b.amount) ||
      !b.id ||
      (unique.has(b.id) && unique.get(b.id) !== b.amount)
    )
      throw Error("Bonus incoerente");
    unique.set(b.id, b.amount);
  }
  const base = Math.floor((score - 10) / 2);
  return {
    base,
    total: [...unique.values()].reduce((a, b) => a + b, base),
    sources: [...unique.keys()],
  };
}
export function proficiency(level: number) {
  if (!Number.isInteger(level) || level < 1 || level > 20)
    throw Error("Livello non valido");
  return 2 + Math.floor((level - 1) / 4);
}
export function rest(fields: Record<string, string>) {
  const recovered: Record<string, string> = {};
  for (const name of Object.keys(fields)) {
    if (
      /^Slot [1-9] spesi$/.test(name) ||
      [
        "Dadi vita spesi",
        "Successi contro morte",
        "Fallimenti contro morte",
      ].includes(name)
    )
      recovered[name] = "0";
  }
  return {
    ...fields,
    ...recovered,
    PF: fields["PF massimi"],
    "PF temporanei": "0",
    Riposi: [fields.Riposi, "Riposo lungo"].filter(Boolean).join("\n"),
  };
}
export function adjustments(raw: string) {
  const sources = new Map<string, number>();
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const match = /^(.+?)\s+([+-]?\d{1,4})$/.exec(line.trim());
    if (!match) return null;
    const id = match[1].normalize().toLowerCase().replace(/\s+/g, " ");
    const amount = Number(match[2]);
    if (sources.has(id) && sources.get(id) !== amount) return null;
    sources.set(id, amount);
  }
  return Array.from(sources, ([id, amount]) => ({ id, amount }));
}
