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
    const styleLevel = level(
      features.find((f) => (f.classFeature ?? f).startsWith("Fighting Style|")),
    );

    const tables = record.classTableGroups ?? [];
    const spellSlots = tables.find(
      (t) => t.rowsSpellProgression,
    )?.rowsSpellProgression;
    const progression =
      record.casterProgression &&
      Array.from({ length: 20 }, (_, i) => {
        const value = (name) => {
          for (const t of tables) {
            const col = t.colLabels?.findIndex(
              (label) =>
                label === name || label.startsWith("{@filter " + name + "|"),
            );
            if (col >= 0 && t.rows) return t.rows[i][col];
          }
          return 0;
        };
        const slots =
          record.casterProgression === "pact"
            ? Array.from({ length: value("Slot Level") }, (_, n) =>
                n + 1 === value("Slot Level") ? value("Spell Slots") : 0,
              )
            : spellSlots[i];
        const prepared = value("Prepared Spells"),
          cantrips = value("Cantrips");
        if (
          !slots.some(Boolean) ||
          !prepared ||
          ![...slots, prepared, cantrips].every(Number.isInteger)
        )
          throw Error("Progressione magia incompleta " + record.name);
        return { slots, prepared, cantrips };
      });
    return { subclassLevel, styleLevel, progression };
  }
  if (kind === "feat" || kind === "optionalfeature") {
    const levels = (record.prerequisite ?? [])
      .map((p) => p.level?.level ?? p.level)
      .filter(Number.isInteger);
    return {
      featRequirements: record.prerequisite?.map(
        ({
          ability,
          feat,
          spellcasting2020,
          proficiency,
          featCategory,
          optionalfeature,
          level,
        }) => ({
          ability,
          feat,
          spellcasting2020,
          proficiency,
          featCategory,
          optionalfeature,
          className: level?.class?.name,
          level: level?.level ?? level,
        }),
      ),
      featType: record.category,
      minimumLevel: levels.length ? Math.min(...levels) : undefined,
    };
  }
  if (kind === "background") {
    const grants = (record.feats ?? []).flatMap(
      (f) =>
        f.anyFromCategory?.category ??
        Object.keys(f).map((id) => id.toLowerCase()),
    );
    return { grants };
  }
  return {};
}
