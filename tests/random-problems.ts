import {
  classes,
  lookup,
  masteryCount,
  modifier,
  type Fields,
} from "../packages/domain/creation";
import { characterOptions } from "../packages/domain/character-options";
import { guidance } from "../packages/domain/guidance";
import { checkMagic, spellList } from "../packages/domain/magic";
import type {
  IndexRow,
  randomCharacter,
} from "../packages/domain/random-character";
import { allocation, validScores } from "../packages/domain/scores";
import { kitKey, toolChoices } from "../packages/domain/tools";

const lines = (text = "") => text.split(/\n|, /).filter(Boolean);

/** What the guided creation, or a player at the table, would complain about. */
export function problems(
  made: Awaited<ReturnType<typeof randomCharacter>>,
  rows: IndexRow[],
) {
  const { library, scores, sources, items, extraBackground } = made;
  const fields: Fields = made.fields;
  const found: string[] = [];
  const check = (ok: unknown, text: string) => {
    if (!ok) found.push(text);
  };
  const rule = lookup(classes, fields.Classe)!;
  const known = spellList(
    {},
    library.filter((l) => l.category === "spell"),
    new Map(),
  );
  const tools = toolChoices(rows, sources, fields);
  const guide = guidance(
    sources,
    fields,
    known,
    extraBackground?.skills,
    tools.shared,
  );
  check(validScores(allocation(scores), fields.Background, fields), "punteggi");
  check(!tools.slots.some((t) => t.missing), "strumenti");
  check(!guide.missingSkills && !guide.skillErrors.length, "abilità");
  check(guide.masters.length === guide.expertise, "maestrie nelle abilità");
  check(new Set(lines(fields.Linguaggi)).size === 3, "lingue");
  check(!guide.order.length || guide.chosenOrder, "ordine");
  for (const { field, options } of guide.variants)
    check(options.includes(fields[field]), field);
  check(
    new Set(lines(fields["Maestrie nelle armi"])).size === masteryCount(rule),
    "maestrie nelle armi",
  );
  const options = characterOptions(
    rows,
    fields.Classe,
    1,
    fields.Background,
    fields,
    library,
    guide,
  );
  check(options.origins === Number(options.human), "talento umano");
  check(options.styles === Number(options.style), "stile");
  for (const link of library.filter((l) => l.category === "feat")) {
    const row = rows.find((r) => r.entry === link.entry)!;
    check(options.feat(row, !!link.additionalFeat), link.label);
  }
  for (const { featureType, progression } of guide.features)
    check(
      sources.filter((s) =>
        s.featureType?.some((type) => featureType.includes(type)),
      ).length === (progression[0] ?? 0),
      "capacità " + featureType,
    );
  const magic = checkMagic(fields, known, guide, false);
  found.push(
    ...magic.errors,
    ...magic.review.filter((note) => /\d+\/\d+$/.test(note)),
  );

  // Ready to play: hit points, a usable weapon and a coherent armor class.
  check(
    fields["Dotazione applicata"] === kitKey(fields, tools.slots),
    "dotazione",
  );
  check(Number(fields["PF massimi"]) >= rule.die - 1, "PF");
  check(fields.PF === fields["PF massimi"], "PF attuali");
  check(items.has(fields["Armi impugnate"]), "arma");
  const armor = items.get(fields["Armatura indossata"]);
  const type = armor?.choice.itemType?.split("|")[0];
  const dex = modifier(fields, "Destrezza");
  const shield = fields.Scudo === "Sì" ? 2 : 0;
  const unarmored: Record<string, string> = {
    Barbaro: "Costituzione",
    Monaco: "Saggezza",
  };
  const other = unarmored[rule.names[0]];
  check(!armor || !guide.untrained(armor.choice), "armatura");
  check(
    Number(fields.CA) ===
      (armor?.ac
        ? armor.ac +
          (type === "LA" ? dex : type === "MA" ? Math.min(2, dex) : 0) +
          shield
        : 10 + dex + (other ? modifier(fields, other) : 0)),
    "CA " + fields.CA,
  );
  if (shield)
    check(
      !items.get(fields["Armi impugnate"])?.properties.includes("2H"),
      "scudo e arma a due mani",
    );
  const best = Math.max(...scores.standard);
  check(
    scores.bonus[scores.standard.indexOf(best)] > 0,
    "bonus alla caratteristica principale",
  );
  for (const name of ["Nome", "Aspetto", "Storia personale", "Personalità"])
    check(fields[name], name);
  return found;
}
