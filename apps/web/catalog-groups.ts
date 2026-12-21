import kinds from "../../packages/domain/catalog-kinds.json";

type Category = keyof typeof kinds | "tool" | "armor" | "weapon";
const plural: Record<Category, string> = {
  tool: "Strumenti",
  armor: "Armature",
  weapon: "Armi",
  spell: "Incantesimi",
  monster: "Mostri",
  item: "Oggetti",
  background: "Background",
  feat: "Talenti",
  race: "Specie",
  baseitem: "Equipaggiamento",
  itemGroup: "Gruppi di oggetti",
  magicvariant: "Varianti magiche",
  itemMastery: "Padronanze",
  itemProperty: "Proprietà",
  condition: "Condizioni",
  disease: "Malattie",
  status: "Stati",
  action: "Azioni",
  variantrule: "Regole",
  reward: "Ricompense",
  optionalfeature: "Capacità opzionali",
  skill: "Abilità",
  language: "Lingue",
  object: "Oggetti ambientali",
  trap: "Trappole",
  hazard: "Pericoli",
  sense: "Sensi",
  facility: "Strutture",
  class: "Classi",
  subclass: "Sottoclassi",
  classFeature: "Capacità di classe",
  subclassFeature: "Capacità di sottoclasse",
  deck: "Mazzi",
  card: "Carte",
  deity: "Divinità",
  itemType: "Tipi di oggetto",
  itemEntry: "Regole degli oggetti",
  languageScript: "Alfabeti",
  individual: "Tesori individuali",
  hoard: "Tesori accumulati",
  gems: "Gemme",
  artObjects: "Oggetti d’arte",
  magicItems: "Tabelle degli oggetti magici",
  vehicle: "Veicoli",
  table: "Tabelle",
  tableGroup: "Gruppi di tabelle",
  legendaryGroup: "Gruppi leggendari",
  gallery: "Gallerie",
  encounter: "Incontri",
  charoption: "Opzioni del personaggio",
  chapter: "Capitoli",
  reference: "Riferimenti",
};
export function groupResults<T extends { category: string }>(
  rows: T[],
  counts?: Record<string, number>,
) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.category);
    if (group) group.push(row);
    else groups.set(row.category, [row]);
  }
  return [...groups]
    .map(([key, entries]) => ({
      key,
      entries,
      count: counts?.[key] ?? entries.length,
      title: Object.hasOwn(plural, key) ? plural[key as Category] : key,
    }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "it"));
}
