import { useState, type ReactNode } from "react";
import { harm, isFormula } from "../../packages/domain/play";
import { Icon, IconButton } from "./board-icons";
import type { Table } from "./board-table";
import { styles, type Message } from "./rolls";

type Style = keyof typeof styles;
export type Spec = {
  label: string;
  formula: string;
  kind?: "roll" | "check" | "save" | "damage" | "heal";
  piece?: string;
  dc?: number;
  type?: string;
};
export type Attack = {
  label: string;
  bonus: number;
  harm?: string;
  type?: string;
  piece?: string;
  /** Instead of the pieces already aimed at. */
  targets?: string[];
};
/** How the next rolls are made, and against whom. */
export type Dice = {
  style: Style;
  setStyle: (style: Style) => void;
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
  targets: string[];
  aim: (id: string) => void;
  aimAt: (ids: string[]) => void;
  /** Reads the style once: advantage is not forgotten on the next roll. */
  take: () => Style;
  roll: (spec: Spec) => Promise<Message["result"] | undefined>;
  attack: (attack: Attack) => Promise<NonNullable<Message["result"]>[]>;
};

export function useDice(table: Table): Dice {
  const { call } = table;
  const [style, setStyle] = useState<Style>("normal");
  const [hidden, setHidden] = useState(false);
  const [chosen, aimAt] = useState<string[]>([]);
  // A target that left the map, or went out of sight, is no longer one.
  const targets = chosen.filter((id) =>
    table.board?.tokens.some((t) => t.id === id && t.position),
  );
  function take() {
    if (style !== "normal") setStyle("normal");
    return style;
  }
  const send = (args: Record<string, unknown>) =>
    call(
      "table_roll",
      { rid: crypto.randomUUID(), hidden, ...args },
      { quiet: true, refused: "Tiro non riuscito. Controlla dadi e bersagli." },
    );
  return {
    style,
    setStyle,
    hidden,
    setHidden,
    targets,
    aimAt,
    aim: (id) =>
      aimAt(
        targets.includes(id)
          ? targets.filter((other) => other !== id)
          : [...targets, id],
      ),
    take,
    async roll({ label, formula, kind = "roll", piece, dc, type }) {
      const single = /(^|[+-])1d20(?!\d)/i.test(formula);
      const { ok, data } = await send({
        label,
        formula,
        style: single ? take() : "normal",
        kind,
        piece: piece ?? null,
        dc: dc ?? null,
        harm_type: type || null,
      });
      return ok ? (data as Message["result"]) : undefined;
    },
    async attack({ label, bonus, harm, type, piece, targets: on = targets }) {
      const now = take();
      const results = [];
      for (const target of on.length ? on : [null]) {
        const { ok, data } = await send({
          label,
          formula: "1d20" + (bonus < 0 ? bonus : "+" + bonus),
          style: now,
          kind: "attack",
          piece: piece ?? null,
          target,
          harm: harm || null,
          harm_type: type || null,
        });
        if (ok && data) results.push(data as NonNullable<Message["result"]>);
      }
      return results;
    },
  };
}

const modes = [
  ["advantage", "better"],
  ["disadvantage", "worse"],
] as const;

/** Advantage, disadvantage and secrecy of the next roll. */
export function RollMode({ dm, dice }: { dm: boolean; dice: Dice }) {
  return (
    <div className="next-roll" role="group" aria-label="Modo del prossimo tiro">
      {modes.map(([key, icon]) => (
        <IconButton
          key={key}
          icon={icon}
          label={styles[key]}
          aria-pressed={dice.style === key}
          onClick={() => dice.setStyle(dice.style === key ? "normal" : key)}
        />
      ))}
      <IconButton
        icon="lock"
        label="Segreto"
        tip={
          "Segreto: " +
          (dm ? "lo vedono solo i master" : "lo vedete solo tu e il master")
        }
        aria-pressed={dice.hidden}
        onClick={() => dice.setHidden(!dice.hidden)}
      />
    </div>
  );
}

/** Above the sheet: the way to roll and the targets of an attack. */
export function DiceBar({ table, dice }: { table: Table; dice: Dice }) {
  return (
    <div className="dice-bar">
      <RollMode dm={table.dm} dice={dice} />
      <p>
        <Icon name="target" size={18} />{" "}
        {dice.targets.length ? (
          <>
            {dice.targets
              .map((id) => table.board?.tokens.find((t) => t.id === id)?.label)
              .join(", ")}
            <IconButton
              icon="close"
              label="Togli i bersagli"
              onClick={() => dice.aimAt([])}
            />
          </>
        ) : (
          "Nessun bersaglio"
        )}
      </p>
    </div>
  );
}

/** Dice that are not written on the sheet, such as the damage of a spell. */
export function FreeRoll({ dice, piece }: { dice: Dice; piece?: string }) {
  const [bad, warn] = useState(false);
  return (
    <form
      className="free-roll"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget,
          d = new FormData(form);
        const text = String(d.get("formula"));
        const kind = String(d.get("kind")) as NonNullable<Spec["kind"]>;
        const read = kind === "roll" ? null : harm(text);
        const formula = read?.formula ?? text.replace(/\s+/g, "");
        warn(!isFormula(formula));
        if (!isFormula(formula)) return;
        void dice
          .roll({
            label:
              String(d.get("label")).trim() ||
              { damage: "Danni", heal: "Cura", roll: "Tiro" }[
                kind as "damage" | "heal" | "roll"
              ],
            formula,
            kind,
            piece,
            type: kind === "damage" ? read?.type : undefined,
          })
          .then((done) => done && form.reset());
      }}
    >
      <label>
        Tiro libero
        <input name="formula" required maxLength={60} placeholder="8d6 fuoco" />
      </label>
      <label>
        Nome
        <input name="label" maxLength={80} placeholder="Palla di fuoco" />
      </label>
      <label>
        Tipo
        <select name="kind">
          <option value="damage">Danni</option>
          <option value="heal">Cura</option>
          <option value="roll">Altro</option>
        </select>
      </label>
      <IconButton type="submit" icon="d20" label="Tira" />
      {bad && <p role="alert">Scrivi i dadi, ad esempio 2d6+3.</p>}
    </form>
  );
}

/** Under a roll in the chat: the master turns it into hit points. */
export function Apply({
  table,
  dice,
  message,
}: {
  table: Table;
  dice: Dice;
  message: Message;
}): ReactNode {
  const { board, call, busy } = table;
  const detail = message.detail;
  const fight = board?.combat;
  if (!detail || !fight || fight.paused) return null;
  const healing = detail.kind === "heal";
  const amount =
    detail.damage?.total ??
    (["damage", "heal"].includes(detail.kind)
      ? message.result?.total
      : undefined);
  if (amount === undefined) return null;
  const label = (id: string) =>
    board?.tokens.find((t) => t.id === id)?.label ?? "Pedina ritirata";
  const done = Object.entries(detail.applied ?? {});
  const on = (detail.target ? [detail.target] : dice.targets).filter(
    (id) => !detail.applied?.[id] && detail.applied?.[id] !== 0,
  );
  async function apply(share: string) {
    for (const piece of on) {
      const { ok } = await call("apply_roll", {
        sid: fight!.sid,
        author: message.sender,
        request: message.request,
        piece,
        share,
      });
      if (!ok) return;
      // The next piece waits for the lock of the page to be free.
      await new Promise((next) => setTimeout(next));
    }
  }
  const names = on.length === 1 ? label(on[0]) : on.length + " bersagli";
  return (
    <div className="apply">
      {done.map(([id, points]) => (
        <small key={id}>
          {label(id)} {healing ? "+" : "−"}
          {points} PF
        </small>
      ))}
      {on.length > 0 ? (
        <>
          <button
            disabled={busy}
            aria-label={`${healing ? "Cura" : "Applica"} ${amount} a ${names}`}
            data-tip={`${healing ? "Cura" : "Applica"} ${amount} a ${names}`}
            onClick={() => apply("full")}
          >
            <Icon name={healing ? "heal" : "hurt"} size={18} /> {amount}
          </button>
          {!healing && (
            <>
              <button
                disabled={busy}
                aria-label="Metà"
                data-tip="Metà danno"
                onClick={() => apply("half")}
              >
                ½
              </button>
              <button
                disabled={busy}
                aria-label="Doppio"
                data-tip="Danno doppio"
                onClick={() => apply("double")}
              >
                ×2
              </button>
              <small>{names}</small>
            </>
          )}
        </>
      ) : (
        !done.length && <small>Scegli i bersagli per applicare i PF.</small>
      )}
    </div>
  );
}
