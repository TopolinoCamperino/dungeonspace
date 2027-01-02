import { useEffect, useRef, useState, type PointerEvent } from "react";
import { drawing, Icon, IconButton, type IconName } from "./board-icons";
import type { Popup } from "./board-menu";
import { stateOf } from "./board-piece";
import type { Table, Token } from "./board-table";
import type { Dice } from "./board-dice";
import type { Sittings } from "./board-session";
import { useArtwork } from "./catalog-art";

const coords = (p: Token["position"]) => p && p.x + 1 + " · " + (p.y + 1);

/** Copies of one creature, told apart by the number after the name. */
export const kindOf = (piece: Token) =>
  piece.party || piece.mine ? "" : piece.label.replace(/ \d+$/, "");
/** Three copies or more take one place, the others their own. */
export function packs(pieces: Token[]) {
  const all: { name: string; pieces: Token[] }[] = [];
  for (const piece of pieces) {
    const kind = kindOf(piece);
    const same = kind ? pieces.filter((t) => kindOf(t) === kind) : [];
    if (same.length < 3) all.push({ name: piece.label, pieces: [piece] });
    else if (same[0] === piece) all.push({ name: kind, pieces: same });
  }
  return all;
}

export function Coin({
  piece,
  face,
}: {
  piece: Pick<Token, "label" | "art">;
  face?: string;
}) {
  const url = useArtwork(piece.art ?? "", !face && !!piece.art) ?? face;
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
  open,
  faces,
}: {
  table: Table;
  dice: Dice;
  sittings: Sittings;
  selected: string[];
  /** With Shift the piece joins those already chosen. */
  pick: (id: string, more: boolean) => void;
  point: (ids: string[]) => void;
  open: (popup: Popup) => void;
  /** The portraits, by sheet. */
  faces: Map<string, string>;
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
  // The piece pulled along the order, and the place where it would go.
  const [pull, drag] = useState<{ id: string; spot: number }>();
  const pressed = useRef<{ id: string; x: number } | null>(null);
  const dropped = useRef(false);
  // Moving in the page takes the focus away from a piece moved with the keys.
  const held = useRef("");
  const places = board?.combat?.order.map((row) => row.id).join();
  useEffect(() => {
    if (!held.current) return;
    order.current
      ?.querySelector<HTMLElement>(`[data-piece="${CSS.escape(held.current)}"]`)
      ?.focus();
    held.current = "";
  }, [places]);
  if (!board) return null;
  const fight = board.combat;
  const running = !!fight?.round;
  const active = board.tokens.find((t) => t.id === fight?.current);
  const ranks = new Map(fight?.order.map((row, i) => [row.id, { ...row, i }]));
  const ordered = board.tokens
    .filter((t) => t.position)
    .sort(
      (a, b) =>
        (ranks.get(a.id)?.i ?? Infinity) - (ranks.get(b.id)?.i ?? Infinity) ||
        Number(!!b.party) - Number(!!a.party) ||
        a.label.localeCompare(b.label, "it", { numeric: true }),
    );
  const placed = board.tokens.filter((t) => t.position);
  const waiting = placed.filter((t) => !ranks.has(t.id) && t.state !== "down");
  // The master rolls for its own characters too, also those of the group.
  const foes = waiting.filter((t) => !t.party || t.companion);
  const own = waiting.filter((t) => t.mine && !dm);
  const missing = waiting
    .filter((t) => t.party && !t.companion)
    .map((t) => t.label);
  const away = dm ? board.tokens.filter((t) => !t.position) : [];
  // In a fight everyone in the order has a place, copies too.
  const row = [
    ...ordered
      .filter((t) => ranks.has(t.id))
      .map((t) => ({ name: t.label, pieces: [t] })),
    ...packs(ordered.filter((t) => !ranks.has(t.id))),
  ];
  const below = (element: Element, list: Popup["list"]) => {
    const box = element.getBoundingClientRect();
    open({ x: box.left, y: box.bottom, list });
  };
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
  const sortable = dm && playing && running && ranks.size > 1;
  const seat = (id: string, spot: number) =>
    call("set_turn", {
      sid: fight?.sid,
      expected: board.version,
      piece: id,
      spot,
    });
  /** The place under the pointer, among the others in the order. */
  function under(x: number, id: string) {
    const others = [
      ...order.current!.querySelectorAll<HTMLElement>("[data-ranked]"),
    ].filter((one) => one.dataset.piece !== id);
    return others.filter((one) => {
      const box = one.getBoundingClientRect();
      return x > box.left + box.width / 2;
    }).length;
  }
  function pulled(e: PointerEvent<HTMLButtonElement>) {
    const from = pressed.current;
    if (!from || (!pull && Math.abs(e.clientX - from.x) < 6)) return;
    if (!pull) e.currentTarget.setPointerCapture(e.pointerId);
    const row = order.current!.getBoundingClientRect();
    if (e.clientX < row.left + 30) order.current!.scrollLeft -= 12;
    else if (e.clientX > row.right - 30) order.current!.scrollLeft += 12;
    drag({ id: from.id, spot: under(e.clientX, from.id) });
  }
  function released(settle: boolean) {
    pressed.current = null;
    if (!pull) return;
    dropped.current = true;
    drag(undefined);
    if (settle && pull.spot !== ranks.get(pull.id)?.i)
      void seat(pull.id, pull.spot);
  }
  /** On which side of a piece the one pulled would enter. */
  function gap(id: string) {
    const from = pull && ranks.get(pull.id)?.i;
    const i = ranks.get(id)?.i;
    if (!pull || from === undefined || i === undefined) return undefined;
    if (id === pull.id) return "pulled";
    if (pull.spot === from) return undefined;
    if (pull.spot === i) return pull.spot < from ? "before" : "after";
    return undefined;
  }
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
        </div>
      </div>
      <div className="order-row">
        <div
          className="order"
          ref={order}
          role="group"
          aria-label="Pedine"
          onWheel={(e) => {
            if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {!row.length && (
            <p>
              {dm
                ? away.length
                  ? "Nessuna pedina su questa mappa."
                  : "Apri Pedine per portare qui personaggi e creature."
                : "Nessuna pedina visibile nelle zone rivelate."}
            </p>
          )}
          {row.map(({ name, pieces }) => {
            const [t] = pieces;
            if (pieces.length > 1) {
              const down = pieces.filter((one) => one.state === "down").length;
              const ids = pieces.map((one) => one.id);
              const details = [
                pieces.length + " pedine",
                down && down + " a terra",
              ].filter(Boolean);
              return (
                <button
                  className="board-token pack"
                  key={"pack " + name}
                  aria-haspopup="menu"
                  aria-pressed={ids.some((id) => selected.includes(id))}
                  data-state={down === pieces.length ? "down" : undefined}
                  data-tip={[name, ...details].join(" · ")}
                  onPointerEnter={() => point(ids)}
                  onPointerLeave={() => point([])}
                  onClick={(e) => below(e.currentTarget, { copies: name })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    below(e.currentTarget, { copies: name });
                  }}
                >
                  <Coin piece={t} />
                  <span className="participant">
                    <b>{name}</b> <span>{details.join(" · ")}</span>
                  </span>
                </button>
              );
            }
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
                data-party={t.party || undefined}
                data-tip={[t.label, ...details].join(" · ")}
                data-ranked={ranks.has(t.id) || undefined}
                data-gap={gap(t.id)}
                aria-pressed={selected.includes(t.id)}
                aria-current={t.id === fight?.current ? "step" : undefined}
                aria-keyshortcuts={
                  sortable && ranks.has(t.id)
                    ? "Shift+ArrowLeft Shift+ArrowRight"
                    : undefined
                }
                onPointerDown={(e) => {
                  dropped.current = false;
                  // A finger scrolls the row: there the menu moves the piece.
                  if (
                    sortable &&
                    !busy &&
                    ranks.has(t.id) &&
                    e.button === 0 &&
                    e.pointerType !== "touch"
                  )
                    pressed.current = { id: t.id, x: e.clientX };
                }}
                onPointerMove={pulled}
                onPointerUp={() => released(true)}
                onPointerCancel={() => released(false)}
                onKeyDown={(e) => {
                  const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                  const spot = (ranks.get(t.id)?.i ?? NaN) + (way ?? 0);
                  if (!way || !e.shiftKey || !sortable || !ranks.has(t.id))
                    return;
                  e.preventDefault();
                  if (busy || spot < 0 || spot >= ranks.size) return;
                  held.current = t.id;
                  void seat(t.id, spot).then(({ ok }) => {
                    if (!ok) held.current = "";
                  });
                }}
                onPointerEnter={() => point([t.id])}
                onPointerLeave={() => point([])}
                onClick={(e) => {
                  if (!dropped.current) pick(t.id, e.shiftKey);
                  dropped.current = false;
                }}
              >
                {ranks.has(t.id) && (
                  <strong className="board-rank" aria-label="Iniziativa">
                    {ranks.get(t.id)?.score}
                  </strong>
                )}
                <Coin piece={t} face={faces.get(t.sheet ?? "")} />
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
                    <i
                      style={{ width: share * 100 + "%" }}
                      aria-hidden="true"
                    />
                  )}
                  <small className="spoken">{details.join(" · ")}</small>
                </span>
                <span className="signs" aria-hidden="true">
                  {unseen && <Mark name="unseen" />}
                  {t.state === "down" && <Mark name="skull" />}
                  {!!t.conditions?.length && <Mark name="condition" />}
                </span>
              </button>
            );
          })}
        </div>
        {away.length > 0 && (
          <button
            className="board-waiting"
            aria-haspopup="menu"
            data-tip="Pedine della campagna che non sono su questa mappa"
            onClick={(e) => below(e.currentTarget, "waiting")}
          >
            <Icon name="put" size={20} />
            <span>
              {away.length}
              <span> da collocare</span>
            </span>
          </button>
        )}
      </div>
    </>
  );
}
