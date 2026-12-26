import { useState, type FormEvent } from "react";
import { conditions } from "../../packages/domain/play";
import type { Table, Token } from "./board-table";
import type { Dice } from "./board-dice";
import type { Sittings } from "./board-session";

const coords = (p: Token["position"]) =>
  p ? p.x + 1 + " · " + (p.y + 1) : "Da collocare";
const states: Record<string, string> = {
  bloodied: "Ferito",
  down: "A terra",
};
const ranksOf = (table: Table) =>
  new Map(table.board?.combat?.order.map((row, i) => [row.id, { ...row, i }]));

/** The round, who acts and what the person at the page can do about it. */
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
  if (!board) return null;
  const fight = board.combat;
  const running = !!fight?.round;
  const nameless = table.people.some((p) => p.id === table.uid && !p.name);
  const active = board.tokens.find((t) => t.id === fight?.current);
  const ranks = ranksOf(table);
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
  const group = board.tokens.filter((t) => t.party && !t.position);
  const combat = (action: string, piece?: string) =>
    call("board_combat", {
      sid: fight?.sid,
      expected: board.version,
      action,
      piece: piece ?? null,
    });
  const initiative = (pieces: Token[]) =>
    call("roll_initiative", {
      sid: fight?.sid,
      rid: crypto.randomUUID(),
      pieces: pieces.map((t) => t.id),
      style: dice.take(),
    });
  return (
    <>
      <h2>{running ? "Round " + fight.round : "Al tavolo"}</h2>
      {fight ? (
        <div className="board-turn">
          <p role="status">
            {fight.paused
              ? "Sessione in pausa"
              : running
                ? active
                  ? "Turno di " + active.label
                  : "Attendi il prossimo turno"
                : ranks.size
                  ? "Iniziativa in corso"
                  : "Esplorazione"}
          </p>
          {running && active?.control && !fight.paused && (
            <p className="moved">
              Movimento · {(fight.moved ?? 0) * 5}
              {active.speed ? " di " + active.speed : ""} ft
            </p>
          )}
          {!fight.paused && running && active && (dm || active.mine) && (
            <button
              className="turn-primary"
              disabled={busy}
              onClick={() =>
                call("end_turn", {
                  sid: fight.sid,
                  piece: active.id,
                  round: fight.round,
                })
              }
            >
              {dm ? "Turno successivo" : "Fine del mio turno"}
            </button>
          )}
          {!fight.paused && own.length > 0 && (
            <button
              className="turn-primary"
              disabled={busy}
              onClick={() => initiative(own)}
            >
              {running ? "Entra nello scontro" : "Tira l’iniziativa"}
            </button>
          )}
          {dm && !fight.paused && running && (
            <>
              <button disabled={busy} onClick={() => combat("previous")}>
                Turno precedente
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Concludere lo scontro e tornare al movimento libero?",
                    )
                  )
                    void combat("end");
                }}
              >
                Fine scontro
              </button>
            </>
          )}
          {dm && !fight.paused && !running && (
            <>
              {foes.length > 0 && (
                <button disabled={busy} onClick={() => initiative(foes)}>
                  Tira per le creature ({foes.length})
                </button>
              )}
              {ranks.size > 1 && (
                <button
                  className="turn-primary"
                  disabled={busy}
                  onClick={() => combat("start")}
                >
                  Inizia scontro
                </button>
              )}
              {ranks.size > 0 && (
                <button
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
                >
                  Azzera iniziativa
                </button>
              )}
            </>
          )}
          {!running && ranks.size > 0 && waiting.some((t) => t.party) && (
            <p>
              Mancano ·{" "}
              {waiting
                .filter((t) => t.party)
                .map((t) => t.label)
                .join(", ")}
            </p>
          )}
        </div>
      ) : dm ? (
        <div className="board-turn">
          <p>Senza una sessione in corso non si tengono iniziativa e PF.</p>
          <button
            className="turn-primary"
            disabled={busy}
            onClick={sittings.start}
          >
            {sittings.paused ? "Riprendi la sessione" : "Inizia la sessione"}
          </button>
        </div>
      ) : (
        <p>Il master non ha ancora iniziato la sessione.</p>
      )}
      {nameless && (
        <p>
          Gli altri ti vedono senza nome. Sceglilo dal tuo account, in alto a
          destra.
        </p>
      )}
      {dm && group.length > 0 && (
        <button disabled={busy} onClick={() => place(group.map((t) => t.id))}>
          Colloca il gruppo ({group.length})
        </button>
      )}
      {!board.tokens.length && (
        <p>
          {dm
            ? "Apri Pedine per portare qui personaggi e creature."
            : "Nessuna pedina visibile nelle zone rivelate."}
        </p>
      )}
      {ordered.map((t) => (
        <button
          className="board-token"
          key={t.id}
          data-state={t.state ?? undefined}
          aria-pressed={t.id === selected}
          aria-current={t.id === fight?.current ? "step" : undefined}
          onPointerEnter={() => point(t.id)}
          onPointerLeave={() => point("")}
          onClick={() => pick(t.id)}
        >
          <span className="counter" aria-hidden="true">
            {t.label.slice(0, 1)}
          </span>
          <span className="participant">
            {ranks.has(t.id) && (
              <strong className="board-rank" aria-label="Iniziativa">
                {ranks.get(t.id)?.score}
              </strong>
            )}
            {t.label}
            {t.hp != null &&
              " · " + t.hp + (t.maximum ? "/" + t.maximum : "") + " PF"}
            {t.temp ? " (+" + t.temp + ")" : ""}
            <small>
              {[
                !dm && t.control && "La tua pedina",
                t.state && t.hp == null && states[t.state],
                dm &&
                  t.position &&
                  !t.position.shared &&
                  "Nascosta ai giocatori",
                ...(t.conditions ?? []).map(
                  (c) => c.name + (c.left ? " (" + c.left + ")" : ""),
                ),
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </span>
          <span>{coords(t.position)}</span>
        </button>
      ))}
    </>
  );
}

/** Everything about the chosen piece that does not need its sheet. */
export function PieceCard({
  table,
  dice,
  token,
  free,
  setFree,
  place,
  walk,
  forget,
}: {
  table: Table;
  dice: Dice;
  token: Token;
  /** The master moves pieces without walls and distances. */
  free: boolean;
  setFree: (free: boolean) => void;
  place: (ids: string[]) => void;
  walk: (x: number, y: number) => void;
  forget: () => void;
}) {
  const { board, dm, busy, call } = table;
  const [mark, choose] = useState(conditions[0]);
  if (!board) return null;
  const fight = board.combat;
  const running = !!fight?.round;
  const playing = !!fight && !fight.paused;
  const ranks = ranksOf(table);
  const pos = token.position;
  const aimed = dice.targets.includes(token.id);
  const creature = !!token.monster;
  const points = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const amount = Number(new FormData(form).get("points"));
    void call(
      "table_points",
      {
        sid: fight?.sid,
        piece: token.id,
        rid: crypto.randomUUID(),
        kind: button?.value || "damage",
        points: amount,
      },
      { refused: "Controlla il valore e i PF scritti sulla scheda." },
    ).then(({ ok }) => {
      if (ok) form.reset();
    });
  };
  const condition = (
    name: string,
    present: boolean,
    note?: string,
    turns?: number,
  ) =>
    call("board_condition", {
      piece: token.id,
      name,
      present,
      note: note || null,
      turns: turns || null,
    });
  return (
    <section className="piece-card" aria-label={"Pedina " + token.label}>
      <h3>{token.label}</h3>
      <p>
        {[
          token.ac != null && "CA " + token.ac,
          token.speed && "Velocità " + token.speed + " ft",
          token.state && states[token.state],
          token.state === "fine" && token.hp == null && "In forze",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!!token.conditions?.length && (
        <ul className="marks">
          {token.conditions.map((c) => (
            <li key={c.name}>
              {c.name}
              {c.note && " · " + c.note}
              {c.left && " · " + (c.left === 1 ? "1 turno" : c.left + " turni")}
              {token.control && (
                <button
                  aria-label={"Togli " + c.name}
                  disabled={busy}
                  onClick={() => condition(c.name, false)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="piece-actions">
        {pos && !(token.mine && !dm) && (
          <button aria-pressed={aimed} onClick={() => dice.aim(token.id)}>
            {aimed ? "Togli dai bersagli" : "Prendi di mira"}
          </button>
        )}
        {token.control && token.state === "down" && !creature && (
          <button
            className="turn-primary"
            disabled={busy}
            onClick={() =>
              call(
                "death_save",
                { rid: crypto.randomUUID(), piece: token.id },
                { refused: "Il personaggio è già stabile, in piedi o morto." },
              )
            }
          >
            Tiro contro la morte
          </button>
        )}
        {dm && playing && pos && !ranks.has(token.id) && (
          <button
            disabled={busy}
            onClick={() =>
              call("roll_initiative", {
                sid: fight.sid,
                rid: crypto.randomUUID(),
                pieces: [token.id],
                style: dice.take(),
              })
            }
          >
            {running ? "Entra nello scontro" : "Tira iniziativa"}
          </button>
        )}
      </div>
      {token.control && playing && (
        <form className="points" onSubmit={points}>
          <label>
            Punti ferita
            <input
              name="points"
              type="number"
              required
              min={0}
              max={1000}
              inputMode="numeric"
            />
          </label>
          <button disabled={busy} value="damage">
            Danno
          </button>
          <button disabled={busy} value="heal">
            Cura
          </button>
          <button disabled={busy} value="temp">
            Temporanei
          </button>
          {dm && (
            <button disabled={busy} value="correction">
              Imposta
            </button>
          )}
        </form>
      )}
      {token.control && (
        <details>
          <summary>Condizioni</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget,
                d = new FormData(form);
              void condition(
                mark || String(d.get("name")).trim(),
                true,
                String(d.get("note")).trim(),
                Number(d.get("turns")),
              ).then(({ ok }) => ok && form.reset());
            }}
          >
            <label>
              Condizione
              <select value={mark} onChange={(e) => choose(e.target.value)}>
                {conditions.map((name) => (
                  <option key={name}>{name}</option>
                ))}
                <option value="">Altro…</option>
              </select>
            </label>
            {!mark && (
              <label>
                Nome
                <input name="name" required maxLength={40} />
              </label>
            )}
            <label>
              Nota
              <input
                name="note"
                maxLength={60}
                placeholder={
                  mark === "Concentrazione"
                    ? "Nome dell’incantesimo"
                    : mark === "Indebolimento"
                      ? "Livello"
                      : "Facoltativa"
                }
              />
            </label>
            <label>
              Durata in turni
              <input
                name="turns"
                type="number"
                min={1}
                max={100}
                placeholder="Senza fine"
              />
            </label>
            <button disabled={busy}>Aggiungi</button>
          </form>
        </details>
      )}
      {token.control && !fight?.paused && (
        <details>
          <summary>Movimento</summary>
          {pos ? (
            <div className="board-pad">
              {(
                [
                  ["Su", 0, -1],
                  ["Sinistra", -1, 0],
                  ["Giù", 0, 1],
                  ["Destra", 1, 0],
                ] as const
              ).map(([label, x, y]) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => walk(pos.x + x, pos.y + y)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <p>Il master deve ancora collocare la pedina.</p>
          )}
          {dm && (
            <>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={free}
                  onChange={(e) => setFree(e.target.checked)}
                />
                Sposta ignorando muri e distanze
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  void call("board_place", {
                    scene: board.generation,
                    pieces: [token.id],
                    cx: Number(d.get("x")) - 1,
                    cy: Number(d.get("y")) - 1,
                  });
                }}
              >
                <label>
                  Colonna
                  <input
                    name="x"
                    required
                    type="number"
                    min="1"
                    max={Math.floor(board.width / board.step)}
                  />
                </label>
                <label>
                  Riga
                  <input
                    name="y"
                    required
                    type="number"
                    min="1"
                    max={Math.floor(board.height / board.step)}
                  />
                </label>
                <button disabled={busy}>Colloca pedina</button>
              </form>
            </>
          )}
        </details>
      )}
      {dm && (
        <details>
          <summary>Gestisci pedina</summary>
          <div className="piece-actions">
            {pos ? (
              <>
                <button
                  disabled={busy}
                  onClick={() =>
                    call("board_action", {
                      expected: board.version,
                      action: "share",
                      piece: token.id,
                    })
                  }
                >
                  {pos.shared ? "Nascondi agli altri" : "Mostra agli altri"}
                </button>
                <button
                  disabled={busy || (running && ranks.has(token.id))}
                  onClick={() =>
                    call("board_action", {
                      expected: board.version,
                      action: "remove",
                      piece: token.id,
                    })
                  }
                >
                  Ritira dalla mappa
                </button>
              </>
            ) : (
              <button disabled={busy} onClick={() => place([token.id])}>
                Colloca sulla mappa
              </button>
            )}
            {playing && running && ranks.has(token.id) && (
              <>
                <button
                  disabled={busy || !ranks.get(token.id)?.i}
                  onClick={() =>
                    call("board_combat", {
                      sid: fight.sid,
                      expected: board.version,
                      action: "up",
                      piece: token.id,
                    })
                  }
                >
                  Anticipa nell’ordine
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    call("board_combat", {
                      sid: fight.sid,
                      expected: board.version,
                      action: "leave",
                      piece: token.id,
                    })
                  }
                >
                  Togli dallo scontro
                </button>
              </>
            )}
            <button
              disabled={busy || (running && ranks.has(token.id))}
              onClick={() => {
                if (
                  confirm(
                    creature
                      ? "Eliminare " + token.label + " dalla campagna?"
                      : "Togliere la pedina di " +
                          token.label +
                          "? La scheda resta.",
                  )
                )
                  void call("remove_piece", { piece: token.id }).then(
                    ({ ok }) => ok && forget(),
                  );
              }}
            >
              Elimina pedina
            </button>
          </div>
          {playing && !running && pos && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void call("board_combat", {
                  sid: fight.sid,
                  expected: board.version,
                  action: "initiative",
                  piece: token.id,
                  points: Number(new FormData(e.currentTarget).get("score")),
                  rid: crypto.randomUUID(),
                });
              }}
            >
              <label>
                Iniziativa a mano
                <input name="score" type="number" required min={-20} max={60} />
              </label>
              <button disabled={busy}>Scrivi iniziativa</button>
            </form>
          )}
          {creature && (
            <form
              key={token.id + token.label + token.maximum + token.ac}
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void call("edit_creature", {
                  piece: token.id,
                  name: d.get("name"),
                  top: Number(d.get("top")),
                  armor: d.get("armor") ? Number(d.get("armor")) : null,
                });
              }}
            >
              <label>
                Nome mostrato
                <input
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={token.label}
                />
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
              <button disabled={busy}>Salva creatura</button>
            </form>
          )}
        </details>
      )}
    </section>
  );
}
