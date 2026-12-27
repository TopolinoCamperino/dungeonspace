import { useEffect, useState } from "react";
import {
  blockOf,
  creature,
  invented,
  legendaryKey,
  spellMove,
  type Casting,
  type Creature,
  type Move,
  type Roll,
  type Spell,
} from "../../packages/domain/creature";
import { d20 } from "../../packages/domain/play";
import { CreatureForm } from "./board-creature-form";
import type { Table, Token } from "./board-table";
import type { Dice } from "./board-dice";
import {
  Linked,
  Passage,
  Reading,
  spellEntry,
  type Detail,
} from "./catalog-detail";
import { signed } from "./sheet-details";
import { readDetail } from "./static-catalog";

/** The record of a creature in the manuals. */
export function useCreature(entry?: string) {
  const [state, set] = useState<{
    entry: string;
    detail: Detail | null;
    facts?: Creature;
  }>();
  useEffect(() => {
    if (!entry) return;
    let active = true;
    readDetail(entry)
      .then((detail) => {
        if (active) set({ entry, detail, facts: creature(detail.record) });
      })
      .catch(() => {
        if (active) set({ entry, detail: null });
      });
    return () => {
      active = false;
    };
  }, [entry]);
  return state?.entry === entry ? state : undefined;
}

/** How many uses are left of something, for the piece at the table. */
export type Tally = { name: string; uses: number };
type Hands = {
  busy: boolean;
  left: (tally: Tally) => number;
  spend: (tally: Tally, by: number) => void;
  act: (move: Move, roll?: Roll) => Promise<unknown>;
  /** Rolls the die that gives back a power. */
  recharge: (move: Move) => Promise<void>;
};

/** What a creature can do at the table, with the count of its uses. */
export function useHands(table: Table, dice: Dice, token: Token): Hands {
  const { busy, call } = table;
  const piece = token.position ? token.id : undefined;
  const used = token.monster?.used ?? {};
  const left = ({ name, uses }: Tally) => Math.max(0, uses - (used[name] ?? 0));
  const spend = ({ name, uses }: Tally, by: number) =>
    void call("use_creature", {
      piece: token.id,
      name,
      spent: Math.min(uses, Math.max(0, (used[name] ?? 0) + by)),
    });
  return {
    busy,
    left,
    spend,
    async act(move, roll) {
      const first = move.rolls[0];
      if (!roll && move.hit !== undefined) {
        const harm = first?.kind ? undefined : first;
        return dice.attack({
          label: move.name,
          bonus: move.hit,
          harm: harm?.formula,
          type: harm?.type,
          piece,
        });
      }
      const one = roll ?? first;
      const label =
        move.save && (one ? one.save : true)
          ? `${move.name} · TS ${move.save.ability} CD ${move.save.dc}`
          : move.name;
      if (one)
        return void (await dice.roll({
          label,
          formula: one.formula,
          kind: one.kind ?? "damage",
          type: one.type,
          piece,
        }));
      // Without dice the table still learns what the creature does.
      await call(
        "post_message",
        {
          rid: crypto.randomUUID(),
          body: `${token.label} · ${label}`,
          hidden: dice.hidden || !token.position?.shared,
        },
        { quiet: true },
      );
    },
    async recharge({ name, limit }) {
      const result = await dice.roll({
        label: "Ricarica · " + name,
        formula: "1d6",
        kind: "roll",
        piece,
      });
      if (result && limit && result.total >= (limit.from ?? 6))
        spend({ name, uses: limit.uses }, -limit.uses);
    },
  };
}

function Counter({ tally, hands }: { tally: Tally; hands: Hands }) {
  const { name, uses } = tally;
  const left = hands.left(tally);
  return (
    <span className="tally">
      {left}/{uses}
      <button
        aria-label={"Usa " + name}
        disabled={hands.busy || !left}
        onClick={() => hands.spend(tally, 1)}
      >
        −
      </button>
      <button
        aria-label={"Recupera " + name}
        disabled={hands.busy || left === uses}
        onClick={() => hands.spend(tally, -1)}
      >
        +
      </button>
    </span>
  );
}

const rollName = (roll: Roll) =>
  [
    roll.kind === "heal" && "Cura",
    roll.formula,
    roll.type,
    roll.note && `(${roll.note})`,
  ]
    .filter(Boolean)
    .join(" ");

function MoveRow({
  move,
  hands,
  tally,
  cost = 1,
}: {
  move: Move;
  hands: Hands;
  /** Uses shared with other moves. */
  tally?: Tally;
  cost?: number;
}) {
  const { name, hit, save, rolls, limit, text } = move;
  const own = limit && { name, uses: limit.uses };
  const count = own ?? tally;
  const price = own ? 1 : cost;
  const spent = !!count && hands.left(count) < price;
  const [first, ...others] = rolls;
  return (
    <li>
      <button
        disabled={hands.busy || spent}
        onClick={() =>
          void hands.act(move).then(() => count && hands.spend(count, price))
        }
      >
        {name}
      </button>
      {limit?.per === "ricarica" && spent && (
        <button disabled={hands.busy} onClick={() => void hands.recharge(move)}>
          Tira la ricarica
        </button>
      )}
      {own && <Counter tally={own} hands={hands} />}
      <small>
        {[
          hit !== undefined && "Colpire " + signed(hit),
          save && `TS ${save.ability} CD ${save.dc}`,
          first && rollName(first),
          limit &&
            (limit.per === "ricarica"
              ? `ricarica con ${limit.from}${limit.from === 6 ? "" : "–6"}`
              : `${limit.uses} per ${limit.per}`),
          cost > 1 && `costa ${cost} azioni`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {others.length > 0 && (
        <span className="more-rolls">
          {others.map((roll, i) => (
            <button
              key={i}
              disabled={hands.busy}
              aria-label={name + " · " + rollName(roll)}
              onClick={() => void hands.act(move, roll)}
            >
              {rollName(roll)}
            </button>
          ))}
        </span>
      )}
      {!!text && (
        <details>
          <summary aria-label={"Leggi " + name}>Leggi</summary>
          {typeof text === "string" ? (
            <p className="written">{text}</p>
          ) : (
            <Passage value={text} />
          )}
        </details>
      )}
    </li>
  );
}

/** A spell is read only when it is opened. */
function SpellRow({
  spell,
  casting,
  data,
  hands,
  tally,
}: {
  spell: Spell;
  casting: Casting;
  data: Detail;
  hands: Hands;
  tally?: Tally;
}) {
  const entry = spellEntry(data, spell.name, spell.source);
  const [open, toggle] = useState(false);
  const [detail, set] = useState<Detail | null>();
  useEffect(() => {
    if (!open || !entry) return;
    let active = true;
    readDetail(entry)
      .then((found) => active && set(found))
      .catch(() => active && set(null));
    return () => {
      active = false;
    };
  }, [open, entry]);
  const label = spell.name + (spell.note ? ` (${spell.note})` : "");
  // Without its page a spell can still be announced and counted.
  if (!entry)
    return (
      <ul className="moves">
        <MoveRow
          move={{ name: label, rolls: [] }}
          hands={hands}
          tally={tally}
        />
      </ul>
    );
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{label}</summary>
      {open && detail && (
        <>
          <ul className="moves">
            <MoveRow
              move={spellMove(detail.record, casting, spell)}
              hands={hands}
              tally={tally}
            />
          </ul>
          <Reading data={detail} />
        </>
      )}
      {open && detail === undefined && <p>Caricamento…</p>}
      {open && detail === null && (
        <p role="alert">Il manuale non risponde. Riapri l’incantesimo.</p>
      )}
    </details>
  );
}

function Spells({
  casting,
  data,
  hands,
}: {
  casting: Casting;
  data: Detail;
  hands: Hands;
}) {
  return (
    <>
      <h4>{casting.name}</h4>
      <small>
        {[
          casting.dc && "CD " + casting.dc,
          casting.hit !== undefined && "Colpire " + signed(casting.hit),
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {casting.groups.map(({ label, uses, each, spells }) => {
        const shared =
          uses && !each
            ? { name: casting.name + " · " + label, uses }
            : undefined;
        return (
          <div className="spells" key={label}>
            <h5>
              {label} {shared && <Counter tally={shared} hands={hands} />}
            </h5>
            {spells.map((spell) => {
              const own = uses && each ? { name: spell.name, uses } : undefined;
              return (
                <div className="spell-row" key={spell.name + spell.note}>
                  <SpellRow
                    spell={spell}
                    casting={casting}
                    data={data}
                    hands={hands}
                    tally={own ?? shared}
                  />
                  {own && <Counter tally={own} hands={hands} />}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

type Facts = Pick<
  Creature,
  "checks" | "saves" | "skills" | "groups" | "castings" | "legendary"
>;
function Stats({
  facts,
  data,
  table,
  dice,
  token,
}: {
  facts: Facts;
  data?: Detail;
  table: Table;
  dice: Dice;
  token: Token;
}) {
  const [dc, setDc] = useState("");
  const hands = useHands(table, dice, token);
  const piece = token.position ? token.id : undefined;
  const legendary = { name: legendaryKey, uses: facts.legendary };
  const bonuses = (
    title: string,
    kind: "check" | "save",
    prefix: string,
    list: { name: string; bonus: number }[],
    short: boolean,
  ) =>
    list.length > 0 && (
      <>
        <h4>{title}</h4>
        <div className="saves">
          {list.map(({ name, bonus }) => (
            <button
              key={name}
              aria-label={`${prefix}${name} ${signed(bonus)}`}
              onClick={() =>
                void dice.roll({
                  label: prefix + name,
                  formula: d20(bonus),
                  kind,
                  piece,
                  dc: Number(dc) || undefined,
                })
              }
            >
              {short ? name.slice(0, 3) : name} {signed(bonus)}
            </button>
          ))}
        </div>
      </>
    );
  return (
    <>
      {facts.groups.map(({ name, moves }) => {
        const shared =
          name === legendaryKey && facts.legendary ? legendary : undefined;
        return (
          <section key={name}>
            <h4>
              {name} {shared && <Counter tally={shared} hands={hands} />}
            </h4>
            <ul className="moves">
              {moves.map((move, i) => (
                <MoveRow
                  key={i}
                  move={move}
                  hands={hands}
                  tally={shared}
                  cost={move.cost}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {data &&
        facts.castings.map((casting, i) => (
          <Spells key={i} casting={casting} data={data} hands={hands} />
        ))}
      {Object.keys(token.monster?.used ?? {}).length > 0 && (
        <button
          disabled={table.busy}
          onClick={() =>
            void table.call("use_creature", {
              piece: token.id,
              name: null,
              spent: 0,
            })
          }
        >
          Recupera tutti gli usi
        </button>
      )}
      <label className="dc">
        CD delle prove
        <input
          type="number"
          min={1}
          max={60}
          value={dc}
          placeholder="Nessuna"
          onChange={(e) => setDc(e.target.value)}
        />
      </label>
      {bonuses("Tiri salvezza", "save", "TS ", facts.saves, true)}
      {bonuses("Prove", "check", "Prova di ", facts.checks, true)}
      {bonuses("Abilità", "check", "", facts.skills, false)}
    </>
  );
}

/** The sheet of a creature, from the manual or written by the master. */
export function CreatureSheet({
  table,
  dice,
  token,
  place,
}: {
  table: Table;
  dice: Dice;
  token: Token;
  place: (ids: string[]) => void;
}) {
  const { monster } = token;
  const known = useCreature(monster?.entry);
  const block = blockOf(monster);
  async function copy() {
    const { used: _, ...sheet } = monster!;
    const { ok, data } = await table.call("add_creatures", {
      name: token.label.replace(/ \d{1,3}$/, ""),
      copies: 1,
      hits: token.maximum ?? 1,
      footprint: token.size ?? 1,
      sheet,
    });
    if (ok && Array.isArray(data)) place(data);
  }
  if (!monster) return null;
  return (
    <div className="creature">
      <h3>{token.label}</h3>
      {monster.entry && !known && <p>Caricamento della creatura…</p>}
      {known?.detail && known.facts && (
        <Linked data={known.detail}>
          <Stats
            facts={known.facts}
            data={known.detail}
            table={table}
            dice={dice}
            token={token}
          />
          <details>
            <summary>Scheda del manuale</summary>
            <Reading data={known.detail} />
          </details>
        </Linked>
      )}
      {known && !known.detail && (
        <p role="alert">Il manuale non risponde. Riapri la creatura.</p>
      )}
      {!monster.entry && (
        <>
          {block && (
            <Stats
              facts={invented(block)}
              table={table}
              dice={dice}
              token={token}
            />
          )}
          <CreatureForm
            key={JSON.stringify(monster.block) ?? ""}
            table={table}
            token={token}
            block={block}
          />
          <button disabled={table.busy} onClick={() => void copy()}>
            Aggiungi una copia
          </button>
        </>
      )}
    </div>
  );
}
