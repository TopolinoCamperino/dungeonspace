export const manuals: Record<string, string> = {
  AU: "Arcana Unleashed",
  RHW: "Ravenloft: The Horrors Within",
  EFA: "Eberron: Forge of the Artificer",
  FRHoF: "Forgotten Realms: Heroes of Faerûn",
  FRAiF: "Forgotten Realms: Adventures in Faerûn",
  AUD: "Arcana Unleashed: Deadfall",
  DrDe: "Dragon Delves",
  VEoR: "Vecna: Eve of Ruin",
  IDRotF: "Icewind Dale: Rime of the Frostmaiden",
  XPHB: "Player’s Handbook",
  XDMG: "Dungeon Master’s Guide",
  XMM: "Monster Manual",
};

/** Always part of a campaign: the game needs them. */
export const core = ["XPHB", "XDMG", "XMM"];

/** Those the master chooses, one campaign at a time. */
export const optional = [
  {
    title: "Ambientazioni e regole",
    books: ["AU", "EFA", "FRHoF", "FRAiF", "RHW"],
  },
  { title: "Avventure", books: ["AUD", "DrDe", "IDRotF", "VEoR"] },
];

/** The manuals of a campaign. Null means that nobody ever chose: all of them. */
export type Books = string[] | null;

/** Dragon Delves is one manual made of ten sources, such as DrDe-SD. */
export const bookOf = (source: string) => source.split("-")[0];

export const included = (source: string, books: Books) =>
  !books || books.includes(bookOf(source));

/** What only a master looks up: a player finds neither creatures nor plots. */
const secretBooks = ["XDMG", "XMM", "AUD", "DrDe", "IDRotF", "VEoR", "FRAiF"];
const secretKinds = [
  "monster",
  "legendaryGroup",
  "trap",
  "hazard",
  "object",
  "vehicle",
  "encounter",
  "individual",
  "hoard",
  "gems",
  "artObjects",
  "magicItems",
  "gallery",
  "chapter",
];
export const forPlayers = (row: { source: string; category: string }) =>
  !secretBooks.includes(bookOf(row.source)) &&
  !secretKinds.includes(row.category);
