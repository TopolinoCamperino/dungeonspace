import {
  createContext,
  useContext,
  useId,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { Voice } from "./sheet-book";

/** Opens the page of the manual about a name written on the sheet. */
export const ReadVoice = createContext<(entry: string) => void>(() => {});

export function Term({ voice, children }: { voice?: Voice; children: string }) {
  const read = useContext(ReadVoice);
  if (!voice) return <span className="term">{children}</span>;
  return (
    <button
      type="button"
      className="term"
      title="Leggi la voce del manuale"
      onClick={() => read(voice.entry)}
    >
      {children}
    </button>
  );
}

export function Panel({
  title,
  aside,
  wide,
  children,
}: {
  title: string;
  aside?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={wide ? "panel wide" : "panel"} aria-labelledby={id}>
      <div className="panel-title">
        <h4 id={id}>{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Tiles({
  label,
  items,
}: {
  label: string;
  items: [name: string, value: string, note?: string][];
}) {
  return (
    <dl className="tiles" aria-label={label}>
      {items.map(([name, value, note]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value || "—"}</dd>
          {note && <dd className="tile-note">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Uses still available, readable without colour: full, empty and a number. */
export function Pips({
  left,
  total,
  mark = "●",
}: {
  left: number;
  total: number;
  mark?: string;
}) {
  return (
    <span className="pips">
      {total <= 12 && (
        <span aria-hidden="true">
          {mark.repeat(left)}
          <i>{"○".repeat(Math.max(0, total - left))}</i>
        </span>
      )}
      <b>
        {left}/{total}
      </b>
    </span>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  const filled = items.filter(([, value]) => value);
  if (!filled.length) return null;
  return (
    <dl className="facts">
      {filled.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type Power = {
  name: string;
  voice?: Voice;
  meta?: string;
  note?: string;
};
export function Powers({ items, empty }: { items: Power[]; empty?: string }) {
  if (!items.length) return empty ? <p className="empty">{empty}</p> : null;
  return (
    <ul className="powers">
      {items.map(({ name, voice, meta, note }, i) => (
        <li key={name + i}>
          <Term voice={voice}>{name}</Term>
          {meta && <small>{meta}</small>}
          {note && <p>{note}</p>}
        </li>
      ))}
    </ul>
  );
}

export type Roll = (
  name: string,
  bonus: number,
  event: MouseEvent<HTMLElement>,
) => void;

const ranks = [
  ["○", "senza competenza"],
  ["●", "competenza"],
  ["◆", "maestria"],
];
export function Check({
  name,
  label = name,
  rank,
  bonus,
  roll,
}: {
  name: string;
  label?: string;
  rank: number;
  bonus: number;
  roll?: Roll;
}) {
  const [mark, meaning] = ranks[rank] ?? ranks[0];
  const content = (
    <>
      <span aria-hidden="true" className={rank ? "rank" : "rank none"}>
        {mark}
      </span>
      <span>
        {label}
        <span className="unseen">, {meaning}</span>
      </span>
      <b>{bonus >= 0 ? "+" + bonus : bonus}</b>
    </>
  );
  return roll ? (
    <button
      type="button"
      className="check"
      title="Tira 1d20"
      onClick={(event) => roll(name, bonus, event)}
    >
      {content}
    </button>
  ) : (
    <div className="check">{content}</div>
  );
}
export function Legend() {
  return (
    <p className="legend">
      {ranks.map(([mark, meaning]) => (
        <span key={mark}>
          <span aria-hidden="true">{mark}</span> {meaning}
        </span>
      ))}
    </p>
  );
}
