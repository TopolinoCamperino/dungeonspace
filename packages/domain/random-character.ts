import {
  characterOptions,
  grantsFeat,
  type OptionRules,
} from "./character-options";
import {
  backgrounds,
  classes,
  initialValues,
  languages,
  lookup,
  masteryCount,
  modifier,
  rankKey,
  skills,
  speciesRules,
  type Fields,
} from "./creation";
import { guidance, type Source } from "./guidance";
import {
  ancestry,
  equipment,
  kitEntry,
  kits,
  outfit,
  traits,
  type Item,
  type ReadRecord,
} from "./level-one";
import {
  automaticMagic,
  checkMagic,
  modeKey,
  spellKey,
  type SpellInfo,
} from "./magic";
import { lore, peoples } from "./random-lore";
import {
  allocation,
  allowedStats,
  bonusChoices,
  scoreDraft,
  scoreFields,
} from "./scores";
import { stats } from "./sheet";
import {
  backgroundRule,
  importChoice,
  type BookChoice,
  type BookRef,
} from "./sheet-library";
import { kitItem, kitKey, toolChoices } from "./tools";

export type IndexRow = BookChoice &
  OptionRules & {
    weaponCategory?: string;
    properties?: string[];
    featureType?: string[];
  };
type Books = {
  rows: IndexRow[];
  rules: (links: BookRef[]) => Promise<Source[]>;
  read: ReadRecord;
};

/** Cantrips to fight with. A caster gets one of them before any other. */
const attacks = new Set(
  [
    "Acid Splash",
    "Chill Touch",
    "Eldritch Blast",
    "Fire Bolt",
    "Poison Spray",
    "Produce Flame",
    "Ray of Frost",
    "Sacred Flame",
    "Shocking Grasp",
    "Sorcerous Burst",
    "Starry Wisp",
    "Thorn Whip",
    "Vicious Mockery",
  ].map(spellKey),
);
/** Useful in any party, so each caster starts from two of them. */
const essentials = new Set(
  [
    "Bless",
    "Burning Hands",
    "Cure Wounds",
    "Dissonant Whispers",
    "Divine Favor",
    "Entangle",
    "Faerie Fire",
    "Guiding Bolt",
    "Healing Word",
    "Hellish Rebuke",
    "Hex",
    "Ice Knife",
    "Mage Armor",
    "Magic Missile",
    "Ray of Sickness",
    "Searing Smite",
    "Shield",
    "Shield of Faith",
    "Sleep",
    "Thunderwave",
  ].map(spellKey),
);

const resources: Record<string, (fields: Fields) => string> = {
  Barbaro: () => "Ira 2/2 · riposo lungo",
  Bardo: (f) => {
    const uses = Math.max(1, modifier(f, "Carisma"));
    return `Ispirazione bardica ${uses}/${uses} · riposo lungo`;
  },
  Guerriero: () => "Recuperare energie 2/2 · uno a riposo breve",
  Mago: () => "Recupero arcano 1/1 · riposo lungo",
  Paladino: () => "Imposizione delle mani 5/5 · riposo lungo",
  Ranger: () => "Marchio del cacciatore senza slot 2/2 · riposo lungo",
  Stregone: () => "Stregoneria innata 2/2 · riposo lungo",
};

const average = (dice = "") => {
  const [count, sides] = dice.split("d").map(Number);
  return sides ? (count * (sides + 1)) / 2 : 0;
};
const typeOf = (row: { itemType?: string }) => row.itemType?.split("|")[0];

/**
 * A whole level 1 character, made with the same rules that guide a player.
 * It only draws from the options whose effects the sheet can calculate: the
 * classes, and the species, backgrounds, feats and spells of the XPHB.
 */
export async function randomCharacter(
  { rows, rules, read }: Books,
  start: Fields,
  random: () => number = Math.random,
) {
  const pick = <T>(list: readonly T[]) => {
    if (!list.length) throw Error("Nessuna scelta disponibile");
    return list[Math.floor(random() * list.length)];
  };
  const between = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1));
  const shuffle = <T>(list: readonly T[]) =>
    list
      .map((value) => ({ value, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ value }) => value);

  // Origins. The background has to raise the main ability of the class.
  const core = rows.filter((r) => r.source === "XPHB");
  const cls = pick(
    rows.filter((r) => r.category === "class" && lookup(classes, r.label)),
  );
  const rule = lookup(classes, cls.label)!;
  // A fighter relies on strength or, as often, on dexterity.
  const array =
    rule.names[0] === "Guerriero" && random() < 0.5
      ? [rule.array[1], rule.array[0], ...rule.array.slice(2)]
      : rule.array;
  const race = pick(
    core.filter((r) => r.category === "race" && lookup(speciesRules, r.label)),
  );
  const species = lookup(speciesRules, race.label)!.names[0];
  const main = array.indexOf(Math.max(...array));
  const feats = core.filter((r) => r.category === "feat");
  const fixedFeats = (row: IndexRow) =>
    feats.filter((feat) => grantsFeat(row.grants ?? [], feat));
  const origin = pick(
    core.filter(
      (r) =>
        r.category === "background" &&
        allowedStats(r.label).includes(main) &&
        fixedFeats(r).length === 1,
    ),
  );
  let fields: Fields = { ...start, [modeKey]: "Guidata", Livello: "1" };
  let library: BookRef[] = [];
  let sources: Source[] = [];
  async function link(choices: IndexRow[], additionalFeat = false) {
    const before = library.length;
    for (const row of choices)
      ({ fields, library } = importChoice(
        fields,
        library,
        additionalFeat ? { ...row, additionalFeat } : row,
      ));
    sources = [...sources, ...(await rules(library.slice(before)))];
  }
  const [feat] = fixedFeats(origin);
  await link([cls, race, origin, feat]);
  const extraBackground = backgroundRule(
    origin.label,
    await read(origin.entry),
  );
  const background = lookup(
    extraBackground ? [extraBackground, ...backgrounds] : backgrounds,
    origin.label,
  );

  // Scores. Among the allowed bonuses keep the most useful to the class.
  const gain = (bonus: number[]) =>
    bonus.reduce(
      (sum, n, i) => sum + array[i] * Math.floor((array[i] + n) / 2),
      0,
    );
  const bonuses = bonusChoices(origin.label);
  const best = Math.max(...bonuses.map(gain));
  const scores = {
    ...scoreDraft(undefined, cls.label, origin.label, array),
    bonus: pick(bonuses.filter((b) => gain(b) === best)),
    rearranged: array !== rule.array,
  };
  Object.assign(fields, scoreFields(allocation(scores)));

  const known = new Map<string, SpellInfo>();
  const tools = () => toolChoices(rows, sources, fields);
  const advise = () =>
    guidance(sources, fields, known, background?.skills, tools().shared);

  // Species and class features.
  const lineages = ancestry[species];
  if (lineages) fields["Opzione · Ascendenza"] = pick(Object.keys(lineages));
  const sizes = sources.find((s) => s.category === "race")?.size;
  if (sizes && sizes.length > 1)
    fields.Taglia = pick(sizes) === "S" ? "Piccola" : "Media";
  const { order, features } = advise();
  if (order.length) fields.Ordine = pick(order);
  const options = () =>
    characterOptions(
      rows,
      cls.label,
      1,
      origin.label,
      fields,
      library,
      advise(),
    );
  if (options().human)
    await link(
      [
        pick(
          feats.filter((r) => r.featType === "O" && options().feat(r, true)),
        ),
      ],
      true,
    );
  for (const group of features)
    for (let i = 0; i < (group.progression[0] ?? 0); i++)
      await link([
        pick(
          core.filter(
            (r) =>
              r.category === "optionalfeature" &&
              group.featureType.some((type) => r.featureType?.includes(type)) &&
              options().requirements(r) &&
              !library.some((l) => l.entry === r.entry),
          ),
        ),
      ]);
  for (const { field, options: names } of advise().variants)
    fields[field] = pick(names);

  // Training, preferring what the character is good at.
  for (const name of advise().background) fields[rankKey(name)] = "1";
  const talent = shuffle(Object.entries(skills))
    .map(([name, stat]) => ({
      name,
      value: modifier(fields, stat) + random() * 3,
    }))
    .sort((a, b) => b.value - a.value)
    .map(({ name }) => name);
  for (const name of talent) {
    const guide = advise();
    if (
      guide.missingSkills &&
      !Number(fields[rankKey(name)]) &&
      guide.canTrain(name)
    )
      fields[rankKey(name)] = "1";
  }
  for (const name of talent)
    if (fields[rankKey(name)] === "1" && advise().canMaster(name))
      fields[rankKey(name)] = "2";
  const native = peoples[species].language;
  fields.Linguaggi = [
    "Comune",
    ...[...(native ? [native] : []), ...shuffle(languages)]
      .filter((name, i, list) => list.indexOf(name) === i)
      .slice(0, 2),
  ].join(", ");
  for (;;) {
    const slot = tools().slots.find((t) => t.missing);
    if (!slot) break;
    const { selected } = tools();
    fields[slot.key] = pick(
      slot.options.filter((o) => !selected.has(o.name)),
    ).name;
  }
  fields.Strumenti = tools().summary;

  // Equipment. Kits of coins alone would leave the character unarmed.
  const guide = advise();
  const trained = (row: IndexRow) => !guide.untrained(row);
  const attack = (row: IndexRow) => {
    const [str, dex] = [
      modifier(fields, "Forza"),
      modifier(fields, "Destrezza"),
    ];
    return row.properties?.includes("F")
      ? Math.max(str, dex)
      : typeOf(row) === "R"
        ? dex
        : str;
  };
  const isWeapon = (row: IndexRow) =>
    !!row.weaponCategory && ["M", "R"].includes(typeOf(row) ?? "");
  const kitRows = (items: { name: string }[]) =>
    items.flatMap((item) => kitEntry(rows, item.name) ?? []);
  /** Armor class with the armor on, if the character can wear it. */
  async function protection(row: IndexRow) {
    const type = typeOf(row) ?? "";
    if (!["LA", "MA", "HA"].includes(type) || !trained(row)) return 0;
    const { ac, strength } = await read(row.entry);
    const dex = modifier(fields, "Destrezza");
    return Number(strength || 0) > Number(fields.Forza)
      ? 0
      : Number(ac) +
          (type === "LA" ? dex : type === "MA" ? Math.min(2, dex) : 0);
  }
  async function chooseKit(category: string) {
    const offered = kits(
      sources.find((s) => s.category === category)?.startingEquipment,
    );
    const found = offered
      .filter((kit) => kit.items.length)
      .map((kit) => ({
        ...kit,
        items: kit.items.map((item) => ({
          ...item,
          name: kitItem(item.name, category, tools().slots),
        })),
      }));
    const vague = found.find((kit) => kit.items.some((item) => !item.name));
    if (vague || !found.length)
      throw Error(
        "Dotazione non risolta · " +
          [category, cls.label, origin.label, fields.Strumenti].join(" · ") +
          " · " +
          offered.map((kit) => kit.id + " " + kit.label).join(" / "),
      );
    const rated = await Promise.all(
      found.map(async (kit) => {
        const content = kitRows(kit.items);
        const armor = await Promise.all(content.map(protection));
        const weapons = content.filter((r) => isWeapon(r) && trained(r));
        return {
          kit,
          value:
            Math.max(0, ...armor) + 2 * Math.max(-1, ...weapons.map(attack)),
        };
      }),
    );
    const top = Math.max(...rated.map((r) => r.value));
    return pick(rated.filter((r) => r.value === top)).kit;
  }
  const chosen = [await chooseKit("class"), await chooseKit("background")];
  fields["Dotazione classe"] = chosen[0].id;
  fields["Dotazione background"] = chosen[1].id;
  fields["Dotazione applicata"] = kitKey(fields, tools().slots);
  const taken = await outfit(
    fields,
    library,
    {
      items: chosen.flatMap((kit) => kit.items),
      copper: chosen[0].copper + chosen[1].copper,
    },
    rows,
    read,
  );
  ({ fields, library } = taken);
  const { items } = taken;

  // Ready to fight: armor on, shield up if a hand is free, weapon drawn.
  const owned = kitRows([...items.keys()].map((name) => ({ name })));
  let armor = 0;
  for (const row of owned) {
    const value = await protection(row);
    if (value > armor) {
      armor = value;
      fields["Armatura indossata"] = row.label;
    }
  }
  const shield =
    armor > 0 && owned.some((r) => typeOf(r) === "S" && trained(r));
  if (shield) fields.Scudo = "Sì";
  const weapons = owned.filter((r) => isWeapon(r) && trained(r));
  const power = (row: IndexRow) =>
    attack(row) * 2 + average(items.get(row.label)?.dice);
  const [held] = weapons
    .filter((r) => !shield || !r.properties?.includes("2H"))
    .sort((a, b) => power(b) - power(a));
  if (held) fields["Armi impugnate"] = held.label;
  if (options().style) {
    const suited = new Set<string>();
    const light = weapons.filter(
      (r) => typeOf(r) === "M" && r.properties?.includes("L"),
    );
    if (
      weapons.some((r) => typeOf(r) === "R") &&
      modifier(fields, "Destrezza") > modifier(fields, "Forza")
    )
      suited.add("Archery");
    if (light.length > 1) suited.add("Two-Weapon Fighting");
    if (held && typeOf(held) === "M")
      suited.add(
        held.properties?.includes("2H") ? "Great Weapon Fighting" : "Dueling",
      );
    await link(
      [
        pick(
          feats.filter((r) => suited.has(r.label) && options().feat(r, true)),
        ),
      ],
      true,
    );
  }
  const masteries = masteryCount(rule);
  if (masteries)
    fields["Maestrie nelle armi"] = [
      ...new Set(
        [
          ...(held ? [held] : []),
          ...weapons,
          ...shuffle(
            core.filter(
              (r) => r.category === "baseitem" && isWeapon(r) && trained(r),
            ),
          ),
        ].map((r) => r.label),
      ),
    ]
      .slice(0, masteries)
      .join(", ");

  // Magic. The guide knows which source has room for each spell.
  const casting =
    rule.magic && stats.indexOf(rule.magic) > 2
      ? rule.magic
      : stats
          .slice(3)
          .reduce((a, b) => (Number(fields[b]) > Number(fields[a]) ? b : a));
  const feature = [
    ...(checkMagic(fields, known, advise(), true).initiate
      ? ["Caratteristica del talento"]
      : []),
    ...(["Elfo", "Gnomo", "Tiefling"].includes(species)
      ? ["Caratteristica della specie"]
      : []),
  ];
  for (const name of feature) fields[name] = casting;
  if (!rule.magic && (feature.length || species === "Aasimar"))
    fields["Caratteristica magica"] = feature.length ? casting : "Carisma";
  const own = (row: IndexRow) =>
    !!row.classes?.some((name) => rule.names.includes(name));
  const spells = shuffle(
    rows.filter(
      (r) =>
        r.category === "spell" &&
        Number(r.level ?? 9) < 2 &&
        (r.source === "XPHB" || r.source === cls.source),
    ),
  );
  const attackSpell = spells.find(
    (r) => own(r) && attacks.has(spellKey(r.label)),
  );
  const first = [
    ...(attackSpell ? [attackSpell] : []),
    ...spells
      .filter((r) => own(r) && essentials.has(spellKey(r.label)))
      .slice(0, 2),
  ];
  for (const row of new Set([...first, ...spells])) {
    const key = spellKey(row.label);
    const now = advise();
    // It already comes with the class or with another source.
    if (known.has(key) || automaticMagic(fields, new Map(), now).has(key))
      continue;
    if (!now.canAdd(row)) continue;
    known.set(key, row);
    ({ fields, library } = importChoice(fields, library, row));
  }
  const { assigned } = advise();
  let prepared = 0;
  for (const [key, { label, level }] of known) {
    if (level !== 1 || assigned.get(key) !== "Classe") continue;
    if (prepared >= (rule.prepared ?? 0)) break;
    prepared++;
    const prefix = "Incantesimo preparato " + prepared + " · ";
    fields[prefix + "Nome"] = label;
    fields[prefix + "Livello"] = "1";
  }
  if (prepared) fields["Incantesimo preparato · righe"] = String(prepared);

  // Everything that follows from the choices.
  const derived = initialValues(fields, rule, background, race.label);
  fields = { ...derived, ...fields };
  if (resources[rule.names[0]])
    fields.Risorse = resources[rule.names[0]](fields);
  fields.PF = fields["PF massimi"];
  fields["PF temporanei"] = "0";
  fields["Magie concesse"] = [...advise().fixed]
    .map(([spell, source]) => spell + " (" + source + ")")
    .join(", ");
  const calculate = (item: Item) =>
    !advise().untrained({
      weaponCategory: item.martial ? "martial" : "simple",
      properties: item.properties,
    });
  fields = equipment(
    { ...fields, ...traits(species, fields) },
    items.values(),
    calculate,
  );
  Object.assign(
    fields,
    lore(
      species,
      lookup(backgrounds, origin.label)?.names[0] ?? "",
      fields.Taglia,
      pick,
      between,
    ),
  );
  return { fields, library, scores, sources, items, derived, extraBackground };
}
