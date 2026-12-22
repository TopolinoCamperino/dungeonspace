import { classes, lookup } from "./creation";

export type OptionRules = {
  subclassLevel?: number;
  styleLevel?: number;
  progression?: { slots: number[]; prepared: number; cantrips: number }[];
  featRequirements?: {
    ability?: Record<string, number>[];
    feat?: string[];
    spellcasting2020?: boolean;
    proficiency?: { armor?: string; weaponGroup?: string }[];
    featCategory?: string[];
    optionalfeature?: string[];
    className?: string;
    level?: number;
  }[];
  featType?: string;
  minimumLevel?: number;
  grants?: string[];
};

type Option = OptionRules & { category: string; label: string; source: string };

// The campaign RPC only supplies XPHB labels, without categories for feats.
const originFeats = new Set([
  "Alert",
  "Crafter",
  "Healer",
  "Lucky",
  "Magic Initiate",
  "Musician",
  "Savage Attacker",
  "Skilled",
  "Tavern Brawler",
  "Tough",
]);

export function campaignOrigin(label: string) {
  return originFeats.has(label.split(";")[0].trim());
}

export function characterOptions(
  rows: Option[],
  className: string,
  level: number,
  background: string,
  fields: Record<string, string> = {},
  selected: Option[] = [],
  training?: { armor: Set<string>; martial: boolean; progress?: unknown },
) {
  const names = lookup(classes, className)?.names ?? [className];
  const cls = rows.find(
    (r) => r.category === "class" && names.includes(r.label),
  );
  const grants =
    rows.find((r) => r.category === "background" && r.label === background)
      ?.grants ?? [];
  const subclassLevel = cls?.subclassLevel ?? 3;
  const valid = Number.isInteger(level) && level >= 1 && level <= 20;
  const style = valid && !!cls?.styleLevel && level >= cls.styleLevel;
  function requirements(row: Option) {
    if (!valid || level < (row.minimumLevel ?? 1)) return false;
    const stats: Record<string, string> = {
      str: "Forza",
      dex: "Destrezza",
      con: "Costituzione",
      int: "Intelligenza",
      wis: "Saggezza",
      cha: "Carisma",
    };
    if (
      row.featRequirements?.length &&
      !row.featRequirements.some(
        (req) =>
          (!req.className || cls?.label === req.className) &&
          (!req.level || level >= req.level) &&
          (!req.spellcasting2020 || !training || !!training.progress) &&
          (!req.proficiency ||
            !training ||
            req.proficiency.some((p) =>
              p.armor
                ? training.armor.has(p.armor)
                : p.weaponGroup === "martial" && training.martial,
            )) &&
          (!req.optionalfeature ||
            req.optionalfeature.every((id) =>
              selected.some(
                (item) =>
                  item.category === "optionalfeature" &&
                  (item.label + "|" + item.source).toLowerCase() ===
                    id.toLowerCase(),
              ),
            )) &&
          (!req.featCategory ||
            selected.some(
              (item) =>
                item.category === "feat" &&
                rows.some(
                  (r) =>
                    r.category === "feat" &&
                    r.label === item.label &&
                    r.source === item.source &&
                    req.featCategory?.includes(r.featType ?? ""),
                ),
            )) &&
          (!req.ability ||
            req.ability.some((group) =>
              Object.entries(group).every(
                ([stat, min]) =>
                  !fields[stats[stat]] || Number(fields[stats[stat]]) >= min,
              ),
            )) &&
          (!req.feat ||
            req.feat.some((id) =>
              selected.some(
                (item) =>
                  item.category === "feat" &&
                  (item.label + "|" + item.source).toLowerCase() ===
                    id.toLowerCase(),
              ),
            )),
      )
    )
      return false;
    return true;
  }
  function feat(row: Option, extra: boolean) {
    if (!requirements(row)) return false;
    switch (row.featType) {
      case "O":
        return true;
      case "D":
      case "DG":
        return (
          !extra &&
          (grants.includes(row.featType) ||
            grants.includes((row.label + "|" + row.source).toLowerCase()))
        );
      case "FS":
        return extra && style;
      case "FS:P":
        return extra && style && cls?.label === "Paladin";
      case "FS:R":
        return extra && style && cls?.label === "Ranger";
      case "G":
        return extra && level >= (row.minimumLevel ?? 4);
      case "EB":
        return extra && level >= (row.minimumLevel ?? 19);
      default:
        return false;
    }
  }
  return {
    progression: valid ? cls?.progression?.[level - 1] : undefined,
    requirements,
    subclassLevel,
    subclass: valid && !!className?.trim() && level >= subclassLevel,
    feat,
  };
}
