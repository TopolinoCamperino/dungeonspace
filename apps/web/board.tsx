import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Chat } from "./chat";
import type { Plan } from "./editor";
import "./board.css";

type Token = {
  id: string;
  label: string;
  scene: string | null;
  hp: string | null;
  control: boolean;
  position: { x: number; y: number; shared: boolean } | null;
};
type Snapshot = Plan & {
  combat?: {
    sid: string;
    paused: boolean;
    round: number;
    current: string | null;
    order: { id: string; score: number }[];
  };
  version: string;
  generation: number;
  dm: boolean;
  image: string;
  png: string;
  width: number;
  height: number;
  tokens: Token[];
  opened: number[];
};
const coords = (p: Token["position"]) =>
  p ? p.x + 1 + " · " + (p.y + 1) : "Da collocare";

export function Board({
  db,
  cid,
  back,
}: {
  db: SupabaseClient;
  cid: string;
  back: () => void;
}) {
  const [board, set] = useState<Snapshot | null>();
  const [selected, pick] = useState("");
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const [failed, fail] = useState(false);
  const [tick, refresh] = useState(0);
  const [zoom, scale] = useState(1);
  const cached = useRef<{ image: string; png: string } | null>(null);
  const token = board?.tokens.find((t) => t.id === selected);
  const fight = board?.combat;
  const running = !!fight?.round;
  const active = board?.tokens.find((t) => t.id === fight?.current);
  const ranks = new Map(fight?.order.map((row, i) => [row.id, { ...row, i }]));
  const ordered = [...(board?.tokens ?? [])].sort(
    (a, b) =>
      (ranks.get(a.id)?.i ?? Infinity) - (ranks.get(b.id)?.i ?? Infinity),
  );
  const [kind, choose] = useState("initiative");
  const pendingRead = useRef(false);
  useEffect(() => {
    let active = true;
    let timer: number;
    const controller = new AbortController();
    async function read() {
      try {
        const { data, error } = await db
          .rpc("read_board", {
            cid,
            known_image: cached.current?.image ?? null,
          })
          .abortSignal(
            AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          );
        if (!active) return;
        if (
          error ||
          (data && !data.png && data.image !== cached.current?.image)
        )
          throw Error();
        const png = data?.png || cached.current?.png;
        cached.current = data ? { image: data.image, png } : null;
        set(data ? { ...data, png } : null);
        fail(false);
        if (pendingRead.current) {
          pendingRead.current = false;
          wait(false);
        }
      } catch {
        if (!active) return;
        cached.current = null;
        set(null);
        fail(true);
      }
      timer = window.setTimeout(read, 2500);
    }
    function reconnect() {
      refresh((n) => n + 1);
    }
    function offline() {
      active = false;
      controller.abort();
      clearTimeout(timer);
      cached.current = null;
      set(null);
      fail(true);
    }
    if (navigator.onLine) void read();
    else offline();
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", offline);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", offline);
    };
  }, [cid, db, tick]);

  async function act(action: string, params: Record<string, number> = {}) {
    if (!board || busy) return;
    const combat = [
      "start",
      "end",
      "next",
      "initiative",
      "damage",
      "heal",
    ].includes(action);
    if (combat && !fight) return;
    wait(true);
    warn("");
    try {
      const { error } = await db
        .rpc(combat ? "board_combat" : "board_action", {
          cid,
          expected: board.version,
          action,
          piece: ["door", "start", "end", "next"].includes(action)
            ? null
            : selected,
          ...(combat ? { sid: fight?.sid, rid: crypto.randomUUID() } : {}),
          ...params,
        })
        .abortSignal(AbortSignal.timeout(10000));
      if (error)
        warn(
          error.code === "PT409"
            ? "La scena è cambiata. Controlla lo stato prima di riprovare."
            : combat
              ? "Verifica la sessione, l’iniziativa e i PF della scheda."
              : "Azione non confermata. Controlla la casella, la vista e i permessi.",
        );
      return !error;
    } catch {
      warn("Conferma assente. Controlla lo stato dopo la riconnessione.");
    } finally {
      pendingRead.current = true;
      refresh((n) => n + 1);
    }
  }
  const pos = token?.position;
  const allowed =
    !fight?.paused && (!running || board?.dm || selected === fight?.current);
  const canMove = token?.control && allowed && !busy;
  return (
    <div className="board">
      <header>
        <button onClick={back}>Campagne</button>
        <h1>Mappa di campagna</h1>
        {board && (
          <span>
            {board.dm ? "Master" : "Giocatore"} · Scena {board.generation}
          </span>
        )}
      </header>
      {!board ? (
        <div className="board-empty">
          <h2>
            {failed
              ? "Vista non disponibile"
              : board === undefined
                ? "Caricamento…"
                : "In attesa della mappa"}
          </h2>
          <p>
            {failed
              ? "Verifica la connessione e l’accesso alla campagna."
              : "Il master pubblica la mappa e condivide le zone da Vista giocatore. La scena si aggiorna automaticamente."}
          </p>
          <button onClick={() => refresh((n) => n + 1)}>Aggiorna</button>
        </div>
      ) : (
        <main>
          <div className="board-area">
            <div className="board-tools">
              <button
                aria-label="Riduci mappa"
                disabled={zoom === 1}
                onClick={() => scale(zoom - 0.5)}
              >
                −
              </button>
              <span>{zoom * 100}%</span>
              <button
                aria-label="Ingrandisci mappa"
                disabled={zoom === 4}
                onClick={() => scale(zoom + 0.5)}
              >
                +
              </button>
            </div>
            <div className="board-scroll">
              <svg
                aria-label="Mappa tattica"
                viewBox={"0 0 " + board.width + " " + board.height}
                style={{
                  width: zoom * 100 + "%",
                  cursor: canMove ? "crosshair" : "default",
                }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const cx = Math.floor(
                    ((e.clientX - rect.left) * board.width) /
                      rect.width /
                      board.step,
                  );
                  const cy = Math.floor(
                    ((e.clientY - rect.top) * board.height) /
                      rect.height /
                      board.step,
                  );
                  const hit = board.tokens.find(
                    (t) => t.position?.x === cx && t.position.y === cy,
                  );
                  if (hit) pick(hit.id);
                  else if (canMove) void act("move", { cx, cy });
                }}
              >
                <image
                  width={board.width}
                  height={board.height}
                  href={"data:image/png;base64," + board.png}
                />
                <defs>
                  <pattern
                    id="cells"
                    width={board.step}
                    height={board.step}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={"M " + board.step + " 0 H 0 V " + board.step}
                      stroke="#fff9"
                      strokeWidth={board.step / 28}
                      fill="none"
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#cells)" />
                {board.edges.map((e, i) => (
                  <line
                    key={i}
                    x1={e.a.x}
                    y1={e.a.y}
                    x2={e.b.x}
                    y2={e.b.y}
                    stroke={
                      board.opened.includes(i)
                        ? "#c5ec8e"
                        : e.kind === "wall"
                          ? "#eee3c9"
                          : e.kind === "light"
                            ? "#ffe262"
                            : "#ef8764"
                    }
                    strokeDasharray={
                      board.opened.includes(i) ? board.step / 6 : undefined
                    }
                    strokeWidth={e.width * board.step}
                  />
                ))}
                {board.edges.map(
                  (e, i) =>
                    (e.kind === "door" || e.kind === "secret") && (
                      <g
                        key={i}
                        transform={
                          "translate(" +
                          (e.a.x + e.b.x) / 2 +
                          " " +
                          (e.a.y + e.b.y) / 2 +
                          ") scale(" +
                          board.step +
                          ")"
                        }
                      >
                        <circle
                          r=".32"
                          fill="#10140f"
                          stroke={
                            board.opened.includes(i) ? "#c5ec8e" : "#ef8764"
                          }
                          strokeWidth=".04"
                        />
                        <text
                          textAnchor="middle"
                          y=".11"
                          fontSize=".32"
                          fill="#f2e8cf"
                        >
                          {i + 1}
                        </text>
                      </g>
                    ),
                )}
                {board.tokens.map(
                  (t) =>
                    t.position && (
                      <g
                        key={t.id}
                        transform={
                          "translate(" +
                          (t.position.x + 0.5) * board.step +
                          " " +
                          (t.position.y + 0.5) * board.step +
                          ") scale(" +
                          board.step +
                          ")"
                        }
                      >
                        <title>{t.label}</title>
                        {t.id === fight?.current && (
                          <path
                            d="M0 -.63 .63 0 0 .63 -.63 0Z"
                            fill="none"
                            stroke="#cdcf83"
                            strokeWidth=".055"
                          />
                        )}
                        <circle
                          r=".43"
                          fill="#121610"
                          stroke={t.id === selected ? "#e5f57e" : "#faebcb"}
                          strokeWidth=".055"
                        />
                        {t.id === selected && (
                          <circle
                            r=".34"
                            fill="none"
                            stroke="#e5f57e"
                            strokeWidth=".025"
                          />
                        )}
                        <text
                          textAnchor="middle"
                          y=".15"
                          fontSize=".44"
                          fontFamily="Georgia"
                          fill="#fff4dd"
                        >
                          {t.label.slice(0, 1)}
                        </text>
                      </g>
                    ),
                )}
              </svg>
            </div>
          </div>
          <div className="portal board-panel">
            <h2>{running ? "Round " + fight?.round : "Pedine"}</h2>
            {fight && (
              <div className="board-turn">
                <p role="status">
                  {fight.paused
                    ? "Sessione in pausa"
                    : running
                      ? active
                        ? "Turno di " + active.label
                        : "Attendi il prossimo turno"
                      : board.dm
                        ? "Imposta l’iniziativa di almeno due pedine sulla mappa."
                        : "Sessione attiva"}
                </p>
                {board.dm &&
                  !fight.paused &&
                  (running ? (
                    <>
                      <button
                        className="turn-primary"
                        disabled={busy}
                        onClick={() => act("next")}
                      >
                        Turno successivo
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Concludere lo scontro e tornare al movimento libero?",
                            )
                          )
                            void act("end");
                        }}
                      >
                        Fine scontro
                      </button>
                    </>
                  ) : (
                    <button
                      className="turn-primary"
                      disabled={busy || ranks.size < 2}
                      onClick={() => act("start")}
                    >
                      Inizia scontro
                    </button>
                  ))}
              </div>
            )}
            {!fight && board.dm && (
              <p>
                Avvia una sessione dalla campagna per gestire iniziativa e PF.
              </p>
            )}
            {message && <p role="alert">{message}</p>}
            {!board.tokens.length && (
              <p>
                {board.dm
                  ? "Crea una scheda e aggiungila in Pedine delle scene dalla campagna."
                  : "Nessuna pedina visibile nelle zone rivelate."}
              </p>
            )}
            {ordered.map((t) => (
              <button
                className="board-token"
                key={t.id}
                aria-pressed={t.id === selected}
                aria-current={t.id === fight?.current ? "step" : undefined}
                onClick={() => {
                  pick(t.id);
                  warn("");
                }}
              >
                <span>
                  {ranks.has(t.id) && (
                    <strong className="board-rank" aria-label="Iniziativa">
                      {ranks.get(t.id)?.score}
                    </strong>
                  )}
                  {t.label}
                  {t.hp != null ? " · " + t.hp + " PF" : ""}
                  {t.scene && <small>{t.scene}</small>}
                </span>
                <span>{coords(t.position)}</span>
              </button>
            ))}
            {token && pos && fight && board.dm && !fight.paused && (
              <form
                className="board-health"
                key={token.id + fight.sid + running}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    values = new FormData(form);
                  if (
                    await act(String(values.get("kind")), {
                      points: Number(values.get("points")),
                    })
                  )
                    (
                      form.elements.namedItem("points") as HTMLInputElement
                    ).value = "";
                }}
              >
                <label>
                  Azione su {token.label}
                  <select
                    name="kind"
                    value={running && kind === "initiative" ? "damage" : kind}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {!running && <option value="initiative">Iniziativa</option>}
                    <option value="damage">Danno</option>
                    <option value="heal">Cura</option>
                  </select>
                </label>
                <label>
                  Valore
                  <input
                    type="number"
                    name="points"
                    required
                    min={!running && kind === "initiative" ? -1000 : 1}
                    max={1000}
                  />
                </label>
                <button disabled={busy}>Applica a {token.label}</button>
              </form>
            )}
            {token?.control && allowed && (
              <>
                <p>
                  {pos
                    ? "Muovi di una casella in orizzontale o verticale."
                    : "Seleziona una casella sulla mappa o inserisci colonna e riga."}
                </p>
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
                        onClick={() =>
                          act("move", { cx: pos.x + x, cy: pos.y + y })
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const d = new FormData(e.currentTarget);
                      void act("move", {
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
                )}
                {board.dm && pos && (
                  <>
                    <p>
                      {pos.shared
                        ? "Nome e posizione visibili a chi vede la zona."
                        : "Visibile solo al master e al controllore nella zona rivelata."}
                    </p>
                    <button disabled={busy} onClick={() => act("share")}>
                      {pos.shared ? "Nascondi agli altri" : "Mostra agli altri"}
                    </button>
                    <button
                      disabled={busy || (running && ranks.has(token.id))}
                      onClick={() => act("remove")}
                    >
                      Ritira dalla mappa
                    </button>
                  </>
                )}
              </>
            )}
            {board.dm &&
              board.edges.map(
                (e, i) =>
                  ["door", "secret"].includes(e.kind) && (
                    <button
                      disabled={busy || fight?.paused}
                      key={i}
                      onClick={() => act("door", { door: i })}
                    >
                      {board.opened.includes(i) ? "Chiudi" : "Apri"} porta{" "}
                      {e.kind === "secret" ? "segreta " : ""}
                      {i + 1}
                    </button>
                  ),
              )}
            <Chat db={db} cid={cid} />
          </div>
        </main>
      )}
    </div>
  );
}
