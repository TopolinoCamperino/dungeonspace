import { stats } from "./sheet";
import backgrounds from "./score-backgrounds.json";

export const standard = [15, 14, 13, 12, 10, 8];
export const budget = 27;
const costs = [0, 1, 2, 3, 4, 5, 7, 9];
export type Method = "standard" | "points";
export type Allocation = { method: Method; base: number[]; bonus: number[] };
export type ScoreDraft = {
  method: Method;
  standard: number[];
  points: number[];
  bonus: number[];
  background: string;
  className: string;
  rearranged: boolean;
};

export function allowedStats(name: string) {
  const key = name.trim().toLowerCase().replaceAll("’", "'");
  return Object.hasOwn(backgrounds, key)
    ? backgrounds[key as keyof typeof backgrounds] : [];
}

export function bonusChoices(name: string) {
  const allowed = allowedStats(name);
  const choices = [stats.map((_, i) => Number(allowed.includes(i)))];
  for (const major of allowed)
    for (const minor of allowed)
      if (major !== minor)
        choices.push(stats.map((_, i) => i === major ? 2 : i === minor ? 1 : 0));
  return choices;
}

export function scoreDraft(
  previous: ScoreDraft | undefined, className: string, background: string,
  suggestion: number[] = standard,
): ScoreDraft {
  return {
    className, background,
    method: previous?.method ?? "standard",
    standard: previous && (previous.className === className || previous.rearranged)
      ? previous.standard : [...suggestion],
    rearranged: previous?.rearranged ?? false,
    points: previous?.points ?? stats.map(() => 8),
    bonus: previous?.background === background
      ? previous.bonus : bonusChoices(background)[0],
  };
}

export function cost(value: number) {
  return costs[value - 8] ?? Infinity;
}
export function spent(values: number[]) {
  return values.reduce((total, n) => total + cost(n), 0);
}

export function setBase(draft: ScoreDraft, i: number, value: number): ScoreDraft {
  const next = [...draft[draft.method]];
  if (!Number.isInteger(i) || i < 0 || i >= stats.length || !Number.isInteger(value))
    return draft;
  if (draft.method === "standard") {
    const other = next.indexOf(value);
    if (other < 0) return draft;
    next[other] = next[i];
    next[i] = value;
    return { ...draft, standard: next, rearranged: true };
  }
  next[i] = value;
  return spent(next) <= budget ? { ...draft, points: next } : draft;
}

export function allocation(draft: ScoreDraft): Allocation {
  return { method: draft.method, base: draft[draft.method], bonus: draft.bonus };
}
export function scoreFields({ base, bonus }: Allocation): Record<string, string> {
  return Object.fromEntries(stats.map((name, i) => [name, String(base[i] + bonus[i])]));
}

export function validScores(plan: Allocation, background: string, fields: Record<string, string>) {
  const { base, bonus, method } = plan;
  if (base.length !== 6 || !base.every(Number.isInteger) ||
      bonus.length !== 6 || !bonusChoices(background).some((a) => a.every((v, i) => bonus[i] === v)))
    return false;
  if (method === "standard") {
    if (!standard.every((n) => base.includes(n))) return false;
  } else if (method !== "points" || spent(base) !== budget) return false;
  return stats.every((name, i) =>
    fields[name] === String(base[i] + bonus[i]) && !fields["mod-v1/" + name],
  );
}
