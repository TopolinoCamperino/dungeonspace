import type { Detail, Value } from "./catalog-detail";

type Fields = Record<string, Value>;
const object = (v: Value): Fields =>
  v && typeof v === "object" && !Array.isArray(v) ? v : {};
const list = (v: Value) => (Array.isArray(v) ? v : []);
const sizes: Record<string, string> = {
  T: "Minuscola",
  S: "Piccola",
  M: "Media",
  L: "Grande",
  H: "Enorme",
  G: "Mastodontica",
};
const alignment: Record<string, string> = {
  N: "neutrale",
  G: "buono",
  E: "malvagio",
  L: "legale",
  C: "caotico",
  U: "senza allineamento",
};
const damage: Record<string, string> = {
  A: "acid",
  B: "bludgeoning",
  C: "cold",
  F: "fire",
  O: "force",
  L: "lightning",
  N: "necrotic",
  P: "piercing",
  I: "poison",
  Y: "psychic",
  R: "radiant",
  S: "slashing",
  T: "thunder",
};
const ability: Record<string, string> = {
  str: "FOR",
  dex: "DES",
  con: "COS",
  int: "INT",
  wis: "SAG",
  cha: "CAR",
};
function words(v: Value): string {
  if (Array.isArray(v)) return v.map(words).filter(Boolean).join(", ");
  if (v && typeof v === "object")
    return words(
      v.special ??
        v.name ??
        v.entry ??
        v.type ??
        v.exact ??
        v.uid ??
        v.item ??
        v.immune ??
        v.resist ??
        v.conditionImmune ??
        v.vulnerable,
    );
  if (typeof v === "string") return v.includes("{") ? v : v.split("|")[0];
  return typeof v === "number" ? String(v) : "";
}
function pairs(v: Value) {
  return Object.entries(object(v))
    .map(([key, n]) => [ability[key] ?? key, words(n)].join(" "))
    .join(", ");
}
function prerequisite(v: Value) {
  return list(v)
    .map(object)
    .map((p) =>
      [
        p.level && "Livello " + words(p.level),
        ...list(p.ability).map(pairs),
        words(p.feature),
        words(p.otherSummary),
        p.spellcasting2020 && "Incantesimi o Magia del Patto",
        ...list(p.proficiency).map(pairs),
        words(p.spellcastingFocus),
      ]
        .filter(Boolean)
        .join(", "),
    )
    .join(" / ");
}
function speed(v: Value) {
  if (typeof v === "number") return v + " ft";
  return Object.entries(object(v))
    .flatMap(([mode, n]) => {
      const distance = object(n).number ?? n;
      if (typeof distance !== "number") return [];
      return [mode + " " + distance + " ft " + words(object(n).condition)];
    })
    .join(", ");
}
function treasure(v: Value) {
  const rows = list(v).map((value, i) => {
    if (typeof value === "string") return [i + 1, value];
    const r = object(value);
    const options = Object.values(object(r.choose))
      .map((option) => words(object(option).rarity ?? option))
      .join(", ");
    const magic = list(r.magicItems)
      .map(object)
      .map((m) => words(m.amount) + " oggetti magici per livello")
      .join(", ");
    return [
      r.min === r.max ? r.min : r.min + "–" + r.max,
      r.item || options || pairs(r.coins) || magic,
    ];
  });
  return { colLabels: ["Tiro", "Risultato"], rows };
}

export function presentation({ record: r, category: k, links }: Detail) {
  const facts: Record<string, string> = {};
  const sections: [string, Value][] = [];
  const add = (name: string, value: Value) => {
    const text = words(value);
    if (text && text !== "none") facts[name] = text;
  };
  const section = (name: string, v: Value) => {
    if (v && (!Array.isArray(v) || v.length)) sections.push([name, v]);
  };
  const code = (kind: string, v: Value) => {
    const [key, src] = String(v).split("|");
    return (
      links.find(
        (x) =>
          x.category === kind && x.code === key && (!src || src === x.source),
      )?.label ?? key
    );
  };
  if (k === "class") {
    const prof = object(r.startingProficiencies);
    add("Armi", prof.weapons);
    add("Armature", prof.armor);
    add("Strumenti", prof.tools);
    add(
      "Abilità",
      list(prof.skills)
        .map(object)
        .map((s) => {
          const choice = object(s.choose);
          return s.any
            ? s.any + " a scelta"
            : choice.count + " tra " + words(choice.from);
        }),
    );
  }
  if (k === "action")
    add(
      "Tempo",
      list(r.time).map((t) =>
        typeof t === "string"
          ? t
          : words(object(t).number) + " " + words(object(t).unit),
      ),
    );
  if (["monster", "object", "vehicle", "race"].includes(k)) {
    add(
      "Taglia",
      list(r.size).map((s) => sizes[String(s)]),
    );
    add("Tipo", r.type ?? r.creatureTypes);
    add(
      "Allineamento",
      list(r.alignment)
        .map((s) => alignment[String(s)])
        .join(" "),
    );
    add("GS", object(r.cr).cr ?? r.cr);
    add("CA", Array.isArray(r.ac) ? r.ac.map((v) => object(v).ac ?? v) : r.ac);
    const hp = object(r.hp);
    add("PF", hp.average ? hp.average + " (" + hp.formula + ")" : r.hp);
    add("Velocità", speed(r.speed));
    if (k === "monster") {
      add(
        "Caratteristiche",
        Object.entries(ability)
          .map(([key, name]) => {
            const score = Number(r[key]),
              mod = Math.floor((score - 10) / 2);
            return (
              name + " " + score + " (" + (mod >= 0 ? "+" : "") + mod + ")"
            );
          })
          .join(" · "),
      );
      add("Tiri salvezza", pairs(r.save));
      add("Abilità", pairs(r.skill));
      add("Percezione passiva", r.passive);
      add("Sensi", r.senses);
      add("Lingue", r.languages);
      add("Ambiente", r.environment);
      add("Equipaggiamento", r.gear);
    }
    add("Scurovisione", r.darkvision && r.darkvision + " ft");
    add("Resistenze", r.resist);
    add("Immunità", r.immune);
    add("Immunità alle condizioni", r.conditionImmune);
    add("Vulnerabilità", r.vulnerable);
    add("Equipaggio", r.capCrew);
    add("Passeggeri", r.capPassenger);
    add("Terreno", r.terrain);
    section("Tratti", r.trait);
    section("Incantesimi", r.spellcasting);
    section("Azioni", r.action ?? r.actionEntries);
    section("Azioni bonus", r.bonus);
    section("Reazioni", r.reaction);
    section("Azioni leggendarie", r.legendary);
    if (r.legendaryGroup)
      section(
        "Effetti regionali",
        "{@legendaryGroup " +
          words(r.legendaryGroup) +
          "|" +
          object(r.legendaryGroup).source +
          "}",
      );
  }
  if (["item", "baseitem", "magicvariant", "itemGroup"].includes(k)) {
    const item = { ...r, ...object(r.inherits) };
    if (item.type) add("Tipo", code("itemType", item.type));
    add("Rarità", item.rarity);
    add("Sintonia", item.reqAttune === true ? "Richiesta" : item.reqAttune);
    add(
      "Costo",
      typeof item.value === "number" ? item.value / 100 + " mo" : null,
    );
    add("Peso", item.weight && item.weight + " lb");
    add("CA", item.ac ?? item.vehAc);
    add("PF", item.vehHp);
    add("Equipaggio", item.crew);
    add("Passeggeri", item.capPassenger);
    add(
      "Danni",
      item.dmg1 && [item.dmg1, damage[String(item.dmgType)]].join(" "),
    );
    add("Gittata", item.range);
    add("Danno versatile", item.dmg2);
    add("Forza minima", item.strength);
    add("Furtività", item.stealth ? "Svantaggio" : null);
    add("Bonus CA", item.bonusAc);
    add("Bonus arma", item.bonusWeapon);
    add("Capacità di carico", item.capCargo);
    add("Padronanza", item.mastery);
    add(
      "Proprietà",
      list(item.property).map((v) => {
        const { uid, note } = object(v);
        return code("itemProperty", uid ?? v) + (note ? " (" + note + ")" : "");
      }),
    );
    add("Resistenze", item.resist);
    add("Cariche", item.charges);
    add("Recupero", item.recharge);
    add(
      "Applicabile a",
      list(r.requires)
        .map(object)
        .map((v) =>
          v.type
            ? code("itemType", v.type)
            : (v.name ?? v.weaponCategory ?? (v.sword ? "Spade" : "Armi")),
        ),
    );
    section(
      "Oggetti",
      list(r.items).map((i) => "{@item " + i + "}"),
    );
    section(
      "Contenuto",
      list(item.packContents).map((i) =>
        typeof i === "string"
          ? words(i)
          : [object(i).quantity, words(i)].filter(Boolean).join(" × "),
      ),
    );
  }
  if (k === "itemType" || k === "itemProperty") {
    add("Abbreviazione", r.abbreviation);
    if (k === "itemType") {
      const items = links.filter(
        (link) => link.itemType === r.abbreviation + "|" + r.source,
      );
      section(
        "Oggetti di questo tipo",
        items.map((item) => "{@item " + item.label + "|" + item.source + "}"),
      );
    }
  }
  if (k === "feat") {
    add(
      "Categoria",
      (
        {
          G: "Generale",
          O: "Origine",
          FS: "Stile di combattimento",
          EB: "Dono epico",
        } as Record<string, string>
      )[String(r.category)],
    );
    add("Prerequisiti", prerequisite(r.prerequisite));
    add("Ripetibile", r.repeatable ? "Sì" : null);
  }
  if (k === "skill") add("Caratteristica", ability[String(r.ability)]);
  if (k === "language") {
    add("Tipo", r.type);
    add("Origine", r.origin);
    add("Alfabeto", r.script);
    add("Dialetti", r.dialects);
    add("Parlanti", r.typicalSpeakers);
  }
  if (k === "languageScript") {
    add("Alfabeto", r.name);
    section(
      "Lingue",
      links
        .filter((l) => l.script === r.name)
        .map((l) => "{@language " + l.label + "|" + l.source + "}"),
    );
  }
  if (k === "trap" || k === "hazard") {
    add("Attivazione", r.trigger);
    add(
      "Durata",
      list(r.duration)
        .map(object)
        .map(
          (d) => d.condition ?? (d.type === "instant" ? "Istantanea" : d.type),
        ),
    );
    add(
      "Pericolo",
      list(r.rating)
        .map(object)
        .map((t) => "Fascia " + t.tier + " · " + t.threat),
    );
  }
  if (k === "facility") {
    add("Livello", r.level);
    add("Prerequisiti", prerequisite(r.prerequisite));
    add("Spazio", r.space);
    add("Personale", r.hirelings);
    add("Ordini", r.orders);
  }
  if (k === "deity") {
    add("Pantheon", r.pantheon);
    add("Titolo", r.title);
    add("Fedeli", r.worshipers);
    add("Piano", r.plane);
    add("Simbolo", r.symbol);
  }
  if (k === "card") add("Mazzo", r.set);
  if (k === "deck")
    section(
      "Carte",
      list(r.cards).map((c) => "{@card " + (object(c).uid ?? c) + "}"),
    );
  if (k === "legendaryGroup") section("Effetti regionali", r.regionalEffects);
  if (k === "table") section("", r);
  if (k === "tableGroup") section("", r.tables);
  if (r.table) {
    add("Monete", pairs(r.coins));
    section("", treasure(r.table));
  }
  return { facts, sections };
}
