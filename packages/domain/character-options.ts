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

type Option = OptionRules & {
  additionalFeat?: boolean;
  category: string;
  label: string;
  source: string;
};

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

export function grantsFeat(grants: string[], row: Option) {
  if (row.category !== "feat") return false;
  return grants.some((id) => {
    if (!id.includes("|")) return id === row.featType;
    const [label, source] = id.toLowerCase().split("|");
    return (
      row.label.toLowerCase() === label.split(";")[0] &&
      row.source.toLowerCase() === source
    );
  });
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
  const human = /^(human|umano)$/i.test(fields.Specie?.trim() ?? "");
  const extraFeats = selected
    .filter((s) => s.category === "feat" && s.additionalFeat)
    .map((s) =>
      rows.find(
        (r) =>
          r.category === "feat" && s.label === r.label && s.source === r.source,
      ),
    );
  const origins = extraFeats.filter((r) => r?.featType === "O").length;
  const styles = extraFeats.filter((r) => r?.featType?.startsWith("FS")).length;
  function feat(row: Option, extra: boolean) {
    if (!extra) return valid && grantsFeat(grants, row);
    const chosen = extraFeats.includes(row);
    if (
      level === 1 &&
      row.featType?.startsWith("FS") &&
      styles > Number(chosen)
    )
      return false;
    if (!requirements(row)) return false;
    switch (row.featType) {
      case "O":
        return (
          level > 1 ||
          (human && origins <= Number(chosen) && !grantsFeat(grants, row))
        );
      case "FS":
        return style;
      case "FS:P":
        return style && cls?.label === "Paladin";
      case "FS:R":
        return style && cls?.label === "Ranger";
      case "G":
        return level >= Math.max(4, row.minimumLevel ?? 4);
      case "EB":
        return level >= Math.max(19, row.minimumLevel ?? 19);
      default:
        return false;
    }
  }
  return {
    origins,
    styles,
    human,
    style,
    grants,
    progression: valid ? cls?.progression?.[level - 1] : undefined,
    requirements,
    subclassLevel,
    subclass: valid && !!className?.trim() && level >= subclassLevel,
    feat,
  };
}
