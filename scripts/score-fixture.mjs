import backgrounds from "../packages/domain/score-backgrounds.json" with { type: "json" };

export function scoreFixture(background = "") {
  const labels = ["Forza", "Destrezza", "Costituzione", "Intelligenza", "Saggezza", "Carisma"];
  const allowed = backgrounds[background.toLowerCase()] ?? [];
  const base = [15, 14, 13, 12, 10, 8];
  const bonus = labels.map((_, i) => Number(allowed.includes(i)));
  return {
    abilities: { method: "standard", base, bonus },
    fields: Object.fromEntries(labels.map((label, i) => [label, String(base[i] + bonus[i])])),
  };
}
