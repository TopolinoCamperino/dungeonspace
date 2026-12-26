import {
  automaticMagic,
  spellKey,
  spellList,
  type SpellInfo,
} from "../../packages/domain/magic";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { calculated, type Fields } from "../../packages/domain/creation";
import type { Guidance } from "../../packages/domain/guidance";
import { bookRefs, type BookRef } from "../../packages/domain/sheet-library";
import {
  entries,
  inventory,
  spellRows,
} from "../../packages/domain/character-leaves";
import { Figure } from "./figure";
import { throwDice } from "./dice";
import { EntryDialog } from "./catalog-detail";
import { Chapter, gear, rows, signed } from "./sheet-details";
import type { Origins } from "./sheet-origins";
import type { Spellbook } from "./spellbook";
import { useBook } from "./sheet-book";
import { ReadVoice, type Play, type Roll } from "./sheet-parts";
import {
  CharacterLeaf,
  GearLeaf,
  MagicLeaf,
  PowersLeaf,
  StoryLeaf,
  type Leaf,
} from "./sheet-leaves";
import "./sheet-leaves.css";

export const identity = [
  ["class", "Classe"],
  ["race", "Specie"],
  ["background", "Background"],
  ["feat", "Talento"],
] as const;

const leaves = [
  ["Personaggio", CharacterLeaf],
  ["Capacità", PowersLeaf],
  ["Equipaggiamento", GearLeaf],
  ["Magia", MagicLeaf],
] as const;
/** The story lies outside the four pages, as an optional one. */
const story = leaves.length;

export function SheetPreview({
  fields,
  origins,
  spellbook,
  library,
  guide,
  playable = false,
  play,
}: {
  fields: Fields;
  origins?: Origins;
  spellbook?: Spellbook;
  library?: BookRef[];
  playable?: boolean;
  /** At the table the rolls reach everyone. Otherwise they stay on the page. */
  play?: Play;
  guide?: Guidance;
}) {
  const id = useId();
  const [page, go] = useState(0);
  const [rolled, setRoll] = useState("");
  const [reading, read] = useState<string>();
  const names = Object.fromEntries(
    identity.map(([slot, label]) => [
      slot,
      origins?.[slot]?.label || fields[label] || "",
    ]),
  ) as Leaf["names"];
  // Rules follow the chosen origins, as in the editor.
  const written: Fields = { ...fields, Classe: names.class };
  const display: Fields = { ...calculated(written) };
  for (const [name, value] of Object.entries(written))
    if (String(value ?? "").trim()) display[name] = String(value);

  const links = useMemo(() => bookRefs(library), [library]);
  const known = spellList(
    spellbook,
    links.filter((link) => link.category === "spell"),
    new Map(),
  );
  if (!known.size)
    for (const label of entries(fields["Incantesimi appresi"]))
      known.set(spellKey(label), { label });
  const spells = spellRows(
    display,
    known,
    automaticMagic(written, known, guide),
  );
  const book = useBook(
    display,
    links,
    spells.map((spell) => spell.label),
    [
      ...inventory(fields.Equipaggiamento).map((item) => item.name),
      ...rows(fields, "Arma o trucchetto").map(
        (prefix) => fields[prefix + " · Nome"] ?? "",
      ),
      fields["Armatura indossata"] ?? "",
      ...gear.slice(3).map((slot) => fields[slot] ?? ""),
    ].filter(Boolean),
  );
  const roll: Roll = (name, bonus, event) => {
    if (play) return play.check(name, bonus);
    const die = 1 + Math.floor(Math.random() * 20);
    setRoll(`${name} · ${die} ${signed(bonus)} = ${die + bonus}`);
    throwDice(
      { sides: 20, dice: [die], bonus, total: die + bonus },
      event.currentTarget.ownerDocument,
    );
  };
  const leaf: Leaf = {
    fields: display,
    names,
    book,
    spells,
    links,
    rolled,
    roll: playable || play ? roll : undefined,
    play,
    go,
  };
  function move(event: KeyboardEvent<HTMLElement>) {
    const target = {
      ArrowRight: (page + 1) % leaves.length,
      ArrowLeft: (Math.min(page, story) + leaves.length - 1) % leaves.length,
      Home: 0,
      End: leaves.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
    event.currentTarget
      .querySelectorAll<HTMLElement>("[role=tab]")
      [target].focus();
  }
  const portrait = fields.Ritratto?.startsWith("data:image/webp;base64,");
  return (
    <ReadVoice.Provider value={read}>
      <div className="sheet-preview leaves">
        <div className="heading">
          <div className="likeness">
            {portrait ? (
              <img src={fields.Ritratto} alt="Ritratto" />
            ) : (
              <Figure
                fields={display}
                names={{ class: names.class, race: names.race }}
              />
            )}
          </div>
          <div className="identity">
            <h3>{fields.Nome}</h3>
            <p>
              {[
                [names.class, display.Sottoclasse && `(${display.Sottoclasse})`]
                  .filter(Boolean)
                  .join(" "),
                names.race,
                names.background,
                display.Taglia && "Taglia " + display.Taglia.toLowerCase(),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <small>
              {[
                display["Nome del giocatore"] &&
                  "Giocatore " + display["Nome del giocatore"],
                display["Punti esperienza"] &&
                  display["Punti esperienza"] + " PE",
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            <button
              type="button"
              className="jump"
              aria-pressed={page === story}
              onClick={() => go(page === story ? 0 : story)}
            >
              Storia e aspetto
            </button>
          </div>
          <p className="level">
            <span>Livello</span> <strong>{display.Livello || "—"}</strong>
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Pagine della scheda"
          className="tabs"
          onKeyDown={move}
        >
          {leaves.map(([title], i) => (
            <button
              type="button"
              role="tab"
              key={title}
              id={`${id}tab${i}`}
              aria-controls={`${id}page${i}`}
              aria-selected={page === i}
              tabIndex={page === i || (page === story && !i) ? 0 : -1}
              onClick={() => go(i)}
            >
              {title}
            </button>
          ))}
        </div>
        {book.failed && (
          <p role="alert" className="note">
            Dettagli dei manuali non disponibili.{" "}
            <button type="button" className="jump" onClick={book.retry}>
              Riprova
            </button>
          </p>
        )}
        {/* Every page stays mounted, so what is open on it is not lost. */}
        {leaves.map(([title, Page], i) => (
          <div
            role="tabpanel"
            className="leaf"
            key={title}
            id={`${id}page${i}`}
            aria-labelledby={`${id}tab${i}`}
            hidden={page !== i}
          >
            <Page {...leaf} />
          </div>
        ))}
        <div className="leaf" hidden={page !== story}>
          <StoryLeaf {...leaf} />
        </div>
        <p className="folio">
          <span>D&amp;D 2024</span>
          <span>{page === story ? "Foglio facoltativo" : `${page + 1}/4`}</span>
        </p>
        {reading && (
          <EntryDialog
            key={reading}
            entry={reading}
            close={() => read(undefined)}
          />
        )}
      </div>
    </ReadVoice.Provider>
  );
}

export function AutomaticMagic({
  fields,
  spells,
  guide,
}: {
  fields: Fields;
  spells: Map<string, SpellInfo>;
  guide?: Guidance;
}) {
  const automatic = automaticMagic(fields, spells, guide);
  if (!automatic.size) return null;
  return (
    <Chapter title="Magie disponibili senza preparazione" expanded>
      <ul>
        {[...automatic].map(([key, name]) => (
          <li key={key}>{name}</li>
        ))}
      </ul>
    </Chapter>
  );
}
