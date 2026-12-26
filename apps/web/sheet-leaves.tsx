import { Fragment, type ReactNode } from "react";
import {
  checkBonus,
  rankKey,
  modifier,
  saveKey,
  skills,
  training,
  lookup,
  classes,
  type Fields,
} from "../../packages/domain/creation";
import { measure, stats } from "../../packages/domain/sheet";
import { harm } from "../../packages/domain/play";
import {
  activation,
  attacksPerAction,
  carrying,
  castingTime,
  entries,
  extraCasting,
  inventory,
  resources,
  slots,
  type SpellRow,
} from "../../packages/domain/character-leaves";
import { spellKey } from "../../packages/domain/magic";
import type { BookRef } from "../../packages/domain/sheet-library";
import { SheetLibrary } from "./sheet-library";
import { Figure } from "./figure";
import { coins, gear, narrative, profile, rows, signed } from "./sheet-details";
import { itemKinds, spellKinds, type Book, type Voice } from "./sheet-book";
import { spellFacts, type Spell } from "./static-catalog";
import {
  Check,
  Facts,
  Legend,
  Panel,
  Pips,
  Powers,
  Term,
  Tiles,
  type Play,
  type Power,
  type Roll,
} from "./sheet-parts";

export type Leaf = {
  /** What is written on the sheet, completed with the calculated values. */
  fields: Fields;
  /** Class, species, background and feat with the names of their sources. */
  names: Record<"class" | "race" | "background" | "feat", string>;
  book: Book;
  spells: SpellRow[];
  links: BookRef[];
  roll?: Roll;
  play?: Play;
  rolled: string;
  go: (leaf: number) => void;
};

const weapon = "Arma o trucchetto";
const words = (value: unknown) =>
  Array.isArray(value)
    ? value.map((v) => String(v?.uid ?? v).split("|")[0])
    : [];
const properties: Record<string, string> = {
  A: "Munizioni",
  F: "Accurata",
  H: "Pesante",
  L: "Leggera",
  LD: "Ricarica",
  R: "Portata",
  T: "Da lancio",
  "2H": "Due mani",
  V: "Versatile",
};
/** The creation wizard writes the codes of the manuals in the notes. */
const spelled = (note: string) =>
  note
    .split(", ")
    .map((code) => (Object.hasOwn(properties, code) ? properties[code] : code))
    .join(", ");
const count = (value: string) => Math.max(0, Number(value) || 0);
const text = (value: ReactNode) => value && <p className="note">{value}</p>;

function Jump({
  to,
  go,
  children,
}: {
  to: number;
  go: Leaf["go"];
  children: string;
}) {
  return (
    <button type="button" className="jump" onClick={() => go(to)}>
      {children}
    </button>
  );
}

function timing(voice: Voice) {
  const { bonus, reaction } = activation(
    JSON.stringify(voice.facts.entries ?? ""),
  );
  return [bonus && "Azione bonus", reaction && "Reazione"].filter(
    (name): name is string => !!name,
  );
}
/** The cast of a spell: what the sheet says wins over the manual. */
function casting(row: SpellRow, book: Book) {
  const voice = book.find(row.label, spellKinds);
  const spell = voice?.facts.range ? (voice.facts as unknown as Spell) : null;
  const facts = spell && spellFacts(spell);
  const material = spell?.components.m;
  return {
    voice,
    level: row.level ?? voice?.level,
    time: castingTime(row.time || facts?.Lancio.split(",")[0]),
    trigger: row.time ? "" : (spell?.time[0].condition ?? ""),
    range: row.range ? measure(" · Gittata", row.range) : facts?.Gittata || "",
    duration:
      row.duration ||
      facts?.Durata.replace(/^Concentrazione, fino a /, "") ||
      "",
    concentration: row.concentration || !!spell?.duration[0].concentration,
    ritual: row.ritual || !!spell?.meta?.ritual,
    components:
      row.components ||
      (spell &&
        [spell.components.v && "V", spell.components.s && "S", material && "M"]
          .filter(Boolean)
          .join(", ")) ||
      "",
    // Only what must be bought matters at the table.
    cost:
      material && typeof material === "object" && "cost" in material
        ? material.text
        : "",
  };
}

function weapons(leaf: Leaf) {
  const { fields, book } = leaf;
  const mastered = entries(fields["Maestrie nelle armi"]).map(spellKey);
  return rows(fields, weapon).map((prefix) => {
    const get = (name: string) => fields[prefix + " · " + name] || "";
    const name = get("Nome") || "Senza nome";
    const voice = book.find(name, itemKinds);
    const own = words(voice?.facts.property);
    const range = String(voice?.facts.range ?? "");
    return {
      name,
      voice,
      hit: get("Bonus o CD"),
      damage: get("Danno e tipo"),
      mastery:
        get("Maestria") ||
        (mastered.includes(spellKey(name))
          ? words(voice?.facts.mastery).join(", ") || "attiva"
          : ""),
      range: get("Gittata")
        ? measure(" · Gittata", get("Gittata"))
        : range
          ? range + " ft"
          : voice?.facts.weapon
            ? "Mischia " + (own.includes("R") ? "10 ft" : "5 ft")
            : "",
      note: spelled(get("Note") || own.join(", ")),
    };
  });
}

function features({ book }: Leaf, category: string): Power[] {
  const found = new Map<string, Voice & { levels: number[] }>();
  for (const voice of book.voices) {
    if (voice.category !== category) continue;
    const same = found.get(voice.label);
    if (same) same.levels.push(voice.level ?? 1);
    else found.set(voice.label, { ...voice, levels: [voice.level ?? 1] });
  }
  return [...found.values()]
    .map((voice) => ({
      ...voice,
      levels: voice.levels.sort((a, b) => a - b),
    }))
    .sort(
      (a, b) =>
        a.levels[0] - b.levels[0] || a.label.localeCompare(b.label, "it"),
    )
    .map((voice) => ({
      name: voice.label,
      voice,
      meta: ["Livello " + voice.levels.join(", "), ...timing(voice)].join(
        " · ",
      ),
    }));
}
function feats({ fields, names, book }: Leaf): Power[] {
  const kinds: Record<string, string> = {
    O: "Origine",
    G: "Generale",
    EB: "Dono epico",
  };
  return [names.feat, ...(fields["Talenti aggiuntivi"] || "").split("\n")]
    .filter((name) => name?.trim())
    .map((name, i) => {
      const voice = book.find(name, ["feat"]);
      const kind = String(voice?.facts.featType ?? "");
      return {
        name,
        voice,
        meta: [
          kind.startsWith("FS")
            ? "Stile di combattimento"
            : (kinds[kind] ?? (i || !names.feat ? "Aggiuntivo" : "Origine")),
          ...(voice ? timing(voice) : []),
        ].join(" · "),
      };
    });
}

function Slots({ fields, play }: { fields: Fields; play?: Play }) {
  const usable = slots(fields).filter((slot) => slot.total > 0);
  return (
    <>
      {usable.map(({ level, left, total }) => (
        <Fragment key={level}>
          <span>Slot di {level}° livello</span>
          <Pips
            left={Math.min(left, total)}
            total={total}
            name={`slot di ${level}° livello`}
            use={play && ((by) => play.slot(level, by))}
          />
        </Fragment>
      ))}
    </>
  );
}

function Quick(leaf: Leaf) {
  const { fields, go, play } = leaf;
  const magic = !!fields["Caratteristica magica"];
  return (
    <Panel
      title="Risorse rapide"
      aside={
        <Jump to={3} go={go}>
          Vai a Magia
        </Jump>
      }
    >
      <Tiles
        label="Risorse rapide"
        items={[
          ["Competenza", signed(training(fields))],
          ["Ispirazione", fields["Ispirazione eroica"] === "Sì" ? "Sì" : "No"],
          ...(magic
            ? ([
                ["CD incantesimi", fields["CD incantesimi"]],
                [
                  "Attacco magico",
                  signed(Number(fields["Attacco magico"]) || 0),
                ],
              ] as [string, string][])
            : []),
        ]}
      />
      <div className="resources">
        {resources(fields.Risorse).map(({ name, left, total, note }, i) => (
          <Fragment key={i}>
            <span className={total === undefined ? "whole" : undefined}>
              {name}
              {note && <small>{note}</small>}
            </span>
            {left !== undefined && total !== undefined && (
              <Pips
                left={left}
                total={total}
                name={name}
                use={play && ((by) => play.resource(i, by))}
              />
            )}
          </Fragment>
        ))}
        <Slots fields={fields} play={play} />
      </div>
      <Facts items={[["CD delle capacità", fields["CD delle capacità"]]]} />
    </Panel>
  );
}

function Turn(leaf: Leaf) {
  const { fields, book, spells, go } = leaf;
  const found = { "Azione bonus": [], Reazione: [] } as Record<string, Power[]>;
  for (const [kind, field] of [
    ["Azione bonus", "Azioni bonus"],
    ["Reazione", "Reazioni"],
  ])
    for (const name of (fields[field] || "").split("\n"))
      if (name.trim()) found[kind].push({ name });
  for (const voice of book.voices)
    if (
      ["classFeature", "subclassFeature", "optionalfeature", "feat"].includes(
        voice.category,
      )
    )
      for (const kind of timing(voice))
        if (!found[kind].some((power) => power.name === voice.label))
          found[kind].push({ name: voice.label, voice });
  for (const row of spells) {
    if (row.state === "Nel libro") continue;
    const { time, voice, trigger } = casting(row, book);
    const kind = { AB: "Azione bonus", Re: "Reazione" }[time];
    if (kind)
      found[kind].push({
        name: row.label,
        voice,
        meta: "Incantesimo",
        note: trigger,
      });
  }
  return (
    <Panel
      title="Azioni bonus e reazioni"
      aside={
        <Jump to={1} go={go}>
          Vai a Capacità
        </Jump>
      }
    >
      <div className="halves">
        <div>
          <h5>Azioni bonus</h5>
          <Powers items={found["Azione bonus"]} empty="Nessuna annotata." />
        </div>
        <div>
          <h5>Reazioni</h5>
          <Powers items={found.Reazione} empty="Nessuna annotata." />
        </div>
      </div>
    </Panel>
  );
}

function Health({ fields, play }: Leaf) {
  const hp = Number(fields.PF),
    max = Number(fields["PF massimi"]);
  const share = max > 0 ? Math.min(1, Math.max(0, hp / max)) : 0;
  const dice = count(fields["Dadi vita massimi"] || fields.Livello);
  return (
    <Panel title="Salute">
      <div className="health">
        <p className="hp">
          <span className="unseen">Punti ferita </span>
          <strong>{fields.PF || "—"}</strong>
          <span>/ {fields["PF massimi"] || "—"} PF</span>
        </p>
        <p className="temporary">
          Temporanei <b>{fields["PF temporanei"] || 0}</b>
        </p>
        <div className="bar" aria-hidden="true">
          <i style={{ width: share * 100 + "%" }} />
        </div>
      </div>
      {play && (
        <form
          className="points"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const button = (event.nativeEvent as SubmitEvent)
              .submitter as HTMLButtonElement | null;
            play.points(
              (button?.value || "damage") as "damage" | "heal" | "temp",
              Number(new FormData(form).get("points")),
            );
            form.reset();
          }}
        >
          <label>
            Punti
            <input
              name="points"
              type="number"
              required
              min={1}
              max={1000}
              inputMode="numeric"
            />
          </label>
          <button disabled={play.busy} value="damage">
            Danno
          </button>
          <button disabled={play.busy} value="heal">
            Cura
          </button>
          <button disabled={play.busy} value="temp">
            Temporanei
          </button>
        </form>
      )}
      <div className="resources">
        <span>
          Dadi vita {fields["Dado vita"]}
          {play && (
            <button
              type="button"
              className="jump"
              disabled={play.busy || dice <= count(fields["Dadi vita spesi"])}
              onClick={play.recover}
            >
              Spendi un dado vita
            </button>
          )}
        </span>
        <Pips
          left={Math.max(0, dice - count(fields["Dadi vita spesi"]))}
          total={dice}
        />
        <span>Morte · successi</span>
        <Pips
          mark="✓"
          left={Math.min(3, count(fields["Successi contro morte"]))}
          total={3}
        />
        <span>Morte · fallimenti</span>
        <Pips
          mark="✕"
          left={Math.min(3, count(fields["Fallimenti contro morte"]))}
          total={3}
        />
      </div>
      {text(fields["Salvezze contro morte"])}
      <Facts items={[["Riposi", fields.Riposi]]} />
    </Panel>
  );
}

function Attacks(leaf: Leaf) {
  const { fields, names, play } = leaf;
  const list = weapons(leaf);
  const own = attacksPerAction(names.class, Number(fields.Livello));
  const each = fields["Attacchi per azione"] || (own > 1 ? String(own) : "");
  return (
    <Panel
      title="Attacchi"
      aside={each && <small>Attacchi per azione · {each}</small>}
    >
      {list.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th className="number">Colpire</th>
              <th>Danni</th>
            </tr>
          </thead>
          <tbody>
            {list.map((item, i) => (
              <tr key={i}>
                <td>
                  <Term voice={item.voice}>{item.name}</Term>
                  <small>
                    {[
                      item.mastery && "Maestria " + item.mastery,
                      item.range,
                      item.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </td>
                <td className="number">
                  {play && /^\s*[+-]?\d{1,2}\s*$/.test(item.hit) ? (
                    <button
                      type="button"
                      className="throw"
                      aria-label={`Attacca con ${item.name}`}
                      onClick={() =>
                        play.attack(item.name, Number(item.hit), item.damage)
                      }
                    >
                      {item.hit}
                    </button>
                  ) : (
                    <b>{item.hit || "—"}</b>
                  )}
                </td>
                <td>
                  {play && harm(item.damage) ? (
                    <button
                      type="button"
                      className="throw"
                      aria-label={`Tira i danni di ${item.name}`}
                      onClick={() => play.damage(item.name, item.damage)}
                    >
                      {item.damage}
                    </button>
                  ) : (
                    item.damage || "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {text(fields.Attacchi)}
      {!list.length && !fields.Attacchi && (
        <p className="empty">Nessun attacco sulla scheda.</p>
      )}
    </Panel>
  );
}

export function CharacterLeaf(leaf: Leaf) {
  const { fields, roll, rolled, play } = leaf;
  return (
    <div className="columns uneven">
      <div className="column">
        <Panel title="Caratteristiche">
          {roll && !play && (
            <output aria-live="polite">
              {rolled || "Seleziona una prova per tirare 1d20."}
            </output>
          )}
          <ul className="abilities">
            {stats.map((stat) => {
              const score = Number(fields[stat]);
              const valid =
                Number.isInteger(score) && score >= 1 && score <= 30;
              const check = (name: string, label?: string) => (
                <li key={name}>
                  <Check
                    name={name}
                    label={label}
                    rank={Number(fields[rankKey(name)]) || 0}
                    bonus={checkBonus(fields, name, stat)}
                    roll={roll}
                  />
                </li>
              );
              return (
                <li key={stat}>
                  <div className="score">
                    <abbr title={stat}>{stat.slice(0, 3).toUpperCase()}</abbr>
                    <strong>
                      {!valid ? (
                        "—"
                      ) : play ? (
                        <button
                          type="button"
                          className="throw"
                          aria-label={"Prova di " + stat}
                          onClick={() =>
                            play.check(stat, modifier(fields, stat))
                          }
                        >
                          {signed(modifier(fields, stat))}
                        </button>
                      ) : (
                        signed(modifier(fields, stat))
                      )}
                    </strong>
                    <span>{valid ? score : "—"}</span>
                  </div>
                  <ul>
                    {check(saveKey(stat), "TS " + stat)}
                    {Object.keys(skills)
                      .filter((name) => skills[name] === stat)
                      .map((name) => check(name))}
                  </ul>
                </li>
              );
            })}
          </ul>
          <Legend />
          <Facts
            items={[
              ["Note sulle abilità", fields.Abilità],
              ["Note sulle salvezze", fields.Salvezze],
            ]}
          />
        </Panel>
        <Panel title="Sensi">
          <Facts
            items={[
              ["Percezione passiva", fields["Percezione passiva"]],
              ["Sensi speciali", fields.Sensi],
            ]}
          />
        </Panel>
      </div>
      <div className="column">
        <Tiles
          label="Combattimento"
          items={[
            [
              "CA",
              fields.CA,
              [
                fields["Armatura indossata"],
                fields.Scudo &&
                  (fields.Scudo === "Sì" ? "Scudo" : fields.Scudo),
              ]
                .filter(Boolean)
                .join(" + "),
            ],
            [
              "Iniziativa",
              fields.Iniziativa && signed(Number(fields.Iniziativa) || 0),
            ],
            [
              "Velocità",
              fields.Velocità && measure("Velocità", fields.Velocità),
              fields["Altre velocità"],
            ],
          ]}
        />
        <Health {...leaf} />
        <Attacks {...leaf} />
        <Quick {...leaf} />
        <Turn {...leaf} />
        <Panel title="Condizioni e difese">
          <Facts
            items={[
              ["Condizioni", fields.Condizioni || "Nessuna"],
              ["Resistenze", fields.Resistenze || "Nessuna"],
              ["Immunità", fields.Immunità || "Nessuna"],
              ["Vulnerabilità", fields.Vulnerabilità || "Nessuna"],
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}

export function PowersLeaf(leaf: Leaf) {
  const { fields, names, book, links } = leaf;
  const own = features(leaf, "classFeature"),
    sub = features(leaf, "subclassFeature");
  const listed = (value: string) =>
    entries(value).map((name) => ({
      name: name[0].toUpperCase() + name.slice(1),
    }));
  const choices = Object.keys(fields).filter((name) =>
    name.startsWith("Opzione · "),
  );
  // One per line: a free note can hold commas.
  const others = (fields["Tratti e capacità"] || "")
    .split("\n")
    .filter((name) => name.trim());
  return (
    <>
      <div className="columns">
        <div className="column">
          <Panel
            title="Privilegi di classe"
            aside={
              names.class && (
                <Term voice={book.find(names.class, ["class"])}>
                  {names.class}
                </Term>
              )
            }
          >
            <Powers
              items={
                own.length ? own : listed(fields["Capacità di classe"] || "")
              }
              empty="Nessun privilegio annotato."
            />
            <Facts
              items={[
                ["In breve", own.length > 0 && fields["Capacità di classe"]],
                ["Ordine", fields.Ordine],
                ["Stile di combattimento", fields["Stile di combattimento"]],
                ["Maestrie nelle armi", fields["Maestrie nelle armi"]],
              ]}
            />
          </Panel>
          <Panel
            title="Privilegi di sottoclasse"
            aside={
              fields.Sottoclasse && (
                <Term voice={book.find(fields.Sottoclasse, ["subclass"])}>
                  {fields.Sottoclasse}
                </Term>
              )
            }
          >
            <Powers
              items={sub}
              empty={
                fields.Sottoclasse
                  ? "Annota i privilegi in «Tratti e capacità»."
                  : "Nessuna sottoclasse scelta."
              }
            />
          </Panel>
        </div>
        <div className="column">
          <Panel title="Talenti">
            <Powers items={feats(leaf)} empty="Nessun talento." />
            <Facts
              items={[
                [
                  "Caratteristica del talento",
                  fields["Caratteristica del talento"],
                ],
              ]}
            />
          </Panel>
          <Panel
            title="Tratti della specie"
            aside={
              names.race && (
                <Term voice={book.find(names.race, ["race"])}>
                  {names.race}
                </Term>
              )
            }
          >
            <Powers
              items={listed(fields["Tratti della specie"] || "")}
              empty="Nessun tratto annotato."
            />
            <Facts
              items={[
                ...choices.map((name): [string, string] => [
                  name.slice(10),
                  fields[name],
                ]),
                [
                  "Caratteristica della specie",
                  fields["Caratteristica della specie"],
                ],
                [
                  "Background",
                  names.background && (
                    <Term voice={book.find(names.background, ["background"])}>
                      {names.background}
                    </Term>
                  ),
                ],
              ]}
            />
          </Panel>
          <Panel title="Competenze e addestramenti">
            <Facts
              items={[
                ["Armature", fields["Addestramento armature"]],
                ["Armi", fields["Competenza armi"]],
                ["Strumenti", fields.Strumenti],
                ["Linguaggi", fields.Linguaggi],
              ]}
            />
          </Panel>
          <Panel title="Altre capacità e scelte">
            <Powers
              items={others.map((name) => {
                const voice = book.voices.find(
                  (v) =>
                    ![...itemKinds, ...spellKinds].includes(v.category) &&
                    v.label === name,
                );
                return {
                  name,
                  voice,
                  meta: voice && timing(voice).join(" · "),
                };
              })}
              empty={
                fields["Magie concesse"] || fields.Scelte
                  ? undefined
                  : "Nessun’altra capacità."
              }
            />
            <Facts
              items={[
                ["Magie concesse", fields["Magie concesse"]],
                ["Scelte in sospeso", fields.Scelte],
              ]}
            />
          </Panel>
        </div>
      </div>
      <SheetLibrary links={links} />
    </>
  );
}

const consumable =
  /pozion|potion|pergamen|scroll|elisir|elixir|razion|ration|frecc|arrow|dard|bolt|proiettil|bullet|munizion|olio|\boil\b|torc|torch|candel|candle|veleno|poison|acido|\bacid\b|acqua santa|holy water/i;
export function GearLeaf(leaf: Leaf) {
  const { fields, names, book } = leaf;
  const attuned = gear.slice(3).map((slot) => fields[slot]?.trim() || "");
  const armed = weapons(leaf);
  const held = [
    ...entries(fields["Armi impugnate"]),
    ...armed.map((item) => item.name),
  ].map(spellKey);
  const items = inventory(fields.Equipaggiamento).map((item) => {
    const voice = book.find(item.name, itemKinds);
    const facts = {
      ...voice?.facts,
      ...(voice?.facts.inherits as object | undefined),
    } as Record<string, unknown>;
    const type = String(facts.type ?? "").split("|")[0];
    const rarity = String(facts.rarity ?? "none");
    const key = spellKey(item.name);
    return {
      ...item,
      voice,
      facts,
      weight: typeof facts.weight === "number" ? facts.weight : undefined,
      used:
        key === spellKey(fields["Armatura indossata"] || "") ||
        held.includes(key),
      group: ["P", "SC", "A", "AF"].includes(type)
        ? "consumable"
        : !["none", "unknown"].includes(rarity) ||
            attuned.some((name) => spellKey(name) === key)
          ? "magic"
          : consumable.test(item.name)
            ? "consumable"
            : "plain",
      rarity,
    };
  });
  type Item = (typeof items)[number];
  const list = (rows: Item[], empty: string) =>
    rows.length ? (
      <table>
        <thead>
          <tr>
            <th>Oggetto</th>
            <th className="number">Quantità</th>
            <th className="number">Peso</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item, i) => (
            <tr key={i}>
              <td>
                <Term voice={item.voice}>{item.name}</Term>
                <small>
                  {[item.used && "In uso", item.note]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </td>
              <td className="number">{item.quantity}</td>
              <td className="number">
                {item.weight === undefined
                  ? "—"
                  : decimal(item.weight * item.quantity) + " lb"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="empty">{empty}</p>
    );
  const weighed = items.filter((item) => item.weight !== undefined);
  const load = weighed.length
    ? weighed.reduce((sum, i) => sum + i.weight! * i.quantity, 0)
    : Number(fields["Peso trasportato (lb)"]) || undefined;
  const capacity = carrying(fields, names.race);
  const unknown = weighed.length ? items.length - weighed.length : 0;
  const about = (item: Item) =>
    [
      !["none", "unknown"].includes(item.rarity) &&
        ((
          {
            common: "Comune",
            uncommon: "Non comune",
            rare: "Raro",
            "very rare": "Molto raro",
            legendary: "Leggendario",
            artifact: "Artefatto",
          } as Record<string, string>
        )[item.rarity] ??
          item.rarity),
      item.facts.reqAttune && "Richiede sintonia",
      item.facts.charges && "Cariche " + item.facts.charges,
      item.facts.recharge &&
        "Recupero " +
          ((
            {
              dawn: "all’alba",
              dusk: "al tramonto",
              midnight: "a mezzanotte",
              restShort: "con riposo breve",
              restLong: "con riposo lungo",
            } as Record<string, string>
          )[String(item.facts.recharge)] ?? item.facts.recharge),
    ]
      .filter(Boolean)
      .join(" · ");
  const isAttuned = (item: Item) =>
    attuned.some((name) => spellKey(name) === spellKey(item.name));
  const magic = items.filter((item) => item.group === "magic");
  const armor = book.find(fields["Armatura indossata"] || "", itemKinds);
  return (
    <>
      <Panel title="Equipaggiamento attivo" wide>
        <div className="worn">
          {armed.map((item, i) => (
            <div key={i}>
              <small>Arma</small>
              <Term voice={item.voice}>{item.name}</Term>
              <p>
                {[
                  item.damage,
                  item.mastery && "Maestria " + item.mastery,
                  item.range,
                  item.note,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          ))}
          <div>
            <small>Armatura</small>
            <Term voice={armor}>
              {fields["Armatura indossata"] || "Nessuna"}
            </Term>
            <p>CA {fields.CA || "—"}</p>
          </div>
          <div>
            <small>Scudo</small>
            <span className="term">
              {!fields.Scudo
                ? "Nessuno"
                : fields.Scudo === "Sì"
                  ? "Imbracciato"
                  : fields.Scudo}
            </span>
            {fields.Scudo === "Sì" && <p>+2 alla CA, già compreso</p>}
          </div>
          {fields["Focus e componenti"] && (
            <div>
              <small>Focus e componenti</small>
              <span className="term">{fields["Focus e componenti"]}</span>
            </div>
          )}
          {fields["Armi impugnate"] && (
            <div>
              <small>Armi impugnate</small>
              <span className="term">{fields["Armi impugnate"]}</span>
            </div>
          )}
        </div>
      </Panel>
      <div className="columns">
        <div className="column">
          <Panel title="Inventario">
            {list(
              items.filter((item) => item.group === "plain"),
              "Nessun oggetto nell’inventario.",
            )}
          </Panel>
          <Panel title="Consumabili e munizioni">
            {list(
              items.filter((item) => item.group === "consumable"),
              "Nessun consumabile.",
            )}
          </Panel>
        </div>
        <div className="column">
          <Panel
            title="Oggetti magici e sintonia"
            aside={
              <Pips left={attuned.filter(Boolean).length} total={3} mark="◆" />
            }
          >
            <ol className="attuned">
              {attuned.map((name, i) => {
                const item = magic.find(
                  (item) => spellKey(item.name) === spellKey(name),
                );
                return (
                  <li key={i} className={name ? undefined : "empty"}>
                    {name ? (
                      <Term voice={book.find(name, itemKinds)}>{name}</Term>
                    ) : (
                      "Sintonia libera"
                    )}
                    {item && (
                      <small>
                        {[about(item), item.note].filter(Boolean).join(" · ")}
                      </small>
                    )}
                  </li>
                );
              })}
            </ol>
            <Powers
              items={magic
                .filter((item) => !isAttuned(item))
                .map((item) => ({
                  name:
                    item.name +
                    (item.quantity > 1 ? " × " + item.quantity : ""),
                  voice: item.voice,
                  meta: about(item),
                  note: item.note,
                }))}
              empty={magic.length ? undefined : "Nessun oggetto magico."}
            />
          </Panel>
          <Panel title="Ricchezza">
            <dl className="coins">
              {["Oro", "Argento", "Rame", "Electrum", "Platino"].map((name) => (
                <div key={name}>
                  <dt>
                    {name} <small>{codes[coins.indexOf(name)]}</small>
                  </dt>
                  <dd>{fields[name] || 0}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
      <Panel title="Carico" wide>
        <p className="load">
          <strong>{load === undefined ? "—" : decimal(load)}</strong> lb
          trasportate su <b>{capacity ? decimal(capacity) : "—"}</b> lb
          {load !== undefined && capacity !== undefined && load > capacity && (
            <b className="warning"> · Oltre la capacità di trasporto</b>
          )}
        </p>
        {load !== undefined && !!capacity && (
          <div className="bar" aria-hidden="true">
            <i
              style={{ width: Math.min(100, (load / capacity) * 100) + "%" }}
            />
          </div>
        )}
        {unknown > 0 &&
          text(
            unknown === 1
              ? "Un oggetto non ha un peso noto e non è compreso."
              : unknown +
                  " oggetti non hanno un peso noto e non sono compresi.",
          )}
      </Panel>
    </>
  );
}
const decimal = (n: number) =>
  n.toLocaleString("it", { maximumFractionDigits: 2 });
const codes = ["MR", "MA", "ME", "MO", "MP"];

export function MagicLeaf(leaf: Leaf) {
  const { fields, names, book, spells } = leaf;
  const ability = fields["Caratteristica magica"];
  const rule = lookup(classes, names.class);
  const level = Number(fields.Livello);
  const progression = book.voices.find((v) => v.category === "class")?.facts
    .progression as { prepared: number; cantrips: number }[] | undefined;
  const limit =
    progression?.[level - 1] ??
    (level === 1 && rule?.prepared !== undefined
      ? { prepared: rule.prepared, cantrips: rule.cantrips ?? 0 }
      : undefined);
  const all = spells
    .map((row) => ({ ...row, ...casting(row, book) }))
    .sort(
      (a, b) =>
        (a.level ?? 10) - (b.level ?? 10) ||
        a.label.localeCompare(b.label, "it"),
    );
  const cantrips = all.filter((s) => s.level === 0),
    always = all.filter((s) => s.level !== 0 && s.state.startsWith("Sempre")),
    others = all.filter((s) => s.level !== 0 && !s.state.startsWith("Sempre"));
  const prepared = others.filter((s) => s.state === "Preparato").length;
  const available = slots(fields);
  const usable = available.some((slot) => slot.total > 0);
  const extra = extraCasting(fields);
  const pact = rule?.names[0] === "Warlock";
  if (
    !ability &&
    !usable &&
    !all.length &&
    !extra.length &&
    !fields.Incantesimi &&
    !fields.Slot
  )
    return (
      <Panel title="Magia" wide>
        <p className="empty">Questo personaggio non lancia incantesimi.</p>
      </Panel>
    );
  const table = (rows: typeof all, withLevel: boolean) => (
    <div className="scroll">
      <table className="spells">
        <thead>
          <tr>
            {withLevel && <th>Liv.</th>}
            <th>Nome</th>
            <th>Tempo</th>
            <th>Gittata</th>
            <th>Durata</th>
            <th>C/R</th>
            <th>Comp.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {withLevel && <td>{row.level ?? "—"}</td>}
              <td>
                <Term voice={row.voice}>{row.label}</Term>
                <small>
                  {[
                    withLevel && !row.state.startsWith("Sempre") && row.state,
                    row.source,
                    row.trigger,
                    row.cost,
                    row.note,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </td>
              <td>{row.time || "—"}</td>
              <td>{row.range || "—"}</td>
              <td>{row.duration || "—"}</td>
              <td>
                {[row.concentration && "C", row.ritual && "R"]
                  .filter(Boolean)
                  .join(" ") || "—"}
              </td>
              <td>{row.components || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <Tiles
        label="Statistiche magiche"
        items={[
          [
            "Caratteristica",
            ability,
            ability &&
              [names.class, signed(Number(fields["Modificatore magico"]) || 0)]
                .filter(Boolean)
                .join(" "),
          ],
          ["CD incantesimi", fields["CD incantesimi"]],
          [
            "Attacco magico",
            ability ? signed(Number(fields["Attacco magico"]) || 0) : "",
          ],
        ]}
      />
      {leaf.play && ability && (
        <button
          type="button"
          className="throw wide"
          onClick={() =>
            leaf.play!.attack(
              "Attacco magico",
              Number(fields["Attacco magico"]) || 0,
              "",
            )
          }
        >
          Tira l’attacco magico
        </button>
      )}
      {extra.length > 0 && (
        <Panel title="Altre fonti di magia" wide>
          <Facts
            items={extra.map(({ source, ability, dc, attack }) => [
              source,
              `${ability} · CD ${dc} · Attacco ${signed(attack)}`,
            ])}
          />
        </Panel>
      )}
      <Panel title={pact ? "Magia del patto" : "Slot incantesimo"} wide>
        {usable ? (
          <ul className="slots">
            {available.map(({ level, total, left }) => (
              <li key={level} className={total ? undefined : "locked"}>
                <span>{level}° livello</span>
                {total ? (
                  <>
                    <Pips
                      left={left}
                      total={total}
                      name={`slot di ${level}° livello`}
                      use={leaf.play && ((by) => leaf.play!.slot(level, by))}
                    />
                    {left === 0 && <small>Esauriti</small>}
                  </>
                ) : (
                  <small>Non disponibile</small>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">Nessuno slot disponibile.</p>
        )}
        {text(fields.Slot)}
      </Panel>
      {always.length > 0 && (
        <Panel title="Sempre preparati e usi speciali" wide>
          {table(always, true)}
        </Panel>
      )}
      {cantrips.length > 0 && (
        <Panel
          title="Trucchetti"
          wide
          aside={<small>{cantrips.length} conosciuti</small>}
        >
          {table(cantrips, false)}
        </Panel>
      )}
      <Panel
        title="Incantesimi"
        wide
        aside={
          <small>
            Preparati {prepared}
            {limit ? " di " + limit.prepared : ""}
          </small>
        }
      >
        {others.length ? (
          table(others, true)
        ) : (
          <p className="empty">Nessun incantesimo preparato o conosciuto.</p>
        )}
        <p className="legend">
          <span>A azione</span>
          <span>AB azione bonus</span>
          <span>Re reazione</span>
          <span>C concentrazione</span>
          <span>R rituale</span>
          <span>V verbale, S somatica, M materiale</span>
        </p>
        <Facts items={[["Note sugli incantesimi", fields.Incantesimi]]} />
      </Panel>
      <Panel title="Concentrazione" wide>
        {fields["Concentrazione attiva"] ? (
          <Facts
            items={[
              ["Incantesimo", fields["Concentrazione attiva"]],
              ["Durata rimanente", fields["Durata della concentrazione"]],
            ]}
          />
        ) : (
          <p className="empty">Nessuna concentrazione in corso.</p>
        )}
      </Panel>
    </>
  );
}

export function StoryLeaf({ fields, names }: Leaf) {
  const portrait = fields.Ritratto?.startsWith("data:image/webp;base64,");
  const parts = ["Aspetto", "Storia e personalità", ...narrative].filter(
    (name) => fields[name],
  );
  return (
    <div className="columns story">
      <div className="column">
        {portrait && <img src={fields.Ritratto} alt="Ritratto" />}
        <Figure
          fields={fields}
          names={{ class: names.class, race: names.race }}
        />
      </div>
      <div className="column">
        <Panel title="Profilo">
          <Facts
            items={["Allineamento", ...profile].map((name) => [
              name,
              fields[name],
            ])}
          />
          {!["Allineamento", ...profile].some((name) => fields[name]) && (
            <p className="empty">Nessun dettaglio annotato.</p>
          )}
        </Panel>
        {parts.map((name) => (
          <Panel title={name} key={name}>
            {text(fields[name])}
          </Panel>
        ))}
      </div>
    </div>
  );
}
