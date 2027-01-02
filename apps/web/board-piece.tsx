import { useState, type FormEvent } from "react";
import {
  blockOf,
  creature,
  blastOf,
  invented,
  legendaryKey,
  type Blast,
  type Creature,
} from "../../packages/domain/creature";
import { conditions, harm } from "../../packages/domain/play";
import { blastsOf } from "./board-area";
import { useCreature, useHands, type Tally } from "./board-creature-sheet";
import { RollMode, type Dice } from "./board-dice";
import { Icon, IconButton, type IconName } from "./board-icons";
import { forPieces, layerItem, layerOf } from "./board-layers";
import { BarActions, lines, type Item, type Popup } from "./board-menu";
import {
  sessionOf,
  type Condition,
  type Table,
  type Token,
} from "./board-table";
import { rows, signed } from "./sheet-details";
import type { Sheet } from "./sheets";

const states: Record<string, string> = {
  bloodied: "Ferito",
  down: "A terra",
};
export const stateOf = (piece: Token) =>
  piece.state ? (states[piece.state] ?? "") : "";

/** Hit points written by hand. */
export function Points({
  dm,
  busy,
  write,
}: {
  dm: boolean;
  busy: boolean;
  write: (kind: string, points: number) => Promise<{ ok: boolean }>;
}) {
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    void write(
      button?.value || "damage",
      Number(new FormData(form).get("points")),
    ).then(({ ok }) => {
      if (ok) form.reset();
    });
  };
  const kinds: [string, string, IconName][] = [
    ["damage", "Danno", "hurt"],
    ["heal", "Cura", "heal"],
    ["temp", "Temporanei", "shield"],
    ...(dm ? ([["correction", "Imposta", "write"]] as const) : []),
  ].map(([value, label, icon]) => [value, label, icon as IconName]);
  return (
    <form className="points" onSubmit={send}>
      <input
        aria-label="Punti ferita"
        name="points"
        type="number"
        required
        min={0}
        max={1000}
        placeholder="PF"
        inputMode="numeric"
      />
      {kinds.map(([value, label, icon]) => (
        <IconButton
          key={value}
          type="submit"
          value={value}
          icon={icon}
          label={label}
          disabled={busy}
          className={value}
        />
      ))}
    </form>
  );
}

const wounds =
  ({ board, call }: Table, piece: string) =>
  (kind: string, points: number) =>
    call(
      "table_points",
      { sid: sessionOf(board), piece, rid: crypto.randomUUID(), kind, points },
      { refused: "Controlla il valore e i PF scritti sulla scheda." },
    );

export type Marking = {
  name: string;
  present: boolean;
  note: string | null;
  turns: number | null;
};
/** One press adds a condition, another takes it away. */
export function Conditions({
  busy,
  present,
  mark,
}: {
  busy: boolean;
  present: Condition[];
  mark: (marking: Marking) => Promise<{ ok: boolean }>;
}) {
  const [note, write] = useState("");
  const [turns, last] = useState("");
  const [other, name] = useState("");
  const change = (name: string, on: boolean) =>
    mark({
      name,
      present: on,
      note: (on && note.trim()) || null,
      turns: (on && Number(turns)) || null,
    }).then(({ ok }) => {
      if (!ok || !on) return;
      write("");
      last("");
    });
  const own = present.map((c) => c.name).filter((c) => !conditions.includes(c));
  return (
    <div className="conditions">
      <div className="chips" role="group" aria-label="Condizioni">
        {[...conditions, ...own].map((label) => {
          const now = present.find((c) => c.name === label);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={!!now}
              onClick={() => void change(label, !now)}
            >
              {label}
              {now?.left && " · " + now.left}
            </button>
          );
        })}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void change(other.trim(), true).then(() => name(""));
        }}
      >
        <p>Prima di sceglierne una puoi indicare</p>
        <label className="half">
          Nota
          <input
            value={note}
            maxLength={60}
            placeholder="Incantesimo, livello…"
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <label className="half">
          Durata in turni
          <input
            type="number"
            value={turns}
            min={1}
            max={100}
            placeholder="Senza fine"
            onChange={(e) => last(e.target.value)}
          />
        </label>
        <label>
          Altra condizione
          <input
            value={other}
            required
            maxLength={40}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <IconButton
          type="submit"
          icon="plus"
          label="Aggiungi"
          disabled={busy}
        />
      </form>
    </div>
  );
}

/** What a character has in hand, as written on its sheet. */
const weaponry = ({ fields }: Sheet["data"]) =>
  rows(fields, "Arma o trucchetto").flatMap((row) => {
    const hit = fields[row + " · Bonus o CD"] ?? "";
    const damage = fields[row + " · Danno e tipo"] ?? "";
    return /^\s*[+-]?\d{1,2}\s*$/.test(hit)
      ? [
          {
            name: fields[row + " · Nome"] || "Senza nome",
            bonus: Number(hit),
            damage,
            read: harm(damage),
          },
        ]
      : [];
  });

type Strike = {
  table: Table;
  /** Everyone aimed at makes a save. */
  burst: (blast: Blast, tally?: Tally) => void;
  dice: Dice;
  attacker: Token;
  close: () => void;
};
function Weapons({
  dice,
  attacker,
  sheet,
  close,
  burst,
}: Strike & { sheet: Sheet }) {
  const list = weaponry(sheet.data);
  const blasts = blastsOf(sheet.data.fields);
  return (
    <>
      {list.map(({ name, bonus, damage, read }, i) => (
        <button
          key={i}
          type="button"
          className="strike"
          aria-label={"Attacca con " + name}
          onClick={() => {
            close();
            void dice.attack({
              label: name,
              bonus,
              harm: read?.formula,
              type: read?.type,
              piece: attacker.id,
            });
          }}
        >
          <Icon name="attack" size={20} />
          <span>{name}</span>
          <small>
            {signed(bonus)}
            {damage && " · " + damage}
          </small>
        </button>
      ))}
      {blasts.map((blast, i) => (
        <button
          key={"blast" + i}
          type="button"
          className="strike"
          aria-label={"Attacca con " + blast.label}
          onClick={() => {
            close();
            burst(blast);
          }}
        >
          <Icon name="blast" size={20} />
          <span>{blast.label}</span>
          <small>
            TS {blast.ability} CD {blast.dc} · {blast.formula}
          </small>
        </button>
      ))}
      {!list.length && !blasts.length && (
        <p>La scheda non ha attacchi da tirare.</p>
      )}
    </>
  );
}

function Moves({ table, dice, attacker, close, burst }: Strike) {
  const { monster } = attacker;
  const known = useCreature(monster?.entry);
  const hands = useHands(table, dice, attacker);
  const block = blockOf(monster);
  const facts: Pick<Creature, "groups"> | undefined = monster?.entry
    ? known?.detail
      ? creature(known.detail.record)
      : undefined
    : block && invented(block);
  if (monster?.entry && !known) return <p>Caricamento della creatura…</p>;
  // The uses of legendary actions are counted on the sheet.
  const list = (facts?.groups ?? [])
    .filter((group) => group.name !== legendaryKey)
    .flatMap((group) => group.moves)
    .filter((move) => move.hit !== undefined || move.save);
  return (
    <>
      {list.map((move, i) => {
        const tally = move.limit && {
          name: move.name,
          uses: move.limit.uses,
        };
        return (
          <button
            key={i}
            type="button"
            className="strike"
            disabled={hands.busy || (!!tally && !hands.left(tally))}
            aria-label={"Attacca con " + move.name}
            onClick={() => {
              close();
              const blast = blastOf(move);
              if (blast) return burst(blast, tally);
              void hands.act(move).then(() => tally && hands.spend(tally, 1));
            }}
          >
            <Icon name="attack" size={20} />
            <span>{move.name}</span>
            <small>
              {[
                move.hit !== undefined && signed(move.hit),
                move.save && `TS ${move.save.ability} CD ${move.save.dc}`,
                move.rolls[0]?.formula,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </button>
        );
      })}
      {!list.length && <p>Nessun attacco sulla scheda di questa creatura.</p>}
    </>
  );
}

/** Where the piece stands, for who does not use the mouse. */
function Square({
  table,
  token,
  close,
}: {
  table: Table;
  token: Token;
  close: () => void;
}) {
  const { board, busy, call } = table;
  if (!board) return null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        void call("board_place", {
          scene: board.generation,
          pieces: [token.id],
          cx: Number(d.get("x")) - 1,
          cy: Number(d.get("y")) - 1,
        }).then(({ ok }) => ok && close());
      }}
    >
      {(
        [
          ["x", "Colonna", board.width],
          ["y", "Riga", board.height],
        ] as const
      ).map(([axis, label, length]) => (
        <label key={axis}>
          {label}
          <input
            name={axis}
            required
            type="number"
            min={1}
            max={Math.floor(length / board.step)}
            defaultValue={token.position ? token.position[axis] + 1 : undefined}
          />
        </label>
      ))}
      <IconButton
        type="submit"
        icon="put"
        label="Colloca pedina"
        disabled={busy}
      />
    </form>
  );
}

function Retouch({
  table,
  token,
  close,
}: {
  table: Table;
  token: Token;
  close: () => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        void table
          .call("edit_creature", {
            piece: token.id,
            name: d.get("name"),
            top: Number(d.get("top")),
            armor: d.get("armor") ? Number(d.get("armor")) : null,
          })
          .then(({ ok }) => ok && close());
      }}
    >
      <label>
        Nome mostrato
        <input name="name" required maxLength={80} defaultValue={token.label} />
      </label>
      <label>
        PF massimi
        <input
          name="top"
          type="number"
          required
          min={1}
          max={9999}
          defaultValue={token.maximum ?? undefined}
        />
      </label>
      <label>
        CA
        <input
          name="armor"
          type="number"
          min={0}
          max={40}
          defaultValue={token.ac ?? undefined}
        />
      </label>
      <IconButton
        type="submit"
        icon="check"
        label="Salva creatura"
        disabled={table.busy}
      />
    </form>
  );
}

export type Hold = {
  table: Table;
  dice: Dice;
  sheets?: Sheet[];
  /** Who strikes when another piece is pointed. */
  attacker?: Token;
  /** The master moves the chosen piece without walls and distances. */
  free: boolean;
  setFree: (free: boolean) => void;
  place: (ids: string[]) => void;
  /** The next piece pressed is the one to strike. */
  strike: (token: Token) => void;
  /** Rolls the damage and asks the targets for a save. */
  burst: (blast: Blast, targets: string[], tally?: Tally) => void;
  /** Adds a piece to those already chosen. */
  join?: (token: Token) => void;
  /** Opens the sheet of the piece in the panel. */
  read: (token: Token) => void;
  forget: () => void;
};

/** Everything that can be done with a piece: all in the bar, a few in the menu. */
export function pieceItems(token: Token, hold: Hold): Item[] {
  const { table, dice, sheets, attacker, free, setFree } = hold;
  const { place, strike, read, forget } = hold;
  const { board, dm, busy, call } = table;
  if (!board) return [];
  const fight = board.combat;
  const running = !!fight?.round;
  const playing = !!fight && !fight.paused;
  const rank = fight?.order.findIndex((row) => row.id === token.id) ?? -1;
  const ranked = rank >= 0;
  const pos = token.position;
  const creature = !!token.monster;
  const aimed = dice.targets.includes(token.id);
  const mine = token.mine && !dm;
  const combat = (action: string, more: object = {}) =>
    void call("board_combat", {
      sid: fight?.sid,
      expected: board.version,
      action,
      piece: token.id,
      ...more,
    });
  const turn = (spot: number) =>
    void call("set_turn", {
      sid: fight?.sid,
      expected: board.version,
      piece: token.id,
      spot,
    });
  const act = (action: string) =>
    void call("board_action", {
      expected: board.version,
      action,
      piece: token.id,
    });
  // Against the pointed piece, or together with the others already aimed at.
  const against =
    attacker && attacker.id !== token.id
      ? aimed
        ? dice.targets
        : [token.id]
      : dice.targets;
  const striker = attacker ?? token;
  const weapons =
    striker.sheet && sheets?.find((s) => s.sheet_id === striker.sheet);
  const legible =
    (creature && dm) || !!sheets?.some((s) => s.sheet_id === token.sheet);
  const armed =
    !!pos &&
    striker.control &&
    !!striker.position &&
    (striker.monster ? dm : !!weapons && !weapons.readOnly);
  const pointed = striker.id !== token.id || against.length > 0;
  return lines(
    armed &&
      !pointed && {
        label: "Attacca…",
        icon: "swords",
        menu: true,
        part: "fight",
        run: () => strike(token),
      },
    armed &&
      pointed && {
        label: "Attacca con " + striker.label,
        icon: "swords",
        menu: true,
        part: "fight",
        panel: (close) => {
          const aimedDice: Dice = {
            ...dice,
            attack: (attack) => {
              // The damage goes to the same pieces, from the chat.
              dice.aimAt(against);
              return dice.attack({ ...attack, targets: against });
            },
          };
          const blow = {
            table,
            attacker: striker,
            close,
            dice: aimedDice,
            burst: (blast: Blast, tally?: Tally) =>
              hold.burst(blast, against, tally),
          };
          return (
            <div className="strikes">
              {weapons ? (
                <Weapons {...blow} sheet={weapons} />
              ) : (
                <Moves {...blow} />
              )}
              <RollMode dm={dm} dice={dice} />
            </div>
          );
        },
      },
    !!pos &&
      !mine && {
        label: aimed ? "Togli dai bersagli" : "Prendi di mira",
        icon: "target",
        menu: true,
        part: "fight",
        checked: aimed,
        run: () => dice.aim(token.id),
      },
    dm &&
      !!pos &&
      !!hold.join && {
        label: "Aggiungi alla selezione",
        icon: "group",
        menu: true,
        run: () => hold.join?.(token),
      },
    token.control &&
      token.state === "down" &&
      !creature && {
        label: "Tiro contro la morte",
        icon: "skull",
        part: "fight",
        lit: true,
        disabled: busy,
        run: () =>
          void call(
            "death_save",
            { rid: crypto.randomUUID(), piece: token.id },
            { refused: "Il personaggio è già stabile, in piedi o morto." },
          ),
      },
    (dm || token.mine) &&
      playing &&
      !!pos &&
      !ranked && {
        label: running ? "Entra nello scontro" : "Tira iniziativa",
        icon: "d20",
        part: "turn",
        disabled: busy,
        run: () =>
          void call("roll_initiative", {
            sid: fight.sid,
            rid: crypto.randomUUID(),
            pieces: [token.id],
            style: dice.take(),
          }),
      },
    token.control &&
      (playing || dm) && {
        // The bar has a field of its own for them.
        label: "Punti ferita",
        icon: "hurt",
        menu: true,
        apart: true,
        hint:
          token.hp != null
            ? token.hp + (token.maximum ? "/" + token.maximum : "")
            : undefined,
        panel: () => (
          <Points dm={dm} busy={busy} write={wounds(table, token.id)} />
        ),
      },
    token.control && {
      label: "Condizioni",
      icon: "condition",
      part: "state",
      hint: token.conditions?.length
        ? String(token.conditions.length)
        : undefined,
      panel: () => (
        <Conditions
          busy={busy}
          present={token.conditions ?? []}
          mark={(marking) =>
            call("board_condition", { piece: token.id, ...marking })
          }
        />
      ),
    },
    token.control &&
      !!pos &&
      token.torch !== undefined &&
      (!!board?.fog?.dark || token.torch) && {
        label: token.torch ? "Spegni la torcia" : "Accendi la torcia",
        icon: "torch",
        menu: true,
        part: "sight",
        checked: token.torch,
        // The torch of a hidden creature would give it away.
        hint:
          dm && !token.party && !pos.shared
            ? "nascosta, non fa luce"
            : undefined,
        disabled: busy,
        run: () =>
          void call("set_torch", { piece: token.id, lit: !token.torch }),
      },
    dm &&
      token.companion !== undefined && {
        label: token.companion ? "Togli dal gruppo" : "Fai entrare nel gruppo",
        icon: "group",
        menu: true,
        part: "sight",
        disabled: busy,
        run: () =>
          void call("set_companion", {
            piece: token.id,
            joined: !token.companion,
          }),
      },
    // Only where what was seen stays on the map.
    dm &&
      token.party &&
      !!board?.fog?.dark &&
      !!board.fog.recall && {
        label: "Azzera le zone esplorate",
        icon: "past",
        menu: true,
        part: "sight",
        disabled: busy,
        run: () => {
          if (
            confirm(
              "Azzerare ciò che " +
                token.label +
                " ha esplorato in questa mappa? Resta in vista solo ciò che vede ora.",
            )
          )
            void call("forget_seen", { piece: token.id });
        },
      },
    legible && {
      label: "Apri la scheda",
      icon: "sheet",
      menu: true,
      part: "state",
      run: () => read(token),
    },
    dm &&
      !!pos && {
        label: pos.shared ? "Nascondi agli altri" : "Mostra agli altri",
        icon: pos.shared ? "unseen" : "eye",
        menu: true,
        part: "sight",
        disabled: busy,
        run: () => act("share"),
      },
    dm &&
      !!pos &&
      layerItem(layerOf(token), forPieces, busy, () => act("share")),
    dm &&
      !!pos && {
        label: "Sposta ignorando muri e distanze",
        icon: "ghost",
        part: "place",
        checked: free,
        run: () => setFree(!free),
      },
    dm &&
      !pos && {
        label: "Colloca sulla mappa",
        icon: "put",
        menu: true,
        part: "place",
        apart: true,
        lit: true,
        disabled: busy,
        run: () => place([token.id]),
      },
    dm &&
      playing &&
      !!pos &&
      running &&
      ranked && {
        label: "Anticipa nell’ordine",
        icon: "up",
        part: "turn",
        disabled: busy || !rank,
        run: () => turn(rank - 1),
      },
    dm &&
      playing &&
      !!pos &&
      running &&
      ranked && {
        label: "Posticipa nell’ordine",
        icon: "later",
        part: "turn",
        disabled: busy || rank === fight.order.length - 1,
        run: () => turn(rank + 1),
      },
    dm &&
      playing &&
      !!pos &&
      running &&
      ranked && {
        label: "Togli dallo scontro",
        icon: "flag",
        part: "turn",
        disabled: busy,
        run: () => combat("leave"),
      },
    dm &&
      playing &&
      !!pos &&
      !running && {
        label: "Iniziativa a mano",
        icon: "order",
        part: "turn",
        panel: (close) => (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              combat("initiative", {
                points: Number(new FormData(e.currentTarget).get("score")),
                rid: crypto.randomUUID(),
              });
              close();
            }}
          >
            <label>
              Valore
              <input name="score" type="number" required min={-20} max={60} />
            </label>
            <IconButton
              type="submit"
              icon="check"
              label="Scrivi iniziativa"
              disabled={busy}
            />
          </form>
        ),
      },
    dm && {
      label: "Casella precisa",
      icon: "grid",
      part: "place",
      panel: (close) => <Square table={table} token={token} close={close} />,
    },
    dm &&
      creature && {
        label: "Modifica creatura",
        icon: "manage",
        part: "state",
        panel: (close) => <Retouch table={table} token={token} close={close} />,
      },
    dm &&
      !!pos && {
        label: "Ritira dalla mappa",
        icon: "leave",
        part: "remove",
        disabled: busy || (running && ranked),
        run: () => act("remove"),
      },
    dm && {
      label: "Elimina pedina",
      icon: "trash",
      part: "remove",
      danger: true,
      disabled: busy || (running && ranked),
      run: () => {
        if (
          confirm(
            creature
              ? "Eliminare " + token.label + " dalla campagna?"
              : "Togliere la pedina di " + token.label + "? La scheda resta.",
          )
        )
          void call("remove_piece", { piece: token.id }).then(
            ({ ok }) => ok && forget(),
          );
      },
    },
  );
}

/** The chosen piece, under the map: what is needed most is one press away. */
export function PieceBar({
  token,
  hold,
  open,
}: {
  token: Token;
  hold: Hold;
  open: (popup: Popup) => void;
}) {
  const { table, forget } = hold;
  const { busy, call, board, dm } = table;
  const items = pieceItems(token, hold);
  const playing = !!board?.combat && !board.combat.paused;
  return (
    <section className="piece-card" aria-label={"Pedina " + token.label}>
      <div className="who">
        <h3>{token.label}</h3>
        <small>
          {[
            token.hp != null &&
              token.hp + (token.maximum ? "/" + token.maximum : "") + " PF",
            token.temp && "+" + token.temp,
            token.ac != null && "CA " + token.ac,
            token.speed && token.speed + " ft",
            stateOf(token) ||
              (token.state === "fine" && token.hp == null && "In forze"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
      {token.control && (playing || dm) && (
        <Points
          key={token.id}
          dm={dm}
          busy={busy}
          write={wounds(table, token.id)}
        />
      )}
      <BarActions items={items} about={{ piece: token.id }} open={open} />
      {!!token.conditions?.length && (
        <ul className="marks">
          {token.conditions.map((c) => (
            <li key={c.name}>
              {c.name}
              {c.note && " · " + c.note}
              {c.left && " · " + (c.left === 1 ? "1 turno" : c.left + " turni")}
              {token.control && (
                <IconButton
                  icon="close"
                  label={"Togli " + c.name}
                  disabled={busy}
                  onClick={() =>
                    call("board_condition", {
                      piece: token.id,
                      name: c.name,
                      present: false,
                      note: null,
                      turns: null,
                    })
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <IconButton
        className="dismiss"
        icon="close"
        label="Lascia la pedina"
        shortcut="Esc"
        onClick={forget}
      />
    </section>
  );
}
