import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Chat } from "./chat";
import { FieldJournal, FieldSheets } from "./board-notes";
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
type Cell = { x: number; y: number };
const modes = {
  Seleziona: "M5 3l14 10-7 1-3 7Z",
  Sposta: "M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4",
  Misura: "M2 16L16 2l6 6L8 22ZM6 12l3 3m1-7 3 3m1-7 3 3",
};

export function Board({
  uid,
  db,
  cid,
  back,
}: {
  uid: string;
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
  const [name, title] = useState("");
  const [grid, showGrid] = useState(true);
  const [mode, tool] = useState<keyof typeof modes>("Seleziona");
  const [points, measure] = useState<Cell[]>([]);
  const [pane, show] = useState("Auto");
  const drag = useRef<Cell | null>(null);
  const [media] = useState(() => matchMedia("(max-width: 780px)"));
  const [mobile, resize] = useState(media.matches);
  const tab = pane === "Auto" ? (mobile ? "Turni" : "Chat") : pane;
  const [start, end] = points;
  useEffect(() => {
    const change = () => {
      resize(media.matches);
      show("Auto");
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [media]);
  useEffect(() => {
    let active = true;
    void db
      .from("campaigns")
      .select("name")
      .eq("id", cid)
      .then(({ data }) => {
        if (active) title(data?.[0]?.name ?? "");
      });
    return () => {
      active = false;
    };
  }, [cid, db]);
  useEffect(() => {
    measure([]);
    pick("");
    tool("Seleziona");
    scale(1);
  }, [board?.image]);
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
  type PendingPoints = {
    sid: string;
    piece: string;
    action: string;
    points: number;
    rid: string;
  };
  const retryKey = "pending-points:" + uid + ":" + cid;
  const [unconfirmed, setPending] = useState<PendingPoints | undefined>(() => {
    try {
      return (
        JSON.parse(sessionStorage.getItem(retryKey) ?? "null") ?? undefined
      );
    } catch {
      return undefined;
    }
  });
  function remember(command?: PendingPoints) {
    setPending(command);
    try {
      if (command) sessionStorage.setItem(retryKey, JSON.stringify(command));
      else sessionStorage.removeItem(retryKey);
    } catch {
      /* The in-memory retry still works when storage is disabled. */
    }
  }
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
    const clear = action === "clear_initiative";
    if ((combat || clear) && !fight) return;
    const pointsAction = action === "damage" || action === "heal";
    const previous = unconfirmed?.sid === fight?.sid ? unconfirmed : undefined;
    if (
      pointsAction &&
      previous &&
      (previous.piece !== selected ||
        previous.action !== action ||
        previous.points !== params.points)
    ) {
      warn("Verifica prima l’azione rimasta senza conferma.");
      return;
    }
    const rid = pointsAction && previous ? previous.rid : crypto.randomUUID();
    if (pointsAction && fight)
      remember({
        sid: fight.sid,
        piece: selected,
        action,
        points: params.points,
        rid,
      });
    wait(true);
    warn("");
    try {
      const { error, status } = await db
        .rpc(
          clear ? "clear_initiative" : combat ? "board_combat" : "board_action",
          clear
            ? { cid, sid: fight?.sid, expected: board.version }
            : {
                cid,
                expected: board.version,
                action,
                piece: ["door", "start", "end", "next"].includes(action)
                  ? null
                  : selected,
                ...(combat ? { sid: fight?.sid, rid } : {}),
                ...params,
              },
        )
        .abortSignal(AbortSignal.timeout(10000));
      if (error && (!status || status >= 500)) throw Error();
      if (pointsAction && (!error || !previous)) remember(undefined);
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
        <div className="board-brand">
          <svg
            width="32"
            height="36"
            viewBox="0 0 36 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M3 36V19a15 15 0 1 1 30 0v17M8 36V19a10 10 0 1 1 20 0v17M13 12v19l-1-2m6-19v21l-1-2m6-17v19l-1-2M8 18h20M8 24h20M1 22h7m20 0h7M1 29h7m20 0h7M18 2v7M6 7l5 5m19-5-5 5" />
          </svg>
          DungeonSpace
        </div>
        <button onClick={back} aria-label="Campagne">
          ‹ Campagne
        </button>
        <h1>{(board && name) || "Mappa di campagna"}</h1>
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
            <div
              className="map-rail"
              role="group"
              aria-label="Strumenti della mappa"
            >
              {(Object.keys(modes) as (keyof typeof modes)[]).map((label) => (
                <button
                  key={label}
                  aria-label={label}
                  title={label}
                  aria-pressed={mode === label}
                  onClick={() => {
                    tool(label);
                    measure([]);
                  }}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <path d={modes[label]} />
                  </svg>
                </button>
              ))}
              <button
                title="Griglia"
                aria-label="Griglia"
                aria-pressed={grid}
                onClick={() => showGrid(!grid)}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  aria-hidden="true"
                >
                  <path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18" />
                </svg>
              </button>
            </div>
            <div className="board-tools">
              <button
                aria-label="Riduci mappa"
                disabled={zoom === 1}
                onClick={() => scale(zoom - 0.5)}
              >
                −
              </button>
              <button
                title="Ripristina zoom"
                aria-label={`Ripristina zoom, ora al ${zoom * 100}%`}
                onClick={() => scale(1)}
              >
                {zoom * 100}%
              </button>
              <button
                aria-label="Ingrandisci mappa"
                disabled={zoom === 4}
                onClick={() => scale(zoom + 0.5)}
              >
                +
              </button>
            </div>
            {mode === "Misura" && (
              <div className="distance" aria-live="polite">
                {end
                  ? "In linea retta · " +
                    Math.hypot(end.x - start.x, end.y - start.y).toLocaleString(
                      "it-IT",
                      { maximumFractionDigits: 1 },
                    ) +
                    " caselle"
                  : start
                    ? "Indica la seconda casella"
                    : "Indica la prima casella"}
              </div>
            )}
            <div
              className="board-scroll"
              onPointerDown={(e) => {
                if (mode !== "Sposta") return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = {
                  x: e.clientX + e.currentTarget.scrollLeft,
                  y: e.clientY + e.currentTarget.scrollTop,
                };
              }}
              onPointerMove={(e) => {
                if (mode === "Sposta" && drag.current)
                  e.currentTarget.scrollTo(
                    drag.current.x - e.clientX,
                    drag.current.y - e.clientY,
                  );
              }}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
              style={{ touchAction: mode === "Sposta" ? "none" : "auto" }}
            >
              <svg
                aria-label="Mappa tattica"
                viewBox={"0 0 " + board.width + " " + board.height}
                style={{
                  width: zoom * 100 + "%",
                  cursor:
                    mode === "Sposta"
                      ? "grab"
                      : mode === "Misura" || canMove
                        ? "crosshair"
                        : "default",
                }}
                onClick={(e) => {
                  if (mode === "Sposta") return;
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
                  if (mode === "Misura") {
                    measure([
                      ...(points.length === 1 ? points : []),
                      { x: cx, y: cy },
                    ]);
                    return;
                  }
                  const hit = board.tokens.find(
                    (t) => t.position?.x === cx && t.position.y === cy,
                  );
                  if (hit) {
                    pick(hit.id);
                    if (mobile) show("Turni");
                  } else if (canMove) void act("move", { cx, cy });
                }}
              >
                <image
                  width={board.width}
                  height={board.height}
                  href={"data:image/png;base64," + board.png}
                />
                <defs>
                  <radialGradient id="lantern">
                    <stop offset=".3" stopColor="#efb850" stopOpacity=".55" />
                    <stop offset="1" stopColor="#efb850" stopOpacity="0" />
                  </radialGradient>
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
                {grid && <rect width="100%" height="100%" fill="url(#cells)" />}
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
                          fill="#0e0b13"
                          stroke={
                            board.opened.includes(i) ? "#c5ec8e" : "#ef8764"
                          }
                          strokeWidth=".04"
                        />
                        <text
                          textAnchor="middle"
                          y=".11"
                          fontSize=".32"
                          fill="#e6dccb"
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
                          <>
                            <circle r="1.7" fill="url(#lantern)" />
                            <path
                              d="M0 -.66 .66 0 0 .66 -.66 0Z"
                              fill="#efb850"
                              stroke="#0e0b13"
                              strokeWidth=".05"
                            />
                          </>
                        )}
                        <circle
                          r=".43"
                          fill="#0e0b13"
                          stroke={t.id === selected ? "#ffd98a" : "#e6dccb"}
                          strokeWidth=".055"
                        />
                        {t.id === selected && (
                          <circle
                            r=".34"
                            fill="none"
                            stroke="#ffd98a"
                            strokeWidth=".025"
                          />
                        )}
                        <text
                          textAnchor="middle"
                          y=".15"
                          fontSize=".44"
                          fontFamily="Grenze Gotisch, Georgia, serif"
                          fill="#e6dccb"
                        >
                          {t.label.slice(0, 1)}
                        </text>
                      </g>
                    ),
                )}
                {start && (
                  <g
                    transform={"scale(" + board.step + ")"}
                    stroke="#ffd98a"
                    fill="#0e0b13"
                    strokeWidth=".065"
                  >
                    {end && (
                      <line
                        x1={start.x + 0.5}
                        y1={start.y + 0.5}
                        x2={end.x + 0.5}
                        y2={end.y + 0.5}
                        strokeDasharray=".12 .08"
                      />
                    )}
                    {points.map((p, i) => (
                      <circle key={i} cx={p.x + 0.5} cy={p.y + 0.5} r=".14" />
                    ))}
                  </g>
                )}
              </svg>
            </div>
          </div>
          <div className="portal board-panel" key={String(board.dm)}>
            <div className="turns" hidden={mobile && tab !== "Turni"}>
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
                      <>
                        <button
                          className="turn-primary"
                          disabled={busy || ranks.size < 2}
                          onClick={() => act("start")}
                        >
                          Inizia scontro
                        </button>
                        {ranks.size > 0 && (
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  "Azzerare le iniziative di tutte le pedine? I tiri rimarranno nella cronologia.",
                                )
                              )
                                void act("clear_initiative");
                            }}
                          >
                            Azzera iniziativa
                          </button>
                        )}
                      </>
                    ))}
                </div>
              )}
              {!fight && board.dm && (
                <p>
                  Avvia una sessione dalla campagna per gestire iniziativa e PF.
                </p>
              )}
              {message && <p role="alert">{message}</p>}
              {!busy && unconfirmed && unconfirmed.sid === fight?.sid && (
                <div>
                  <p role="status">
                    {unconfirmed.action === "damage" ? "Danno" : "Cura"} di{" "}
                    {unconfirmed.points} PF su{" "}
                    {board.tokens.find((t) => t.id === unconfirmed.piece)
                      ?.label ?? "pedina ritirata"}{" "}
                    senza conferma. Per riprovare, invia gli stessi valori sulla
                    stessa pedina.
                  </p>
                  <button
                    disabled={busy}
                    onClick={() => {
                      remember(undefined);
                      warn("");
                    }}
                  >
                    Ho verificato i PF, chiudi avviso
                  </button>
                </div>
              )}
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
                    tool("Seleziona");
                    measure([]);
                    warn("");
                  }}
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
                    {t.hp != null ? " · " + t.hp + " PF" : ""}
                    {t.scene && <small>{t.scene}</small>}
                    {!board.dm && t.control && <small>La tua pedina</small>}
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
                      {!running && (
                        <option value="initiative">Iniziativa</option>
                      )}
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
                        {pos.shared
                          ? "Nascondi agli altri"
                          : "Mostra agli altri"}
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
            </div>
            <div
              className="board-switch"
              role="group"
              aria-label="Pannello di gioco"
            >
              {(mobile
                ? ["Turni", "Chat", "Scheda", "Diario"]
                : ["Chat", "Scheda", "Diario"]
              ).map((label) => (
                <button
                  key={label}
                  aria-pressed={label === tab}
                  onClick={() => show(label)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="board-book" hidden={tab === "Turni"}>
              <div hidden={tab !== "Chat"}>
                <Chat db={db} cid={cid} uid={uid} embedded={tab === "Chat"} />
              </div>
              <FieldSheets
                key={cid}
                db={db}
                cid={cid}
                version={board.version}
                visible={tab === "Scheda"}
              />
              <div hidden={tab !== "Diario"}>
                <FieldJournal
                  visible={tab === "Diario"}
                  db={db}
                  cid={cid}
                  dm={board.dm}
                />
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
