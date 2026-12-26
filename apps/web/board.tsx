import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { Chat } from "./chat";
import { FieldJournal } from "./board-notes";
import { reach } from "../../packages/domain/path";
import {
  areas,
  covers,
  Darkness,
  middle,
  Pawn,
  Template,
  Trail,
  useWounds,
  Walls,
  Wounds,
  type Area,
  type Cell,
} from "./board-map";
import { useTable, type Table } from "./board-table";
import { Apply, DiceBar, FreeRoll, useDice } from "./board-dice";
import { PieceCard, Turns } from "./board-turns";
import { Muster } from "./board-creatures";
import { CreatureSheet } from "./board-creature-sheet";
import { TableSheet, useSheets } from "./board-sheet";
import { SessionPanel, useSittings } from "./board-session";
import { LootPanel } from "./board-loot";
import {
  FogTools,
  Shroud,
  useDiscovered,
  useTiles,
  type Brush,
} from "./board-fog";
import { within } from "../../packages/domain/tiles";
import { Scenes } from "./scenes";
import { Shelf } from "./compendium";
import { UserMenu } from "./user-menu";
import "./board.css";

const modes = {
  Seleziona: "M5 3l14 10-7 1-3 7Z",
  Sposta: "M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4",
  Misura: "M2 16L16 2l6 6L8 22ZM6 12l3 3m1-7 3 3m1-7 3 3",
  Area: "M12 3 22 20H2ZM12 3v3",
  Indica:
    "M12 21s7-7 7-12A7 7 0 0 0 5 9c0 5 7 12 7 12ZM12 6.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5",
  Nebbia:
    "M6 13a4 4 0 1 1 1-7.900A5.500 5.500 0 0 1 17.500 7 3.500 3.500 0 0 1 18 13ZM4 17h13M8 21h12",
};
type Mode = keyof typeof modes;
const icon = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  "aria-hidden": true,
} as const;

export function Board({
  user,
  db,
  cid,
  back,
}: {
  user: User;
  db: SupabaseClient;
  cid: string;
  back: () => void;
}) {
  const uid = user.id;
  const live = useTable(db, cid);
  const { board, failed, busy, message, warn, people, call, ping } = live;
  const role = people.find((person) => person.id === uid)?.role;
  const dm = board?.dm ?? (role === "owner" || role === "dm");
  const table: Table = { ...live, db, cid, uid, dm };
  const dice = useDice(table);
  const sittings = useSittings(table);
  const { sheets, failed: unread, reload } = useSheets(table);
  const [selected, pick] = useState("");
  const [sheet, choose] = useState("");
  const [zoom, scale] = useState(1);
  const [grid, showGrid] = useState(true);
  const [mode, tool] = useState<Mode>("Seleziona");
  const [points, measure] = useState<Cell[]>([]);
  const [shape, form] = useState<Area["shape"]>("Raggio");
  const [length, extend] = useState(4);
  const [free, setFree] = useState(false);
  const tiles = useTiles(table);
  const discovered = useDiscovered(board, cid);
  const [brush, setBrush] = useState<Brush>({ who: "", shown: true });
  /** The first square of the rectangle being drawn on the fog. */
  const [corner, setCorner] = useState<Cell | null>(null);
  /** The pieces that the next click puts on the map. */
  const [carried, carry] = useState<string[]>([]);
  const [pane, show] = useState("Auto");
  // A pull moves the map, or the piece it started from.
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    piece?: string;
    moved: boolean;
  } | null>(null);
  const [hand, hold] = useState<Cell | null>(null);
  const [hover, aim] = useState<Cell | null>(null);
  const [pointed, point] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ x: number; y: number; u: number; v: number }>(null);
  const [media] = useState(() => matchMedia("(max-width: 780px)"));
  const [mobile, resize] = useState(media.matches);
  const tabs = [
    ...(mobile && board ? ["Turni"] : []),
    "Chat",
    "Scheda",
    ...(dm ? ["Pedine"] : []),
    "Bottino",
    "Diario",
    "Manuali",
    "Sessione",
  ];
  const tab = tabs.includes(pane) ? pane : tabs[0];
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
    measure([]);
    pick("");
    carry([]);
    tool("Seleziona");
    scale(1);
  }, [board?.image]);
  const token = board?.tokens.find((t) => t.id === selected);
  const fight = board?.combat;
  const running = !!fight?.round;
  const active = board?.tokens.find((t) => t.id === fight?.current);
  function select(id: string) {
    pick(id);
    warn("");
    const next = board?.tokens.find((t) => t.id === id);
    if (next?.sheet) choose(next.sheet);
  }
  function place(ids: string[]) {
    carry(ids);
    tool("Seleziona");
    if (mobile) show("Turni");
  }
  const pos = token?.position;
  const movable = (id?: string) =>
    !!board?.tokens.find((t) => t.id === id)?.control &&
    !busy &&
    !fight?.paused &&
    (!running || dm || id === fight?.current);
  const canMove = movable(token?.id);
  const taken = JSON.stringify(
    board?.tokens.flatMap((t) =>
      t.position && t.id !== selected && !(t.monster && t.state === "down")
        ? [
            {
              x: t.position.x,
              y: t.position.y,
              size: t.size ?? 1,
              companion: !!t.party === !!token?.party,
            },
          ]
        : [],
    ),
  );
  const from = pos && pos.x + "," + pos.y;
  const wide = token?.size ?? 1;
  const way = useMemo(() => {
    if (!board || !from) return;
    const [x, y] = from.split(",").map(Number);
    return reach(board, { x, y }, JSON.parse(taken), wide);
  }, [board?.version, board?.image, from, taken, wide]);
  const loose = free && dm;
  async function go(goal: Cell) {
    if (!board || !token || !pos) return;
    if (loose) {
      await call("board_place", {
        scene: board.generation,
        pieces: [token.id],
        cx: goal.x,
        cy: goal.y,
      });
      return;
    }
    const steps = way?.(goal) ?? [];
    if (!steps.length) {
      warn(
        "Nessun percorso libero fino a quella casella." +
          (dm ? " In Movimento puoi ignorare i muri." : ""),
      );
      return;
    }
    const { ok, data } = await call(
      "board_walk",
      {
        scene: board.generation,
        piece: token.id,
        way: [pos, ...steps].map(({ x, y }) => [x, y]),
      },
      { refused: "Passaggio chiuso. Controlla la vista e i permessi." },
    );
    if (ok && typeof data === "number" && data < steps.length)
      warn("La pedina si è fermata davanti a un ostacolo.");
  }
  async function drop(cell: Cell) {
    if (!board) return;
    const { ok } = await call("board_place", {
      scene: board.generation,
      pieces: carried,
      cx: cell.x,
      cy: cell.y,
    });
    if (ok) carry([]);
  }
  const { floats, drop: forget } = useWounds(board?.tokens);
  const speed = token?.speed;
  const guided =
    mode === "Seleziona" && !carried.length && canMove && pos && hover
      ? loose
        ? null
        : way
          ? { goal: hover, steps: way(hover) }
          : null
      : null;
  const area: Area | null =
    mode === "Area" && (start || hover)
      ? {
          shape,
          length,
          from: start ?? { x: hover!.x + 0.5, y: hover!.y + 0.5 },
          to:
            end ??
            (start && hover
              ? { x: hover.x + 0.5, y: hover.y + 0.5 }
              : undefined),
        }
      : null;
  const directed = shape === "Cono" || shape === "Linea";
  const settled = mode === "Area" && !!start && (!directed || !!end);
  const caught =
    settled && area
      ? (board?.tokens.filter((t) => t.position && covers(area, t)) ?? [])
      : [];
  function cellAt(event: { clientX: number; clientY: number }) {
    const map = scroll.current?.querySelector("svg");
    if (!map || !board) return null;
    const box = map.getBoundingClientRect();
    const x = ((event.clientX - box.left) * board.width) / box.width,
      y = ((event.clientY - box.top) * board.height) / box.height;
    if (x < 0 || y < 0 || x >= board.width || y >= board.height) return null;
    return {
      exact: { x, y },
      cell: { x: Math.floor(x / board.step), y: Math.floor(y / board.step) },
    };
  }
  const pieceAt = (cell?: Cell) =>
    cell &&
    board?.tokens.find(
      (t) =>
        t.position &&
        cell.x >= t.position.x &&
        cell.x < t.position.x + (t.size ?? 1) &&
        cell.y >= t.position.y &&
        cell.y < t.position.y + (t.size ?? 1),
    );
  function click(cell: Cell, exact: Cell) {
    if (!board || mode === "Sposta" || mode === "Nebbia") return;
    if (mode === "Misura")
      return measure([...(points.length === 1 ? points : []), cell]);
    if (mode === "Area") {
      // The origin snaps to the nearest corner or centre of a cell.
      const snap = (n: number) => Math.round((n / board.step) * 2) / 2;
      const spot = { x: snap(exact.x), y: snap(exact.y) };
      return measure([
        ...(directed && points.length === 1 ? points : []),
        spot,
      ]);
    }
    if (mode === "Indica")
      return void call(
        "board_ping",
        { cx: cell.x, cy: cell.y },
        { quiet: true },
      );
    if (carried.length) return void drop(cell);
    const hit = pieceAt(cell);
    if (hit) {
      select(hit.id);
      if (mobile) show("Turni");
    } else if (canMove && pos) void go(cell);
    else if (token && !pos && dm)
      void call("board_place", {
        scene: board.generation,
        pieces: [token.id],
        cx: cell.x,
        cy: cell.y,
      });
  }
  // The wheel brings the point under the pointer closer.
  const present = !!board;
  useEffect(() => {
    const area = scroll.current;
    if (!area) return;
    function wheel(event: WheelEvent) {
      const map = area!.querySelector("svg");
      if (!map || !event.deltaY) return;
      event.preventDefault();
      const box = map.getBoundingClientRect();
      anchor.current = {
        x: event.clientX,
        y: event.clientY,
        u: (event.clientX - box.left) / box.width,
        v: (event.clientY - box.top) / box.height,
      };
      scale((now) =>
        Math.min(4, Math.max(1, now * Math.exp(-event.deltaY * 0.0016))),
      );
    }
    area.addEventListener("wheel", wheel, { passive: false });
    return () => area.removeEventListener("wheel", wheel);
  }, [present]);
  useLayoutEffect(() => {
    const area = scroll.current,
      kept = anchor.current,
      box = area?.querySelector("svg")?.getBoundingClientRect();
    anchor.current = null;
    if (!area || !kept || !box) return;
    area.scrollLeft += box.left + kept.u * box.width - kept.x;
    area.scrollTop += box.top + kept.v * box.height - kept.y;
  }, [zoom]);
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
        <h1>{live.name || "Tavolo"}</h1>
        {(board || role) && (
          <span>
            {dm ? "Master" : "Giocatore"}
            {board && " · Scena " + board.generation}
          </span>
        )}
        <UserMenu db={db} user={user} />
      </header>
      <main>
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
                : dm
                  ? "Porta al tavolo una scena. Le mappe si preparano nella pagina della campagna. Chat, schede e sessione funzionano già qui accanto."
                  : "Il master non ha ancora mostrato una mappa. Chat, scheda e diario funzionano già qui accanto."}
            </p>
            <button onClick={live.refresh}>Aggiorna</button>
            {dm && board === null && !failed && (
              <Scenes db={db} cid={cid} onChange={live.refresh} />
            )}
          </div>
        ) : (
          <div className="board-area">
            <div
              className="map-rail"
              role="group"
              aria-label="Strumenti della mappa"
            >
              {(Object.keys(modes) as Mode[])
                .filter((label) => dm || label !== "Nebbia")
                .map((label) => (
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
                    <svg {...icon}>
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
                <svg {...icon}>
                  <path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18" />
                </svg>
              </button>
            </div>
            <div className="board-tools">
              <button
                aria-label="Riduci mappa"
                disabled={zoom === 1}
                onClick={() => scale(Math.max(1, zoom - 0.5))}
              >
                −
              </button>
              <button
                title="Ripristina zoom"
                aria-label={`Ripristina zoom, ora al ${Math.round(zoom * 100)}%`}
                onClick={() => scale(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                aria-label="Ingrandisci mappa"
                disabled={zoom === 4}
                onClick={() => scale(Math.min(4, zoom + 0.5))}
              >
                +
              </button>
            </div>
            {running && active && (
              <div
                className="turn-call"
                key={fight.round + active.id}
                aria-hidden="true"
                data-round={"Round " + fight.round}
                data-who={active.control && !dm ? "Tocca a te" : active.label}
              />
            )}
            {mode === "Misura" && (
              <div className="distance" aria-live="polite">
                {end
                  ? "Distanza · " +
                    ((n) =>
                      (n === 1 ? "1 casella" : n + " caselle") +
                      " · " +
                      n * 5 +
                      " ft")(
                      Math.max(
                        Math.abs(end.x - start.x),
                        Math.abs(end.y - start.y),
                      ),
                    )
                  : start
                    ? "Indica la seconda casella"
                    : "Indica la prima casella"}
              </div>
            )}
            {mode === "Nebbia" && (
              <FogTools {...{ table, brush, tiles }} change={setBrush} />
            )}
            {dm && tiles.share !== undefined && (
              <div className="cutting" role="status">
                Preparo la mappa per i giocatori ·{" "}
                {Math.round(tiles.share * 100)}%
              </div>
            )}
            {mode === "Indica" && (
              <div className="distance">
                Clicca un punto: lo vedranno tutti per qualche secondo.
              </div>
            )}
            {carried.length > 0 && (
              <div className="distance" role="status">
                Clicca dove collocare{" "}
                {carried.length === 1
                  ? (board.tokens.find((t) => t.id === carried[0])?.label ??
                    "la pedina")
                  : carried.length + " pedine"}
                <button onClick={() => carry([])}>Annulla</button>
              </div>
            )}
            {mode === "Area" && (
              <div className="distance area-tools">
                <label>
                  Forma
                  <select
                    value={shape}
                    onChange={(e) => {
                      form(e.target.value as Area["shape"]);
                      measure([]);
                    }}
                  >
                    {Object.keys(areas).map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Misura
                  <select
                    value={length}
                    onChange={(e) => extend(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 6, 8, 10, 12, 18, 20].map((n) => (
                      <option key={n} value={n}>
                        {n * 5} ft
                      </option>
                    ))}
                  </select>
                </label>
                {settled ? (
                  <button
                    disabled={!caught.length}
                    onClick={() => dice.aimAt(caught.map((t) => t.id))}
                  >
                    Prendi di mira chi è dentro ({caught.length})
                  </button>
                ) : (
                  <span>{areas[shape]}</span>
                )}
              </div>
            )}
            <div
              className="board-scroll"
              ref={scroll}
              onPointerDownCapture={() => {
                // A pull may end without a click: a new press forgets it.
                drag.current = null;
              }}
              onPointerDown={(e) => {
                if (e.button > 1) return;
                const spot = cellAt(e);
                if (mode === "Nebbia" && !e.button) {
                  if (!spot || busy || !board.fog) return;
                  setCorner(spot.cell);
                  aim(spot.cell);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                const hit =
                  mode === "Seleziona" && !e.button && !carried.length
                    ? pieceAt(spot?.cell)
                    : undefined;
                if (mode !== "Sposta" && e.pointerType === "touch" && !hit)
                  return;
                drag.current = {
                  x: e.clientX,
                  y: e.clientY,
                  left: e.currentTarget.scrollLeft,
                  top: e.currentTarget.scrollTop,
                  piece: movable(hit?.id) ? hit?.id : undefined,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                const spot = cellAt(e);
                const cell = spot?.cell ?? null;
                if (cell?.x !== hover?.x || cell?.y !== hover?.y) aim(cell);
                const pull = drag.current;
                if (!pull || !e.buttons) return;
                const dx = e.clientX - pull.x,
                  dy = e.clientY - pull.y;
                if (!pull.moved) {
                  if (Math.hypot(dx, dy) < 6) return;
                  pull.moved = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  if (pull.piece) {
                    select(pull.piece);
                  }
                }
                if (pull.piece) hold(spot?.exact ?? null);
                else e.currentTarget.scrollTo(pull.left - dx, pull.top - dy);
              }}
              onPointerUp={(e) => {
                if (corner) {
                  const end = cellAt(e)?.cell ?? hover ?? corner;
                  setCorner(null);
                  void call("reveal", {
                    scene: board.generation,
                    who: brush.who || null,
                    spots: within(board.fog!, corner, end),
                    shown: brush.shown,
                  });
                  return;
                }
                const pull = drag.current;
                if (!pull?.moved) drag.current = null;
                else if (pull.piece) {
                  const goal = cellAt(e)?.cell;
                  if (goal && (goal.x !== pos?.x || goal.y !== pos?.y))
                    void go(goal);
                }
                hold(null);
              }}
              onPointerCancel={() => {
                setCorner(null);
                drag.current = null;
                hold(null);
              }}
              onPointerLeave={() => aim(null)}
              onClickCapture={(e) => {
                // The end of a pull is not a click on the map.
                if (drag.current?.moved) e.stopPropagation();
                drag.current = null;
              }}
              style={{
                touchAction: ["Sposta", "Nebbia"].includes(mode)
                  ? "none"
                  : "auto",
              }}
            >
              <svg
                aria-label="Mappa tattica"
                viewBox={"0 0 " + board.width + " " + board.height}
                style={{
                  width: zoom * 100 + "%",
                  cursor:
                    mode === "Sposta"
                      ? "grab"
                      : mode !== "Seleziona" || carried.length || canMove
                        ? "crosshair"
                        : "default",
                }}
                className={hand ? "grabbing" : undefined}
                onClick={(e) => {
                  const spot = cellAt(e);
                  if (spot) click(spot.cell, spot.exact);
                }}
              >
                <image
                  width={board.width}
                  height={board.height}
                  href={
                    (board.fog && !dm ? discovered : board.png) || undefined
                  }
                />
                {dm && board.fog && (
                  <Shroud
                    board={board}
                    who={mode === "Nebbia" ? brush.who : ""}
                  />
                )}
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
                  <clipPath id="coin">
                    <circle r=".43" />
                  </clipPath>
                </defs>
                {grid && <rect width="100%" height="100%" fill="url(#cells)" />}
                {running && (
                  <Darkness
                    width={board.width}
                    height={board.height}
                    step={board.step}
                    pieces={board.tokens}
                    current={fight?.current}
                  />
                )}
                <Walls
                  plan={board}
                  quiet={!dm}
                  opened={board.opened}
                  onDoor={
                    dm &&
                    mode === "Seleziona" &&
                    !carried.length &&
                    !busy &&
                    !fight?.paused
                      ? (door) =>
                          void call("board_action", {
                            expected: board.version,
                            action: "door",
                            door,
                          })
                      : undefined
                  }
                />
                {active?.position && (
                  <circle
                    className="turn-light"
                    r="1"
                    fill="url(#lantern)"
                    pointerEvents="none"
                    style={{
                      transform: `translate(${middle(active).x * board.step}px, ${middle(active).y * board.step}px) scale(${board.step * 2.6})`,
                    }}
                  />
                )}
                {corner && hover && (
                  <rect
                    className={"fog-brush" + (brush.shown ? "" : " covering")}
                    x={Math.min(corner.x, hover.x) * board.step}
                    y={Math.min(corner.y, hover.y) * board.step}
                    width={(Math.abs(corner.x - hover.x) + 1) * board.step}
                    height={(Math.abs(corner.y - hover.y) + 1) * board.step}
                    strokeWidth={board.step * 0.06}
                  />
                )}
                {area && <Template area={area} step={board.step} />}
                {guided &&
                  pos &&
                  !(guided.goal.x === pos.x && guided.goal.y === pos.y) &&
                  !pieceAt(guided.goal) && (
                    <Trail
                      start={pos}
                      step={board.step}
                      size={wide}
                      left={
                        running && speed && selected === fight?.current
                          ? Math.max(
                              0,
                              Math.floor(speed / 5) - (fight?.moved ?? 0),
                            )
                          : undefined
                      }
                      {...guided}
                    />
                  )}
                {board.tokens.map(
                  (t) =>
                    t.position && (
                      <Pawn
                        key={t.id}
                        piece={t}
                        step={board.step}
                        selected={t.id === selected}
                        current={t.id === fight?.current}
                        pointed={t.id === pointed}
                        aimed={dice.targets.includes(t.id)}
                        held={t.id === selected ? hand : null}
                        hurt={floats.find((f) => f.piece === t.id)?.amount}
                      />
                    ),
                )}
                <Wounds floats={floats} step={board.step} drop={forget} />
                {ping && (
                  <g
                    key={ping.n}
                    className="ping"
                    pointerEvents="none"
                    transform={`translate(${(ping.x + 0.5) * board.step} ${(ping.y + 0.5) * board.step}) scale(${board.step})`}
                  >
                    <circle r="1.200" />
                    <circle r=".5" />
                  </g>
                )}
                {start && mode === "Misura" && (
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
        )}
        <div className="portal board-panel" key={String(dm)}>
          {board && (
            <div className="turns" hidden={mobile && tab !== "Turni"}>
              {message && <p role="alert">{message}</p>}
              <Turns
                table={table}
                dice={dice}
                sittings={sittings}
                selected={selected}
                point={point}
                place={place}
                pick={(id) => {
                  select(id);
                  tool("Seleziona");
                  measure([]);
                }}
              />
              {token && (
                <PieceCard
                  key={token.id}
                  table={table}
                  dice={dice}
                  token={token}
                  free={free}
                  setFree={setFree}
                  place={place}
                  forget={() => pick("")}
                  walk={(x, y) => void go({ x, y })}
                />
              )}
              {dm &&
                board.edges.map(
                  (e, i) =>
                    ["door", "secret"].includes(e.kind) && (
                      <button
                        disabled={busy || fight?.paused}
                        key={i}
                        onClick={() =>
                          call("board_action", {
                            expected: board.version,
                            action: "door",
                            door: i,
                          })
                        }
                      >
                        {board.opened.includes(i) ? "Chiudi" : "Apri"} porta{" "}
                        {e.kind === "secret" ? "segreta " : ""}
                        {i + 1}
                      </button>
                    ),
                )}
            </div>
          )}
          <div
            className="board-switch"
            role="group"
            aria-label="Pannello di gioco"
          >
            {tabs.map((label) => (
              <button
                key={label}
                aria-pressed={label === tab}
                onClick={() => {
                  show(label);
                  if (label === "Scheda") reload();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="board-book" hidden={tab === "Turni"}>
            {message && (!board || mobile) && <p role="alert">{message}</p>}
            <div hidden={tab !== "Chat"}>
              <Chat
                db={db}
                cid={cid}
                uid={uid}
                embedded={tab === "Chat"}
                pulse={live.pulse}
                actions={
                  dm
                    ? (roll) => (
                        <Apply table={table} dice={dice} message={roll} />
                      )
                    : undefined
                }
              />
            </div>
            {tab === "Scheda" && (
              <>
                <DiceBar table={table} dice={dice} />
                {token?.monster ? (
                  <CreatureSheet
                    key={token.id}
                    table={table}
                    dice={dice}
                    token={token}
                    place={place}
                  />
                ) : (
                  <TableSheet
                    table={table}
                    dice={dice}
                    sheets={sheets}
                    failed={unread}
                    chosen={sheet}
                    choose={choose}
                  />
                )}
                <FreeRoll
                  dice={dice}
                  piece={
                    token?.control && token.position ? token.id : undefined
                  }
                />
              </>
            )}
            {tab === "Pedine" && (
              <>
                {board && (
                  <details className="table-scenes">
                    <summary>Scene</summary>
                    <Scenes db={db} cid={cid} onChange={live.refresh} />
                  </details>
                )}
                <Muster table={table} sheets={sheets ?? []} place={place} />
              </>
            )}
            {tab === "Bottino" && (
              <LootPanel
                table={table}
                sheets={(sheets ?? []).filter((s) => !s.readOnly)}
              />
            )}
            <div hidden={tab !== "Diario"}>
              <FieldJournal
                visible={tab === "Diario"}
                db={db}
                cid={cid}
                dm={dm}
                people={people}
              />
            </div>
            {tab === "Manuali" && <Shelf db={db} cid={cid} player={!dm} />}
            {tab === "Sessione" && (
              <SessionPanel table={table} sittings={sittings} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
