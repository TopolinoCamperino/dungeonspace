// Keep eligibility in the searchable index. The original book packs stay unchanged.
export function characterOptions(kind, record) {
  if (kind === "class") {
    const features = record.classFeatures ?? [];
    const level = (ref) => {
      const n = Number((ref?.classFeature ?? ref)?.split("|")[3]);
      return Number.isInteger(n) && n > 0 ? n : undefined;
    };
    const subclassLevel = level(features.find((f) => f.gainSubclassFeature));
    if (!subclassLevel) throw Error("Progressione mancante: " + record.name);
    const styleLevel = level(features.find((f) =>
      (f.classFeature ?? f).startsWith("Fighting Style|"),
    ));
    return { subclassLevel, styleLevel };
  }
  if (kind === "feat") {
    const levels = (record.prerequisite ?? [])
      .map((p) => p.level?.level ?? p.level)
      .filter(Number.isInteger);
    return {
      featType: record.category,
      minimumLevel: levels.length ? Math.min(...levels) : undefined,
    };
  }
  if (kind === "background") {
    const grants = (record.feats ?? []).flatMap((f) =>
      f.anyFromCategory?.category ?? Object.keys(f).map((id) => id.toLowerCase()),
    );
    return { grants };
  }
  return {};
}
