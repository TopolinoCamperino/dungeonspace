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
    wait(true);
    warn("");
    try {
      const { error } = await db
        .rpc("board_action", {
          cid,
          expected: board.version,
          action,
          piece: action === "door" ? null : selected,
          ...params,
        })
        .abortSignal(AbortSignal.timeout(10000));
      if (error)
        warn(
          error.code === "PT409"
            ? "La scena è cambiata. Verifica la posizione prima di riprovare."
            : "Azione non confermata. Controlla la casella, la vista e i permessi.",
        );
    } catch {
      warn("Conferma assente. Controlla la posizione dopo la riconnessione.");
    } finally {
      refresh((n) => n + 1);
      wait(false);
    }
  }
  const pos = token?.position;
  const canMove = token?.control && !busy;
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
            <h2>Pedine</h2>
            {!board.tokens.length && (
              <p>
                {board.dm
                  ? "Crea una scheda e aggiungila in Pedine delle scene dalla campagna."
                  : "Nessuna pedina visibile nelle zone rivelate."}
              </p>
            )}
            {board.tokens.map((t) => (
              <button
                className="board-token"
                key={t.id}
                aria-pressed={t.id === selected}
                onClick={() => {
                  pick(t.id);
                  warn("");
                }}
              >
                <span>
                  {t.label}
                  {t.hp != null ? " · " + t.hp + " PF" : ""}
                  {t.scene && <small>{t.scene}</small>}
                </span>
                <span>{coords(t.position)}</span>
              </button>
            ))}
            {token?.control && (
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
                    <button disabled={busy} onClick={() => act("remove")}>
                      Ritira dalla mappa
                    </button>
                  </>
                )}
              </>
            )}
            {message && <p role="alert">{message}</p>}
            {board.dm &&
              board.edges.map(
                (e, i) =>
                  ["door", "secret"].includes(e.kind) && (
                    <button
                      disabled={busy}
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
