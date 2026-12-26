import { useEffect, useRef } from "react";
import { drawing, IconButton, type IconName } from "./board-icons";
import { stateOf } from "./board-piece";
import type { Table, Token } from "./board-table";
import type { Dice } from "./board-dice";
import type { Sittings } from "./board-session";
import { useArtwork } from "./catalog-art";

const coords = (p: Token["position"]) =>
  p ? p.x + 1 + " · " + (p.y + 1) : "Da collocare";

function Coin({ piece }: { piece: Token }) {
  const url = useArtwork(piece.art ?? "", !!piece.art);
  return (
    <span className="counter" aria-hidden="true">
      {url ? <img src={url} alt="" /> : piece.label.slice(0, 1)}
    </span>
  );
}

function Mark({ name }: { name: IconName }) {
  return (
    <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d={drawing(name)} />
    </svg>
  );
}

/** The round, who acts, and the pieces in their order. */
export function Turns({
  table,
  dice,
  sittings,
  selected,
  pick,
  point,
  place,
}: {
  table: Table;
  dice: Dice;
  sittings: Sittings;
  selected: string;
  pick: (id: string) => void;
  point: (id: string) => void;
  /** Puts pieces on the map with the next click. */
  place: (ids: string[]) => void;
}) {
  const { board, dm, busy, call } = table;
  const order = useRef<HTMLDivElement>(null);
  const now = board?.combat?.current;
  // With many pieces the one who acts may be out of the row.
  useEffect(() => {
    const row = order.current;
    const token = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && token)
      row.scrollLeft =
        token.offsetLeft - (row.clientWidth - token.offsetWidth) / 2;
  }, [now]);
  if (!board) return null;
  const fight = board.combat;
  const running = !!fight?.round;
  const active = board.tokens.find((t) => t.id === fight?.current);
  const ranks = new Map(fight?.order.map((row, i) => [row.id, { ...row, i }]));
  const ordered = [...board.tokens].sort(
    (a, b) =>
      (ranks.get(a.id)?.i ?? Infinity) - (ranks.get(b.id)?.i ?? Infinity) ||
      Number(!!b.party) - Number(!!a.party) ||
      a.label.localeCompare(b.label, "it", { numeric: true }),
  );
  const placed = board.tokens.filter((t) => t.position);
  const waiting = placed.filter((t) => !ranks.has(t.id) && t.state !== "down");
  const foes = waiting.filter((t) => !t.party);
  const own = waiting.filter((t) => t.mine && !dm);
  const missing = waiting.filter((t) => t.party).map((t) => t.label);
  const group = board.tokens.filter((t) => t.party && !t.position);
  const combat = (action: string) =>
    call("board_combat", {
      sid: fight?.sid,
      expected: board.version,
      action,
      piece: null,
    });
  const initiative = (pieces: Token[]) =>
    call("roll_initiative", {
      sid: fight?.sid,
      rid: crypto.randomUUID(),
      pieces: pieces.map((t) => t.id),
      style: dice.take(),
    });
  const playing = !!fight && !fight.paused;
  return (
    <>
      <div className="board-turn">
        <div className="turn-state">
          <h2>{running ? "Round " + fight.round : "Al tavolo"}</h2>
          <p role="status">
            {!fight
              ? dm
                ? sittings.paused
                  ? "Sessione sospesa"
                  : "Sessione da iniziare"
                : "Il master non ha ancora iniziato"
              : fight.paused
                ? "Sessione in pausa"
                : running
                  ? active
                    ? "Turno di " + active.label
                    : "Attendi il prossimo turno"
                  : ranks.size
                    ? "Iniziativa in corso"
                    : "Esplorazione"}
          </p>
          {running && active?.control && playing && (
            <p className="moved">
              Movimento · {(fight.moved ?? 0) * 5}
              {active.speed ? " di " + active.speed : ""} ft
            </p>
          )}
          {!running && ranks.size > 0 && missing.length > 0 && (
            <p className="moved">Mancano · {missing.join(", ")}</p>
          )}
        </div>
        <div
          className="turn-actions"
          role="group"
          aria-label="Comandi dei turni"
        >
          {!fight && dm && (
            <IconButton
              className="turn-primary"
              icon="play"
              label={
                sittings.paused ? "Riprendi la sessione" : "Inizia la sessione"
              }
              tip={
                (sittings.paused
                  ? "Riprendi la sessione"
                  : "Inizia la sessione") + ": servono iniziativa e PF"
              }
              disabled={busy}
              onClick={sittings.start}
            />
          )}
          {dm && playing && running && (
            <IconButton
              icon="previous"
              label="Turno precedente"
              disabled={busy}
              onClick={() => combat("previous")}
            />
          )}
          {playing && running && active && (dm || active.mine) && (
            <IconButton
              className="turn-primary"
              icon="turn"
              label={dm ? "Turno successivo" : "Fine del mio turno"}
              disabled={busy}
              onClick={() =>
                call("end_turn", {
                  sid: fight.sid,
                  piece: active.id,
                  round: fight.round,
                })
              }
            />
          )}
          {playing && own.length > 0 && (
            <IconButton
              className="turn-primary"
              icon="d20"
              label={running ? "Entra nello scontro" : "Tira l’iniziativa"}
              disabled={busy}
              onClick={() => initiative(own)}
            />
          )}
          {dm && playing && !running && foes.length > 0 && (
            <IconButton
              icon="d20"
              badge={foes.length}
              label={`Tira per le creature (${foes.length})`}
              tip={"Tira l’iniziativa delle creature"}
              disabled={busy}
              onClick={() => initiative(foes)}
            />
          )}
          {dm && playing && !running && ranks.size > 1 && (
            <IconButton
              className="turn-primary"
              icon="swords"
              label="Inizia scontro"
              disabled={busy}
              onClick={() => combat("start")}
            />
          )}
          {dm && playing && !running && ranks.size > 0 && (
            <IconButton
              icon="erase"
              label="Azzera iniziativa"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Azzerare le iniziative di tutte le pedine? I tiri rimarranno nella cronologia.",
                  )
                )
                  void call("clear_initiative", {
                    sid: fight.sid,
                    expected: board.version,
                  });
              }}
            />
          )}
          {dm && playing && running && (
            <IconButton
              icon="flag"
              label="Fine scontro"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Concludere lo scontro e tornare al movimento libero?",
                  )
                )
                  void combat("end");
              }}
            />
          )}
          {dm && group.length > 0 && (
            <IconButton
              icon="group"
              badge={group.length}
              label={`Colloca il gruppo (${group.length})`}
              tip="Colloca il gruppo sulla mappa"
              disabled={busy}
              onClick={() => place(group.map((t) => t.id))}
            />
          )}
        </div>
      </div>
      <div
        className="order"
        ref={order}
        role="group"
        aria-label="Pedine"
        onWheel={(e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {!board.tokens.length && (
          <p>
            {dm
              ? "Apri Pedine per portare qui personaggi e creature."
              : "Nessuna pedina visibile nelle zone rivelate."}
          </p>
        )}
        {ordered.map((t) => {
          const share =
            t.hp != null && t.maximum
              ? Math.min(1, Math.max(0, Number(t.hp) / t.maximum))
              : null;
          const unseen = dm && !!t.position && !t.position.shared;
          const details = [
            !dm && t.control && "La tua pedina",
            stateOf(t),
            unseen && "Nascosta ai giocatori",
            ...(t.conditions ?? []).map(
              (c) => c.name + (c.left ? " (" + c.left + ")" : ""),
            ),
            coords(t.position),
          ].filter(Boolean);
          return (
            <button
              className="board-token"
              key={t.id}
              data-piece={t.id}
              data-state={t.state ?? undefined}
              data-away={!t.position || undefined}
              data-party={t.party || undefined}
              data-tip={[t.label, ...details].join(" · ")}
              aria-pressed={t.id === selected}
              aria-current={t.id === fight?.current ? "step" : undefined}
              onPointerEnter={() => point(t.id)}
              onPointerLeave={() => point("")}
              onClick={() => pick(t.id)}
            >
              {ranks.has(t.id) && (
                <strong className="board-rank" aria-label="Iniziativa">
                  {ranks.get(t.id)?.score}
                </strong>
              )}
              <Coin piece={t} />
              <span className="participant">
                {/* Without the space "1" and "3/13" would be read as "13/13". */}
                <b>{t.label}</b>{" "}
                {t.hp != null && (
                  <span>
                    {t.hp + (t.maximum ? "/" + t.maximum : "") + " PF"}
                    {t.temp ? " (+" + t.temp + ")" : ""}
                  </span>
                )}
                {share !== null && (
                  <i style={{ width: share * 100 + "%" }} aria-hidden="true" />
                )}
                <small className="spoken">{details.join(" · ")}</small>
              </span>
              <span className="signs" aria-hidden="true">
                {unseen && <Mark name="unseen" />}
                {!t.position && <Mark name="put" />}
                {t.state === "down" && <Mark name="skull" />}
                {!!t.conditions?.length && <Mark name="condition" />}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
