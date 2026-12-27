import type { ReactNode } from "react";
import { throwDice, replay } from "./dice";

type Group = { sides: number; dice: number[]; sign?: number; kept?: number };
export type Outcome = {
  dice: number[];
  bonus: number;
  total: number;
  groups?: Group[];
  natural?: number | null;
};
export type Detail = {
  kind: string;
  formula?: string;
  piece?: string;
  who?: string;
  target?: string;
  aim?: string;
  dc?: number;
  outcome?: string;
  type?: string;
  damage?: Outcome & { formula: string };
  applied?: Record<string, number>;
  /** Everyone inside an area makes a save against the same damage. */
  area?: {
    ability: string;
    dc: number;
    half: boolean;
    targets: string[];
    /** Players read the die and the total only of their own piece. */
    saves: Record<string, { ok: boolean; die?: number; total?: number }>;
  };
};
export type Message = {
  sender: string;
  request: string;
  sent: string;
  content: string;
  whispered: boolean;
  mode: "normal" | "advantage" | "disadvantage";
  result: Outcome | null;
  detail?: Detail | null;
  name?: string | null;
};

export const styles = {
  normal: "Normale",
  advantage: "Vantaggio",
  disadvantage: "Svantaggio",
};
const outcomes: Record<string, string> = {
  hit: "Colpito",
  crit: "Colpo critico",
  miss: "Mancato",
  success: "Riuscito",
  failure: "Fallito",
  stable: "Stabile",
  dead: "Terzo fallimento",
  awake: "Di nuovo in piedi con 1 PF",
};

/** Throws on the page the dice that the database has rolled. */
export function show(message: Message, at?: { x: number; y: number }) {
  const { result, detail } = message;
  if (!result) return;
  const first = result.groups?.[0];
  if (!detail || !first) return replay(message.content, result, at);
  throwDice({
    sides: first.sides,
    dice: first.dice,
    bonus: result.bonus,
    total: result.total,
    kept: first.kept ?? undefined,
    at,
  });
}

function Dice({ roll }: { roll: Outcome }) {
  const { bonus, total } = roll;
  return (
    <>
      [{roll.dice.join(", ")}] {bonus > 0 ? "+" + bonus : bonus || ""} ={" "}
      <strong>{total}</strong>
    </>
  );
}

/** One message: words, or a roll with what it was for. */
export function Entry({
  message: m,
  children,
}: {
  message: Message;
  children?: ReactNode;
}) {
  const d = m.detail;
  if (!m.result) return <p>{m.content}</p>;
  if (!d)
    return (
      <>
        <p>{m.content}</p>
        <p>
          {styles[m.mode]} · <Dice roll={m.result} />
        </p>
      </>
    );
  return (
    <div className="roll-card" data-outcome={d.outcome}>
      <p>
        {d.who && <b>{d.who} · </b>}
        {m.content}
        {d.aim && <> contro {d.aim}</>}
      </p>
      <p>
        {m.mode !== "normal" && styles[m.mode] + " · "}
        <Dice roll={m.result} />
        {d.dc && " · CD " + d.dc}
        {!d.damage && d.type && " " + d.type}
        {d.outcome && <em> · {outcomes[d.outcome] ?? d.outcome}</em>}
      </p>
      {d.damage && (
        <p>
          Danni · <Dice roll={d.damage} /> {d.type}
        </p>
      )}
      {d.area && (
        <p>
          TS {d.area.ability} CD {d.area.dc}
          {d.area.half && " · metà se riesce"}
        </p>
      )}
      {children}
    </div>
  );
}
