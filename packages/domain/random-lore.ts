import type { Fields } from "./creation";

type People = {
  names: string[];
  surnames: string[];
  age: [number, number];
  /** Height in cm and weight in kg, for each size of the species. */
  build: Record<string, [number, number, number, number]>;
  eyes: string[];
  skin: string[];
  hair: string[];
  language?: string;
};
const natural = {
  eyes: ["castani", "verdi", "grigi", "azzurri", "nocciola"],
  skin: ["chiara", "olivastra", "ambrata", "bruna", "scura"],
  hair: ["neri", "castani", "ramati", "biondi", "grigi", "rasati"],
};
const medium: [number, number, number, number] = [155, 190, 55, 95];
const small: [number, number, number, number] = [90, 118, 16, 27];

export const peoples: Record<string, People> = {
  Aasimar: {
    names: ["Ariel", "Celian", "Ilmari", "Nuriel", "Seren", "Talien"],
    surnames: ["Albachiara", "dell’Aurora", "Lumen", "Votoantico"],
    age: [18, 90],
    build: { Media: medium, Piccola: small },
    eyes: ["dorati", "argentei", "bianchi e luminosi"],
    skin: natural.skin,
    hair: ["argentei", "dorati", "neri", "bianchi"],
  },
  Dragonide: {
    names: ["Arjhan", "Balasar", "Kava", "Medrash", "Sora", "Torinn"],
    surnames: ["Clethtin", "Daardendrian", "Kerrhylon", "Myastan"],
    age: [15, 60],
    build: { Media: [180, 205, 100, 145] },
    eyes: ["rossi", "dorati", "verdi", "ambrati"],
    skin: [],
    hair: ["assenti, con una cresta di corna"],
    language: "Draconico",
  },
  Nano: {
    names: ["Bardryn", "Dagna", "Eldeth", "Harbek", "Kilvar", "Thora"],
    surnames: ["Ferrobraccio", "Martelgrigio", "Pietrachiara", "Scudorosso"],
    age: [50, 220],
    build: { Media: [125, 150, 60, 90] },
    ...natural,
    language: "Nanico",
  },
  Elfo: {
    names: ["Aelar", "Caelynn", "Ivelios", "Miriel", "Quelenna", "Thamior"],
    surnames: ["Fogliadargento", "Lunastella", "Rivachiara", "Ventosereno"],
    age: [100, 450],
    build: { Media: [155, 185, 45, 75] },
    eyes: ["verdi", "ambrati", "violetti", "azzurri"],
    skin: ["chiara", "ramata", "bronzea", "grigio perla"],
    hair: ["neri", "argentei", "ramati", "biondi"],
    language: "Elfico",
  },
  Gnomo: {
    names: ["Bimpnottin", "Fonkin", "Nissa", "Orryn", "Roywyn", "Zook"],
    surnames: ["Cavarocce", "Girarrosto", "Lucciolino", "Rametorto"],
    age: [30, 250],
    build: { Piccola: small },
    ...natural,
    language: "Gnomesco",
  },
  Goliath: {
    names: ["Aukan", "Gae-Al", "Ilikan", "Keothi", "Manneo", "Vaunea"],
    surnames: ["Cacciatempeste", "Passolungo", "Spezzaroccia", "Vettalta"],
    age: [16, 65],
    build: { Media: [210, 240, 125, 160] },
    eyes: ["grigi", "azzurri", "verdi"],
    skin: ["grigia con segni scuri", "ardesia", "bruna con segni chiari"],
    hair: ["rasati", "neri", "grigi"],
    language: "Gigante",
  },
  Halfling: {
    names: ["Andry", "Cora", "Lidda", "Milo", "Perrin", "Wellby"],
    surnames: ["Boccadirovo", "Collinverde", "Piedelesto", "Tazzadoro"],
    age: [20, 110],
    build: { Piccola: small },
    ...natural,
    language: "Halfling",
  },
  Umano: {
    names: ["Adris", "Brena", "Corvin", "Elia", "Maren", "Tobren"],
    surnames: ["Acquascura", "Montecorvo", "Selvagrigia", "Torrebruna"],
    age: [18, 60],
    build: { Media: medium, Piccola: [115, 121, 30, 42] },
    ...natural,
  },
  Orco: {
    names: ["Baggi", "Dench", "Holg", "Kansif", "Ovak", "Shautha"],
    surnames: ["Artiglionero", "Lungacaccia", "Occhiovigile", "Zannarotta"],
    age: [15, 55],
    build: { Media: [180, 210, 90, 135] },
    eyes: ["rossi", "ambrati", "grigi"],
    skin: ["grigia", "verde oliva", "verde scuro"],
    hair: ["neri", "castani", "rasati"],
    language: "Orchesco",
  },
  Tiefling: {
    names: ["Akmenos", "Damakos", "Kallista", "Mordai", "Nemeia", "Rieta"],
    surnames: ["Bracefredda", "Cenere", "Notturno", "Senzapatto"],
    age: [18, 80],
    build: { Media: medium, Piccola: small },
    eyes: ["rossi", "dorati", "neri", "argentei"],
    skin: ["rossa", "violacea", "olivastra", "bruna"],
    hair: ["neri", "rosso scuro", "blu notte", "viola"],
  },
};

const alignments = [
  "Legale buono",
  "Neutrale buono",
  "Caotico buono",
  "Legale neutrale",
  "Neutrale",
  "Caotico neutrale",
];
/** What came before the adventure, by the Italian name of the background. */
const pasts: Record<string, string> = {
  Accolito:
    "Ha servito per anni in un tempio, fra riti, testi sacri e richieste dei fedeli.",
  Artigiano:
    "Ha imparato il mestiere in bottega e riconosce a colpo d’occhio un oggetto ben fatto.",
  Ciarlatano:
    "Ha vissuto di nomi falsi e merci miracolose, sempre un passo avanti ai creditori.",
  Criminale:
    "Ha imparato a sopravvivere nei vicoli, tra serrature da aprire e debiti da saldare.",
  Intrattenitore:
    "Ha girato fiere e taverne guadagnandosi da vivere davanti al pubblico.",
  Contadino:
    "Ha lavorato la terra fin dall’infanzia, imparando la pazienza dalle stagioni.",
  Guardia:
    "Ha passato lunghe notti sulle mura, con una lanterna in mano e gli occhi sulla strada.",
  Guida:
    "Ha vissuto lontano dalle città e accompagnato viaggiatori dove le mappe finiscono.",
  Eremita: "Ha trascorso anni in solitudine, in cerca di una risposta.",
  Mercante:
    "Ha seguito carovane e mercati, dove ogni strada porta a un affare o a un guaio.",
  Nobile:
    "Viene da una famiglia di rango, fra lezioni, ricevimenti e aspettative pesanti.",
  Sapiente:
    "Ha passato la giovinezza fra biblioteche e manoscritti, a inseguire una domanda.",
  Marinaio:
    "Ha solcato il mare per anni e porta ancora nelle ossa il ritmo delle onde.",
  Scriba:
    "Ha copiato documenti e registri finché uno di essi non ha rivelato troppo.",
  Soldato:
    "Ha marciato con un esercito e conosce la disciplina, la fame e la paura.",
  Viandante:
    "Ha imparato per strada a cavarsela e a fidarsi di pochi amici veri.",
};
const turns = [
  "Una lettera senza firma ha cambiato tutto.",
  "Poi una persona cara è scomparsa senza lasciare tracce.",
  "Un sogno ricorrente indica un luogo che non ha mai visto.",
  "Un incendio ha cancellato quella vita in una notte.",
  "Un debito d’onore ha imposto la partenza.",
  "La scoperta di un antico simbolo ha acceso la sua curiosità.",
];
const tables = {
  Personalità: [
    "Parla poco e osserva molto.",
    "Affronta il pericolo con una battuta.",
    "Fa domande anche quando sarebbe meglio tacere.",
    "Mantiene la calma quando tutti la perdono.",
    "Non riesce a ignorare una richiesta di aiuto.",
    "Prepara un piano, poi un secondo piano.",
    "Si fida dell’istinto più che dei consigli.",
    "Tratta chiunque allo stesso modo, re o mendicante.",
  ],
  Ideali: [
    "Conoscenza. Ogni segreto merita di essere capito.",
    "Giustizia. Nessuno è al di sopra delle proprie azioni.",
    "Libertà. Le catene vanno spezzate, tutte.",
    "Lealtà. Chi viaggia insieme torna insieme.",
    "Compassione. La forza serve a proteggere.",
    "Gloria. Il suo nome sarà ricordato.",
  ],
  Legami: [
    "Porta con sé un oggetto di famiglia e non lo venderebbe mai.",
    "Deve la vita a qualcuno che non ha ancora potuto ringraziare.",
    "Ha promesso di tornare a casa con una risposta.",
    "Cerca la persona che ha tradito la sua fiducia.",
    "Protegge un luogo che pochi conoscono.",
    "Scrive ogni mese alla propria famiglia.",
  ],
  Difetti: [
    "Non sa rifiutare una sfida.",
    "Mente per abitudine, anche senza motivo.",
    "Conserva rancore molto a lungo.",
    "Ha paura del buio e non lo ammette.",
    "Spende le monete appena le guadagna.",
    "Crede di avere sempre ragione.",
  ],
};
const marks = [
  "Una cicatrice sottile attraversa la mano sinistra.",
  "Indossa un mantello rattoppato molte volte.",
  "Ha uno sguardo attento e un passo silenzioso.",
  "Porta un piccolo ciondolo di osso al collo.",
  "Ha una voce bassa che costringe ad ascoltare.",
  "Sorride di rado, ma con sincerità.",
];

/** Name, look and story. None of them changes a rule. */
export function lore(
  species: string,
  background: string,
  size: string,
  pick: <T>(list: readonly T[]) => T,
  between: (min: number, max: number) => number,
): Fields {
  const people = peoples[species] ?? peoples.Umano;
  const [short, tall, light, heavy] =
    people.build[size] ?? Object.values(people.build)[0];
  // Taller characters also weigh more.
  const height = between(short, tall);
  const share = (height - short) / (tall - short);
  return {
    Nome: pick(people.names) + " " + pick(people.surnames),
    Allineamento: pick(alignments),
    Età: String(between(...people.age)),
    "Altezza (cm)": String(height),
    "Peso (kg)": String(Math.round(light + (heavy - light) * share)),
    Occhi: pick(people.eyes),
    ...(people.skin.length ? { Pelle: pick(people.skin) } : {}),
    Capelli: pick(people.hair),
    Aspetto: pick(marks),
    "Storia personale": [pasts[background], pick(turns)]
      .filter(Boolean)
      .join(" "),
    ...Object.fromEntries(
      Object.entries(tables).map(([name, list]) => [name, pick(list)]),
    ),
  };
}
