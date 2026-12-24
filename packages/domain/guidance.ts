import {
  classSkillCount,
  classes,
  lookup,
  rankKey,
  skills,
  type Fields,
} from "./creation";
import { skillNames, type BookRef } from "./sheet-library";
import { spellKey, type SpellInfo } from "./magic";

type Grant = { name?: string } & Partial<
  Record<"prepared" | "known" | "innate" | "expanded", Record<string, unknown>>
>;
import type { ToolGrant } from "./tools";
type SkillGrant = {
  [key: string]:
    boolean | number | { from: string[]; count?: number } | undefined;
  any?: number;
  choose?: { from: string[]; count?: number };
};
export type Source = Pick<BookRef, "category" | "label" | "entry"> & {
  startingEquipment?: Parameters<typeof import("./level-one").kits>[0];
  size?: string[];
  additionalSpells?: Grant[];
  featureType?: string[];
  minimumLevel?: number;
  skillProficiencies?: SkillGrant[];
  toolProficiencies?: ToolGrant[];
  startingProficiencies?: {
    armor?: string[];
    weapons?: string[];
    skills?: SkillGrant[];
    toolProficiencies?: ToolGrant[];
  };
  armorProficiencies?: Record<string, boolean>[];
  weaponProficiencies?: Record<string, boolean>[];
  optionalfeatureProgression?: {
    featureType: string[];
    progression: number[];
  }[];
  subclassTableGroups?: { rowsSpellProgression?: number[][] }[];
  cantripProgression?: number[];
  preparedSpellsProgression?: number[];
  className?: string;
  subclassLevel?: number;
  shortName?: string;
  grants?: string[];
  featType?: string;
  styleLevel?: number;
  source?: string;
  progression?: { slots: number[]; prepared: number; cantrips: number }[];
};

type Seat<T> = { name: string; accepts: (value: T) => boolean };
// Move an earlier flexible choice if the new choice has fewer possible sources.
export function allocate<T>(items: T[], seats: Seat<T>[]) {
  const used = new Map<number, T>();
  function place(item: T, seen: Set<number>): boolean {
    for (const [i, seat] of seats.entries()) {
      if (seen.has(i) || !seat.accepts(item)) continue;
      seen.add(i);
      if (!used.has(i) || place(used.get(i)!, seen)) {
        used.set(i, item);
        return true;
      }
    }
    return false;
  }
  const rejected = items.filter((item) => !place(item, new Set()));
  const assigned = new Map([...used].map(([i, item]) => [item, seats[i].name]));
  return {
    assigned,
    rejected,
    canAdd(item: T) {
      const snapshot = new Map(used);
      const ok = place(item, new Set());
      used.clear();
      for (const [i, v] of snapshot) used.set(i, v);
      return ok;
    },
  };
}

type Picked = SpellInfo & { origin?: string };
function repeat<T>(
  seats: Seat<T>[],
  count: number,
  name: string,
  accepts: Seat<T>["accepts"],
) {
  for (let i = 0; i < count; i++) seats.push({ name, accepts });
}
export function guidance(
  sources: Source[],
  fields: Fields,
  known: Map<string, SpellInfo>,
  background: string[] = [],
  sharedTools = 0,
) {
  const level = Number(fields.Livello || 1),
    cls = sources.find((s) => s.category === "class");
  const sub = sources.find(
    (s) =>
      s.category === "subclass" &&
      s.className === cls?.label &&
      level >= (cls?.subclassLevel ?? 3),
  );
  const features = [
    ...(cls?.optionalfeatureProgression ?? []),
    ...(sub?.optionalfeatureProgression ?? []),
  ];
  const active = sources.filter((s) => {
    if (s.category === "subclass") return s === sub;
    if (s.category === "optionalfeature")
      return (
        (s.minimumLevel ?? 1) <= level &&
        features.some(
          (group) =>
            group.progression[level - 1] > 0 &&
            group.featureType.some((type) => s.featureType?.includes(type)),
        )
      );
    return true;
  });
  const order =
    cls?.label === "Cleric"
      ? ["Protector", "Thaumaturge"]
      : cls?.label === "Druid"
        ? ["Warden", "Magician"]
        : [];
  const chosenOrder = order.includes(fields.Ordine) ? fields.Ordine : "";
  const bonus = Number(
    chosenOrder === "Magician" || chosenOrder === "Thaumaturge",
  );
  const subSlots = sub?.subclassTableGroups?.find((t) => t.rowsSpellProgression)
    ?.rowsSpellProgression?.[level - 1];
  const base =
    cls?.progression?.[level - 1] ??
    (subSlots
      ? {
          slots: subSlots,
          cantrips: sub?.cantripProgression?.[level - 1] ?? 0,
          prepared: sub?.preparedSpellsProgression?.[level - 1] ?? 0,
        }
      : undefined);
  const progress = base && { ...base, cantrips: base.cantrips + bonus };
  const max = progress ? progress.slots.findLastIndex(Boolean) + 1 : 0;
  const variants: { field: string; options: string[] }[] = [];
  const fixed = new Map<string, string>(),
    expanded = new Set<string>();
  const extraLists: ((s: SpellInfo) => boolean)[] = [];
  const seats: Seat<Picked>[] = [];
  const reviews = new Set<string>();
  const sourcesByName = new Map<string, string>();
  const grants = active.find((s) => s.category === "background")?.grants ?? [];
  function visit(value: unknown, expand: boolean, source: Source) {
    if (typeof value === "string") {
      const name = spellKey(value.split(/[|#]/)[0]);
      if (expand) expanded.add(name);
      else fixed.set(name, source.label);
      return;
    }
    if (!value || typeof value !== "object") return;
    if ("choose" in value || "all" in value) {
      const filter = "choose" in value ? value.choose : value.all;
      const match =
        typeof filter === "string" &&
        /^level=(\d(?:;\d)*)(?:\|class=([\w ;]+))?$/i.exec(filter);
      if (!match) {
        reviews.add(
          source.label + " · verifica le opzioni di magia con il master.",
        );
        return;
      }
      const levels = match[1].split(";").map(Number),
        lists = match[2]?.split(";");
      const accepts = (s: SpellInfo) =>
        levels.includes(s.level ?? -1) &&
        (!lists || !!s.classes?.some((c) => lists.includes(c)));
      if (expand && "all" in value) extraLists.push(accepts);
      else if (!expand && "choose" in value)
        repeat(
          seats,
          "count" in value ? Number(value.count) : 1,
          source.label,
          accepts,
        );
      else reviews.add(source.label + " · verifica la scelta della lista.");
      return;
    }
    for (const part of Object.values(value)) visit(part, expand, source);
  }
  for (const source of active) {
    sourcesByName.set(
      source.label,
      source.category === "race"
        ? "Specie"
        : source.label === "Magic Initiate"
          ? "Iniziato alla magia"
          : source.label,
    );
    const groups = source.additionalSpells ?? [];
    const options = groups.flatMap((g) => (g.name ? [g.name] : []));
    const field = "Opzione · " + source.label;
    const preset = options.find((opt) =>
      grants.includes(
        (
          source.label +
          "; " +
          opt.replace(/ Spells$/, "") +
          "|xphb"
        ).toLowerCase(),
      ),
    );
    const choose = options.length > 1 && options.length === groups.length;
    if (choose && !preset) variants.push({ field, options });
    for (const group of groups) {
      if (choose && group.name !== (preset || fields[field])) continue;
      for (const type of ["prepared", "known", "innate", "expanded"] as const) {
        for (const [at, value] of Object.entries(group[type] ?? {})) {
          if (
            at === "_" ||
            Number(at) <= level ||
            (/^s\d$/.test(at) && Number(at.slice(1)) <= max)
          )
            visit(value, type === "expanded", source);
        }
      }
    }
  }
  const extended = (s: SpellInfo) =>
    expanded.has(spellKey(s.label)) || extraLists.some((test) => test(s));
  const classList = (s: SpellInfo) =>
    !!cls && (!!s.classes?.includes(cls.label) || extended(s));
  const extraSeats = seats.slice();
  if (progress) {
    repeat(
      seats,
      progress.cantrips,
      "Classe",
      (s) => s.level === 0 && classList(s),
    );
    repeat(
      seats,
      cls?.label === "Wizard" ? 6 + 2 * (level - 1) : progress.prepared,
      "Classe",
      (s) => !!s.level && s.level <= max && classList(s),
    );
  }
  const picks = new Map<string, Picked>(known);
  for (
    let i = 1;
    i <= Math.min(50, Number(fields["Incantesimo preparato · righe"] || 0));
    i++
  ) {
    const prefix = "Incantesimo preparato " + i + " · ";
    const key = spellKey(fields[prefix + "Nome"] || "");
    const spell = picks.get(key);
    if (spell)
      picks.set(key, { ...spell, origin: fields[prefix + "Origine magia"] });
  }
  const allowed = (seat: Seat<Picked>, s: Picked) =>
    !s.origin ||
    s.origin ===
      (seat.name === "Classe" ? "Classe" : sourcesByName.get(seat.name));
  const choices = [...picks.values()].filter(
    (s) => !fixed.has(spellKey(s.label)) && s.level !== undefined,
  );
  const allocation = allocate(
    choices,
    seats.map((seat) => ({
      ...seat,
      accepts: (s: Picked) => allowed(seat, s) && seat.accepts(s),
    })),
  );
  const assigned = new Map(fixed);
  for (const [spell, name] of allocation.assigned)
    assigned.set(spellKey(spell.label), name);
  const canAdd = (s: SpellInfo) =>
    fixed.has(spellKey(s.label)) || allocation.canAdd(s);
  const limits = new Map<string, number>();
  for (const seat of extraSeats)
    limits.set(seat.name, (limits.get(seat.name) ?? 0) + 1);
  const invalid = allocation.rejected
    .filter((s) => s.classes?.length || s.origin)
    .map((s) => s.label);
  const profile = lookup(classes, cls?.label || fields.Classe);
  const classCount = classSkillCount(profile);
  const expertise =
    cls?.label === "Rogue"
      ? level >= 6
        ? 4
        : 2
      : cls?.label === "Bard" && level >= 2
        ? level >= 9
          ? 4
          : 2
        : cls?.label === "Ranger" && level >= 2
          ? level >= 9
            ? 3
            : 1
          : 0;
  const training: Seat<string>[] = [];
  const automatic = new Set(background);
  function grantSkills(grants: SkillGrant[], source: string) {
    for (const grant of grants) {
      for (const [key, value] of Object.entries(grant)) {
        const name = skillNames.get(key);
        if (value === true && name) automatic.add(name);
      }
      if (grant.any) repeat(training, grant.any, source, () => true);
      if (grant.choose) {
        const from = grant.choose.from.map((k) => skillNames.get(k));
        repeat(training, grant.choose.count ?? 1, source, (s) =>
          from.includes(s),
        );
      }
    }
  }
  const classGrants = cls?.startingProficiencies?.skills;
  if (classGrants?.length) grantSkills(classGrants, "Classe");
  else
    repeat(
      training,
      classCount,
      "Classe",
      (s) => !!profile?.choices.includes(s),
    );
  for (const source of active)
    grantSkills(source.skillProficiencies ?? [], source.label);
  background = [...automatic];
  if (active.some((s) => s.category === "feat" && s.label === "Skilled"))
    repeat(training, Math.max(0, 3 - sharedTools), "Skilled", () => true);
  const selected = Object.keys(skills).filter(
    (s) => Number(fields[rankKey(s)]) > 0,
  );
  const trained = allocate(
    selected.filter((s) => !background.includes(s)),
    training,
  );
  const masters = selected.filter((s) => fields[rankKey(s)] === "2");
  const armor = new Set(cls?.startingProficiencies?.armor);
  let martial = !!cls?.startingProficiencies?.weapons?.includes("martial");
  for (const source of active) {
    for (const item of source.armorProficiencies ?? [])
      for (const [kind, yes] of Object.entries(item))
        if (yes === true) armor.add(kind);
    if (source.weaponProficiencies?.some((p) => p.martial)) martial = true;
  }
  if (chosenOrder === "Warden" || chosenOrder === "Protector") {
    armor.add(chosenOrder === "Warden" ? "medium" : "heavy");
    martial = true;
  }
  function untrained(row: {
    itemType?: string;
    weaponCategory?: string;
    properties?: string[];
  }) {
    if (!cls) return false;
    const type = row.itemType?.split("|")[0] ?? "";
    const need: Record<string, string> = {
      LA: "light",
      MA: "medium",
      HA: "heavy",
      S: "shield",
    };
    if (need[type]) return !armor.has(need[type]);
    if (row.weaponCategory !== "martial" || martial) return false;
    return !(
      (["Rogue", "Monk"].includes(cls.label) &&
        row.properties?.includes("L")) ||
      (cls.label === "Rogue" && row.properties?.includes("F"))
    );
  }
  return {
    order,
    chosenOrder,
    variants,
    progress,
    bonus,
    fixed,
    extended,
    assigned,
    invalid,
    limits,
    canAdd,
    canAddGranted: (spell: SpellInfo) =>
      extraSeats.some((seat) => seat.accepts(spell)) ||
      fixed.has(spellKey(spell.label)),
    reviews,
    armor,
    martial,
    untrained,
    background,
    expertise,
    masters,
    classChoices: Object.keys(skills).filter((name) =>
      training.some((t) => t.name === "Classe" && t.accepts(name)),
    ),
    classCount: training.filter((t) => t.name === "Classe").length,
    skillCount: training.length,
    missingSkills: training.length - trained.assigned.size,
    skillErrors: trained.rejected,
    canTrain: (name: string) =>
      selected.includes(name) ||
      background.includes(name) ||
      (!trained.rejected.length && trained.canAdd(name)),
    canMaster: (name: string) =>
      masters.includes(name) || masters.length < expertise,
    features,
    className: cls?.label,
    subclass: sub?.shortName,
  };
}
export type Guidance = ReturnType<typeof guidance>;
