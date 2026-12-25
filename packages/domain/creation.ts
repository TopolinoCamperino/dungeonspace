import { adjustments, explain, proficiency, stats } from "./sheet";

export type Fields = Record<string, string>;
const [str, dex, con, int, wis, cha] = stats;
export const skills: Record<string, string> = {
  Atletica: str,
  Acrobazia: dex,
  Furtività: dex,
  "Rapidità di mano": dex,
  Arcano: int,
  Indagare: int,
  Natura: int,
  Religione: int,
  Storia: int,
  "Addestrare animali": wis,
  Intuizione: wis,
  Medicina: wis,
  Percezione: wis,
  Sopravvivenza: wis,
  Inganno: cha,
  Intimidire: cha,
  Intrattenere: cha,
  Persuasione: cha,
};
/** Chosen besides the common one. */
export const languages = [
  "Comune gestuale",
  "Draconico",
  "Elfico",
  "Gigante",
  "Gnomesco",
  "Goblin",
  "Halfling",
  "Nanico",
  "Orchesco",
];
type ClassRule = {
  names: string[];
  die: number;
  gold: number;
  choices: string[];
  saves: string[];
  array: number[];
  features: string;
  armor: string;
  weapons: string;
  magic?: string;
  spells?: string;
  cantrips?: number;
  prepared?: number;
  bookSize?: number;
  slots?: number;
};
const light = "Leggere",
  medium = "Leggere, medie, scudi",
  heavy = "Leggere, medie, pesanti, scudi";
const simple = "Semplici",
  martial = "Semplici e marziali";
export const classes: ClassRule[] = [
  {
    names: ["Artefice", "Artificer"],
    die: 8,
    gold: 150,
    choices: [
      "Arcano",
      "Storia",
      "Indagare",
      "Medicina",
      "Natura",
      "Percezione",
      "Rapidità di mano",
    ],
    saves: [con, int],
    array: [8, 14, 13, 15, 12, 10],
    features: "Incantesimi, Tinker's Magic",
    armor: medium,
    weapons: simple,
    magic: int,
    spells: "2 trucchetti e 2 incantesimi preparati",
    cantrips: 2,
    prepared: 2,
    slots: 2,
  },
  {
    names: ["Barbaro", "Barbarian"],
    die: 12,
    gold: 75,
    choices: [
      "Addestrare animali",
      "Atletica",
      "Intimidire",
      "Natura",
      "Percezione",
      "Sopravvivenza",
    ],
    saves: [str, con],
    array: [15, 13, 14, 10, 12, 8],
    features: "Ira (2 usi), Difesa senza armatura, Padronanza delle armi (2)",
    armor: medium,
    weapons: martial,
  },
  {
    names: ["Bardo", "Bard"],
    die: 8,
    gold: 90,
    choices: Object.keys(skills),
    saves: [dex, cha],
    array: [8, 14, 12, 13, 10, 15],
    features: "Ispirazione bardica (d6), Incantesimi",
    armor: light,
    weapons: simple,
    magic: cha,
    spells: "2 trucchetti e 4 incantesimi preparati",
    cantrips: 2,
    prepared: 4,
    slots: 2,
  },
  {
    names: ["Chierico", "Cleric"],
    die: 8,
    gold: 110,
    choices: ["Storia", "Intuizione", "Medicina", "Persuasione", "Religione"],
    saves: [wis, cha],
    array: [14, 8, 13, 10, 15, 12],
    features: "Incantesimi, Ordine divino",
    armor: medium,
    weapons: simple,
    magic: wis,
    spells: "3 trucchetti e 4 incantesimi preparati",
    cantrips: 3,
    prepared: 4,
    slots: 2,
  },
  {
    names: ["Druido", "Druid"],
    die: 8,
    gold: 50,
    choices: [
      "Arcano",
      "Addestrare animali",
      "Intuizione",
      "Medicina",
      "Natura",
      "Percezione",
      "Religione",
      "Sopravvivenza",
    ],
    saves: [int, wis],
    array: [8, 12, 14, 13, 15, 10],
    features: "Incantesimi, Druidico, Ordine primordiale",
    armor: "Leggere, scudi",
    weapons: simple,
    magic: wis,
    spells: "2 trucchetti e 4 incantesimi preparati",
    cantrips: 2,
    prepared: 4,
    slots: 2,
  },
  {
    names: ["Guerriero", "Fighter"],
    die: 10,
    gold: 155,
    choices: [
      "Acrobazia",
      "Addestrare animali",
      "Atletica",
      "Storia",
      "Intuizione",
      "Intimidire",
      "Persuasione",
      "Percezione",
      "Sopravvivenza",
    ],
    saves: [str, con],
    array: [15, 14, 13, 8, 10, 12],
    features:
      "Stile di combattimento, Recuperare energie (2 usi), Padronanza delle armi (3)",
    armor: heavy,
    weapons: martial,
  },
  {
    names: ["Monaco", "Monk"],
    die: 8,
    gold: 50,
    choices: [
      "Acrobazia",
      "Atletica",
      "Storia",
      "Intuizione",
      "Religione",
      "Furtività",
    ],
    saves: [str, dex],
    array: [12, 15, 13, 10, 14, 8],
    features: "Arti marziali (d6), Difesa senza armatura",
    armor: "Nessuna",
    weapons: "Semplici e marziali leggere da mischia",
  },
  {
    names: ["Paladino", "Paladin"],
    die: 10,
    gold: 150,
    choices: [
      "Atletica",
      "Intuizione",
      "Intimidire",
      "Medicina",
      "Persuasione",
      "Religione",
    ],
    saves: [wis, cha],
    array: [15, 10, 13, 8, 12, 14],
    features:
      "Imposizione delle mani (5 PF), Incantesimi, Padronanza delle armi (2)",
    armor: heavy,
    weapons: martial,
    magic: cha,
    spells: "2 incantesimi preparati",
    cantrips: 0,
    prepared: 2,
    slots: 2,
  },
  {
    names: ["Ranger"],
    die: 10,
    gold: 150,
    choices: [
      "Addestrare animali",
      "Atletica",
      "Intuizione",
      "Indagare",
      "Natura",
      "Percezione",
      "Furtività",
      "Sopravvivenza",
    ],
    saves: [str, dex],
    array: [12, 15, 13, 8, 14, 10],
    features: "Incantesimi, Nemico prescelto, Padronanza delle armi (2)",
    armor: medium,
    weapons: martial,
    magic: wis,
    spells: "2 incantesimi preparati e Marchio del cacciatore",
    cantrips: 0,
    prepared: 2,
    slots: 2,
  },
  {
    names: ["Ladro", "Rogue"],
    die: 8,
    gold: 100,
    choices: [
      "Acrobazia",
      "Atletica",
      "Inganno",
      "Intuizione",
      "Intimidire",
      "Indagare",
      "Percezione",
      "Persuasione",
      "Rapidità di mano",
      "Furtività",
    ],
    saves: [dex, int],
    array: [12, 15, 13, 14, 10, 8],
    features:
      "Maestria (2 abilità), Attacco furtivo (1d6), Gergo ladresco, Padronanza delle armi (2)",
    armor: light,
    weapons: "Semplici e marziali accurate o leggere",
  },
  {
    names: ["Stregone", "Sorcerer"],
    die: 6,
    gold: 50,
    choices: [
      "Arcano",
      "Inganno",
      "Intuizione",
      "Intimidire",
      "Persuasione",
      "Religione",
    ],
    saves: [con, cha],
    array: [10, 13, 14, 8, 12, 15],
    features: "Incantesimi, Stregoneria innata (2 usi)",
    armor: "Nessuna",
    weapons: simple,
    magic: cha,
    spells: "4 trucchetti e 2 incantesimi preparati",
    cantrips: 4,
    prepared: 2,
    slots: 2,
  },
  {
    names: ["Warlock"],
    die: 8,
    gold: 100,
    choices: [
      "Arcano",
      "Inganno",
      "Storia",
      "Intimidire",
      "Indagare",
      "Natura",
      "Religione",
    ],
    saves: [wis, cha],
    array: [8, 14, 13, 12, 10, 15],
    features: "Invocazione occulta, Magia del patto",
    armor: light,
    weapons: simple,
    magic: cha,
    spells: "2 trucchetti e 2 incantesimi preparati",
    cantrips: 2,
    prepared: 2,
    slots: 1,
  },
  {
    names: ["Mago", "Wizard"],
    die: 6,
    gold: 55,
    choices: [
      "Arcano",
      "Storia",
      "Intuizione",
      "Indagare",
      "Medicina",
      "Natura",
      "Religione",
    ],
    saves: [int, wis],
    array: [8, 12, 13, 15, 14, 10],
    features: "Incantesimi, Rituale esperto, Recupero arcano",
    armor: "Nessuna",
    weapons: simple,
    magic: int,
    spells: "3 trucchetti, 6 incantesimi nel libro, di cui 4 preparati",
    cantrips: 3,
    prepared: 4,
    bookSize: 6,
    slots: 2,
  },
];
export const backgrounds = [
  {
    names: ["Artigiano", "Artisan"],
    stats: [str, dex, int],
    skills: ["Indagare", "Persuasione"],
    feat: "Artigiano",
    tool: "Strumenti da artigiano a scelta",
  },
  {
    names: ["Ciarlatano", "Charlatan"],
    stats: [dex, con, cha],
    skills: ["Inganno", "Rapidità di mano"],
    feat: "Abile",
    tool: "Arnesi da falsario",
  },
  {
    names: ["Intrattenitore", "Entertainer"],
    stats: [str, dex, cha],
    skills: ["Acrobazia", "Intrattenere"],
    feat: "Musicista",
    tool: "Strumento musicale a scelta",
  },
  {
    names: ["Contadino", "Farmer", "Agricoltore"],
    stats: [str, con, wis],
    skills: ["Addestrare animali", "Natura"],
    feat: "Robusto",
    tool: "Strumenti da carpentiere",
  },
  {
    names: ["Guardia", "Guard"],
    stats: [str, int, wis],
    skills: ["Atletica", "Percezione"],
    feat: "Allerta",
    tool: "Set da gioco a scelta",
  },
  {
    names: ["Eremita", "Hermit"],
    stats: [con, wis, cha],
    skills: ["Medicina", "Religione"],
    feat: "Guaritore",
    tool: "Borsa da erborista",
  },
  {
    names: ["Mercante", "Merchant"],
    stats: [con, int, cha],
    skills: ["Addestrare animali", "Persuasione"],
    feat: "Fortunato",
    tool: "Strumenti da navigatore",
  },
  {
    names: ["Nobile", "Noble"],
    stats: [str, int, cha],
    skills: ["Storia", "Persuasione"],
    feat: "Abile",
    tool: "Set da gioco a scelta",
  },
  {
    names: ["Marinaio", "Sailor"],
    stats: [str, dex, wis],
    skills: ["Acrobazia", "Percezione"],
    feat: "Lottatore da taverna",
    tool: "Strumenti da navigatore",
  },
  {
    names: ["Scriba", "Scribe"],
    stats: [dex, int, wis],
    skills: ["Indagare", "Percezione"],
    feat: "Abile",
    tool: "Scorte da calligrafo",
  },
  {
    names: ["Viandante", "Wayfarer", "Vagabondo"],
    stats: [dex, wis, cha],
    skills: ["Intuizione", "Furtività"],
    feat: "Fortunato",
    tool: "Arnesi da scasso",
  },

  {
    names: ["Accolito", "Acolyte"],
    stats: [int, wis, cha],
    skills: ["Intuizione", "Religione"],
    feat: "Iniziato alla magia (chierico)",
    tool: "Scorte da calligrafo",
  },
  {
    names: ["Criminale", "Criminal"],
    stats: [dex, con, int],
    skills: ["Rapidità di mano", "Furtività"],
    feat: "Allerta",
    tool: "Arnesi da scasso",
  },
  {
    names: ["Sapiente", "Sage", "Saggio"],
    stats: [con, int, wis],
    skills: ["Arcano", "Storia"],
    feat: "Iniziato alla magia (mago)",
    tool: "Scorte da calligrafo",
  },
  {
    names: ["Soldato", "Soldier"],
    stats: [str, dex, con],
    skills: ["Atletica", "Intimidire"],
    feat: "Attaccante selvaggio",
    tool: "Set da gioco a scelta",
  },
  {
    names: ["Guida", "Guide"],
    stats: [dex, con, wis],
    skills: ["Furtività", "Sopravvivenza"],
    feat: "Iniziato alla magia (druido)",
    tool: "Strumenti da cartografo",
  },
];
export const speciesRules = [
  {
    names: ["Aasimar"],
    traits:
      "Scurovisione, resistenza celestiale, mani guaritrici, trucchetto Luce",
  },
  {
    names: ["Dragonide", "Dragonborn"],
    traits:
      "Ascendenza draconica a scelta, soffio, resistenza al danno dell’ascendenza, scurovisione",
  },
  {
    names: ["Nano", "Dwarf"],
    traits:
      "Scurovisione, resistenza nanica, robustezza nanica, affinità con la pietra",
  },
  {
    names: ["Elfo", "Elf"],
    traits:
      "Scurovisione, stirpe elfica a scelta, retaggio fatato, sensi acuti (Intuizione, Percezione o Sopravvivenza), trance",
  },
  {
    names: ["Gnomo", "Gnome"],
    traits:
      "Scurovisione, astuzia gnomesca, stirpe delle foreste o delle rocce",
  },
  {
    names: ["Goliath"],
    traits: "Ascendenza dei giganti a scelta, corporatura possente",
  },
  {
    names: ["Halfling"],
    traits: "Coraggio, agilità halfling, fortuna, furtività naturale",
  },
  {
    names: ["Umano", "Human"],
    traits:
      "Intraprendenza, un’abilità e un talento di origine aggiuntivi a scelta",
  },
  {
    names: ["Orco", "Orc"],
    traits: "Scarica di adrenalina, scurovisione, tenacia implacabile",
  },
  {
    names: ["Tiefling"],
    traits: "Scurovisione, eredità immonda a scelta, presenza ultraterrena",
  },
];
export function lookup<T extends { names: string[] }>(
  rules: T[],
  name: string,
) {
  return rules.find((rule) =>
    rule.names.some((n) => n.toLowerCase() === name?.trim().toLowerCase()),
  );
}
export function startingScores(rule: ClassRule, bonuses: string[] = []) {
  return Object.fromEntries(
    stats.map((name, i) => [
      name,
      String(rule.array[i] + bonuses.filter((stat) => stat === name).length),
    ]),
  );
}
export const saveKey = (stat: string) => "TS " + stat;
export const rankKey = (name: string) => "Competenza · " + name;
export function modifier(f: Fields, stat: string) {
  const score = Number(f[stat]);
  return Number.isInteger(score) && score >= 1 && score <= 30
    ? explain(score, adjustments(f["mod-v1/" + stat] ?? "") ?? []).total
    : 0;
}
export function classSkillCount(rule?: ClassRule) {
  return rule?.names[0]==="Ladro"?4:["Bardo","Ranger"].includes(rule?.names[0]??"")?3:2;
}
/** Weapon masteries at level 1. */
export function masteryCount(rule?: ClassRule) {
  const count: Record<string, number> = {
    Guerriero: 3,
    Barbaro: 2,
    Ladro: 2,
    Paladino: 2,
    Ranger: 2,
  };
  return count[rule?.names[0] ?? ""] ?? 0;
}
export function training(f: Fields) {
  const level = Number(f.Livello);
  return Number(
    f["Bonus di competenza"] ||
      (Number.isInteger(level) && level >= 1 && level <= 20
        ? proficiency(level)
        : 2),
  );
}
export function checkBonus(f: Fields, name: string, stat: string) {
  const cls=lookup(classes,f.Classe)?.names[0];
  const orderSkill=cls==="Druido"&&f.Ordine==="Magician"?"Natura":cls==="Chierico"&&f.Ordine==="Thaumaturge"?"Religione":undefined;
  const orderBonus=orderSkill && (name==="Arcano"||name===orderSkill)?Math.max(1,modifier(f,"Saggezza")):0;
  return Number(
    f["Bonus · " + name] ||
      modifier(f, stat) + Number(f[rankKey(name)] || 0) * training(f) + orderBonus,
  );
}
export function calculated(f: Fields): Fields {
  const magic = f["Caratteristica magica"];
  const mod = Number(f["Modificatore magico"] || modifier(f, magic));
  const attack = mod + training(f);
  return {
    "Percezione passiva": String(10 + checkBonus(f, "Percezione", wis)),
    ...(magic
      ? {
          "Modificatore magico": String(mod),
          "CD incantesimi": String(8 + attack),
          "Attacco magico": String(attack),
        }
      : {}),
  };
}
export function initialValues(
  f: Fields,
  rule?: ClassRule,
  background?: (typeof backgrounds)[number],
  species = "",
): Fields {
  const dwarf = /^(dwarf|nano)$/i.test(species.trim());
  const feats=[f.Talento||background?.feat||"",...(f["Talenti aggiuntivi"]||"").split("\n")];
  const tough=feats.some(name=>/^(tough|robusto)$/i.test(name));
  const defaults: Fields = {
    "Punti esperienza": "0",
    "Dadi vita massimi": "1",
    "Dadi vita spesi": "0",
    "Successi contro morte": "0",
    "Fallimenti contro morte": "0",
    Linguaggi: "Comune",
    Taglia: /^(gnome|gnomo|halfling)$/i.test(species) ? "Piccola" : "Media",
    Velocità: /^(goliath)$/i.test(species)||(/^(elf|elfo)$/i.test(species)&&f["Opzione · Elf"]==="Wood Elf") ? "35" : "30",
  };
  const ancestry = lookup(speciesRules, species);
  if (ancestry) defaults["Tratti della specie"] = ancestry.traits;
  if (ancestry?.names[0] === "Umano") defaults["Ispirazione eroica"] = "Sì";
  if (rule) {
    Object.assign(defaults, {
      "Dado vita": "d" + rule.die,
      "Capacità di classe": rule.features,
      "Addestramento armature": rule.armor,
      "Competenza armi": rule.weapons,
    });
    const protector=rule.names[0]==="Chierico"&&f.Ordine==="Protector";
    const warden=rule.names[0]==="Druido"&&f.Ordine==="Warden";
    if(protector||warden){
      defaults["Addestramento armature"]=protector?heavy:medium;
      defaults["Competenza armi"]=martial;
    }
    for (const stat of rule.saves) defaults[rankKey(saveKey(stat))] = "1";
    if (rule.magic) {
      defaults["Caratteristica magica"] = rule.magic;
      defaults["Slot 1 totali"] = String(rule.slots);
      defaults["Slot 1 spesi"] = "0";
    }
  }
  if (rule?.names[0] === "Artefice")
    defaults.Strumenti =
      "Arnesi da scasso, strumenti da inventore e uno strumento da artigiano a scelta";
  if (rule?.names[0] === "Ladro") defaults.Strumenti = "Arnesi da scasso";
  if (rule?.names[0] === "Bardo")
    defaults.Strumenti = "Tre strumenti musicali a scelta";
  if (rule?.names[0] === "Monaco")
    defaults.Strumenti = "Uno strumento musicale o da artigiano a scelta";
  if (rule?.names[0] === "Druido") defaults.Strumenti = "Borsa da erborista";
  if (background) {
    if (!f.Talento) defaults.Talento = background.feat;
    defaults.Strumenti = [
      ...new Set([defaults.Strumenti, background.tool].filter(Boolean)),
    ].join(", ");
    for (const skill of background.skills) defaults[rankKey(skill)] = "1";
  }
  const extra =
    rule?.names[0] === "Barbaro"
      ? modifier(f, con)
      : rule?.names[0] === "Monaco"
        ? modifier(f, wis)
        : 0;
  defaults.CA = String(10 + modifier(f, dex) + extra);
  if (rule)
    defaults["PF massimi"] = String(
      rule.die + modifier(f, con) + Number(dwarf) + (tough ? 2 : 0),
    );
  defaults.Iniziativa = String(
    modifier(f, dex) +
      (feats.some(name=>/^(alert|allerta)$/i.test(name)) ? 2 : 0),
  );
  return defaults;
}
