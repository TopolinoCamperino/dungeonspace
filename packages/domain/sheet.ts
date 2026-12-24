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

// Legacy sheets use the tabletop scale 1.5 m = 5 ft.
export function inFeet(fields: Record<string, string>) {
  const legacy = fields["Unità di misura"] !== "ft";
  const result: Record<string, string> = { ...fields, "Unità di misura": "ft" };
  for (const [name, value] of Object.entries(fields)) {
    if (name !== "Velocità" && !name.endsWith(" · Gittata")) continue;
    const raw = String(value).trim();
    const feet = (v: string) =>
      String(Math.round((Number(v.replace(",", ".")) * 1000) / 3) / 100);
    if (legacy && /^\d+(?:[.,]\d+)?$/.test(raw)) result[name] = feet(raw);
    else
      result[name] = raw
        .replace(
          /(\d+(?:[.,]\d+)?)\s*(?:metri|metro|m)\b/gi,
          (_, v: string) => feet(v) + " ft",
        )
        .replace(
          /(\d+(?:[.,]\d+)?)\s*(?:mi|miles?|miglia)\b/gi,
          (_, v: string) => Number(v.replace(",", ".")) * 5280 + " ft",
        );
    if (name === "Velocità")
      result[name] = result[name].replace(/\s*(?:ft|feet)$/i, "");
  }
  return result;
}
export function measure(name: string, value: string) {
  return (name === "Velocità" || name.endsWith(" · Gittata")) &&
    /^\d+(?:[.,]\d+)?(?:\/\d+)?$/.test(value)
    ? value + " ft"
    : value;
}
