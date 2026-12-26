import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { Chat } from "./chat";
import { FieldJournal } from "./board-notes";
import { reach } from "../../packages/domain/path";
import {
  areas,
  covers,
  Darkness,
  doorName,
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
import { useTable, type Table, type Token } from "./board-table";
import { Apply, DiceBar, FreeRoll, useDice } from "./board-dice";
import { Turns } from "./board-turns";
import { PieceBar, pieceItems, type Hold } from "./board-piece";
import { Flyout, lines, Tips, type Item, type Popup } from "./board-menu";
import { Icon, IconButton, type IconName } from "./board-icons";
import { Muster } from "./board-creatures";
import { CreatureSheet } from "./board-creature-sheet";
import { Roster, tableSheet, useSheets } from "./board-sheet";
import { useSheetWindows } from "./sheet-window";
import type { Sheet } from "./sheets";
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
  Seleziona: ["select", "S"],
  Sposta: ["pan", "T"],
  Misura: ["measure", "M"],
  Area: ["area", "A"],
  Indica: ["ping", "I"],
  Nebbia: ["fog", "N"],
} as const satisfies Record<string, readonly [IconName, string]>;
type Mode = keyof typeof modes;
const shapes = {
  Raggio: "circle",
  Cubo: "cube",
  Cono: "cone",
  Linea: "line",
} as const satisfies Record<Area["shape"], IconName>;
const sections = {
  Chat: "chat",
  Scheda: "sheet",
  Pedine: "pawn",
  Scene: "scene",
  Bottino: "loot",
  Diario: "journal",
  Manuali: "books",
  Sessione: "session",
} as const satisfies Record<string, IconName>;
type Section = keyof typeof sections;
/** The origin of an area snaps to the nearest corner or centre of a cell. */
const crossing = ({ x, y }: Cell, step: number): Cell => ({
  x: Math.round((x / step) * 2) / 2,
  y: Math.round((y / step) * 2) / 2,
});
const feet = (squares: number) =>
  (squares === 1 ? "1 casella" : squares + " caselle") +
  " · " +
  squares * 5 +
  " ft";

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
  const windows = useSheetWindows();
  /** The panel shows the sheet of the chosen creature, not the characters. */
  const [beast, showBeast] = useState(false);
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
  // A pull moves the map, or the piece it started from.
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    piece?: string;
    moved: boolean;
    /** Held with the right button, which opens a menu if it does not move. */
    right?: boolean;
    /** The browser has already asked for the menu: Windows does it later. */
    menu?: boolean;
  } | null>(null);
  const [popup, open] = useState<Popup | null>(null);
  /** When a press that wants no other menu ended. */
  const quiet = useRef(0);
  /** A finger held still. */
  const press = useRef({ timer: 0, x: 0, y: 0 });
  const root = useRef<HTMLDivElement>(null);
  const [news, count] = useState(0);
  const [hand, hold] = useState<Cell | null>(null);
  const [hover, aim] = useState<Cell | null>(null);
  const [pointed, point] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ x: number; y: number; u: number; v: number }>(null);
  const [media] = useState(() => matchMedia("(max-width: 780px)"));
  const [mobile, resize] = useState(media.matches);
  const [pane, show] = useState<Section | "">(media.matches ? "" : "Chat");
  const tabs = (Object.keys(sections) as Section[]).filter(
    (name) => dm || !["Pedine", "Scene"].includes(name),
  );
  const tab = pane && tabs.includes(pane) ? pane : "";
  const [start, end] = points;
  useEffect(() => {
    const change = () => {
      resize(media.matches);
      show(media.matches ? "" : "Chat");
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
  }
  function place(ids: string[]) {
    carry(ids);
    tool("Seleziona");
    if (mobile) show("");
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
          (dm ? " Con il fantasma, qui sotto, puoi ignorare i muri." : ""),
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
  const settle = (pieces: string[], cell: Cell) =>
    call("board_place", {
      scene: board?.generation,
      pieces,
      cx: cell.x,
      cy: cell.y,
    });
  async function drop(cell: Cell) {
    if ((await settle(carried, cell)).ok) carry([]);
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
      return measure([
        ...(directed && points.length === 1 ? points : []),
        crossing(exact, board.step),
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
    } else if (canMove && pos) void go(cell);
    else if (token && !pos && dm) void settle([token.id], cell);
  }
  const door = (index: number) =>
    void call("board_action", {
      expected: board?.version,
      action: "door",
      door: index,
    });
  const still = busy || !!fight?.paused;
  function take(next: Mode) {
    tool(next);
    measure([]);
    carry([]);
  }
  /** Brings a piece on screen, when it is out of it. */
  function find(id: string) {
    const area = scroll.current;
    const pawn = area?.querySelector(`[data-pawn="${CSS.escape(id)}"]`);
    if (!area || !pawn) return;
    const box = pawn.getBoundingClientRect(),
      view = area.getBoundingClientRect();
    const x = box.left + box.width / 2 - view.left,
      y = box.top + box.height / 2 - view.top;
    if (x > 0 && y > 0 && x < view.width && y < view.height) return;
    area.scrollBy({ left: x - view.width / 2, top: y - view.height / 2 });
  }
  // On a phone the sheet covers the page: another window would hide the table.
  const unfold = (sheet: Sheet) =>
    windows[mobile ? "show" : "detach"]({ db, cid, sheet });
  function read(piece: Token) {
    select(piece.id);
    reload();
    const sheet = sheets?.find((s) => s.sheet_id === piece.sheet);
    if (sheet) return unfold(sheet);
    showBeast(true);
    show("Scheda");
  }
  // The windows follow the table at every change, and stay when it is left.
  const { sit } = windows;
  const lend = (old: Sheet, last: string, tell: (roll: string) => void) =>
    tableSheet({
      table,
      dice,
      message,
      sheet: sheets?.find((s) => s.sheet_id === old.sheet_id) ?? old,
      last,
      tell,
    });
  const lent = useRef(lend);
  lent.current = lend;
  const { style, hidden, targets } = dice;
  const aimed = targets.join();
  useLayoutEffect(() => {
    sit({ cid, play: (...sheet) => lent.current(...sheet) });
  }, [sit, cid, board, busy, message, sheets, people, style, hidden, aimed]);
  useLayoutEffect(() => () => sit(null), [sit]);
  const attacker =
    [
      token,
      ...(dm ? [active] : (board?.tokens.filter((t) => t.mine) ?? [])),
    ].find((t) => t?.control && t.position) ?? undefined;
  const grip: Hold = {
    table,
    dice,
    sheets,
    attacker,
    free,
    setFree,
    place,
    read,
    forget: () => pick(""),
  };
  function ask(x: number, y: number, target?: Element | null) {
    // With pieces in hand the right button puts them back, as everywhere.
    if ((carried.length || corner) && scroll.current?.contains(target ?? null))
      return void release();
    const spot = cellAt({ clientX: x, clientY: y });
    const near = target?.closest("[data-door]")?.getAttribute("data-door");
    const piece =
      target?.closest("[data-piece]")?.getAttribute("data-piece") ??
      (spot && scroll.current?.contains(target ?? null)
        ? pieceAt(spot.cell)?.id
        : undefined);
    open({
      x,
      y,
      piece,
      cell: spot?.cell,
      spot: spot && board ? crossing(spot.exact, board.step) : undefined,
      door: near ? Number(near) : undefined,
    });
  }
  /** Lets go of what is in hand. */
  function release() {
    if (carried.length) carry([]);
    else if (corner) setCorner(null);
    else if (points.length) measure([]);
    else return false;
    return true;
  }
  const popped = board?.tokens.find((t) => t.id === popup?.piece);
  function here(at: Popup): Item[] {
    if (!board) return [];
    const { cell, spot } = at;
    const whole: Item[] = lines(
      dm && {
        label: "Aggiungi pedine",
        icon: "pawn",
        run: () => show("Pedine"),
      },
      dm && {
        label: "Cambia scena",
        icon: "scene",
        run: () => show("Scene"),
      },
      {
        label: "Griglia",
        icon: "grid",
        apart: true,
        checked: grid,
        run: () => showGrid(!grid),
      },
      {
        label: "Mappa intera",
        icon: "fit",
        disabled: zoom === 1,
        run: () => scale(1),
      },
    );
    // Beside the map there are only the things that regard all of it.
    if (!cell) return whole;
    const fog = dm ? board.fog : undefined;
    const steps =
      pos && canMove && !loose ? (way?.(cell)?.length ?? 0) : undefined;
    const uncover = (shown: boolean, all = false) =>
      void call("reveal", {
        scene: board.generation,
        who: brush.who || null,
        spots: all ? null : within(fog!, cell, cell),
        shown,
      });
    const away = board.tokens.filter((t) => !t.position && dm);
    const group = away.filter((t) => t.party);
    return lines(
      dm &&
        at.door !== undefined &&
        !!board.edges[at.door] && {
          label: doorName(board, board.opened, at.door),
          icon: board.opened.includes(at.door) ? "door" : "opened",
          disabled: still,
          run: () => door(at.door!),
        },
      !!token &&
        !!pos &&
        canMove && {
          label: "Sposta qui " + token.label,
          icon: "walk",
          hint: loose ? undefined : steps ? steps * 5 + " ft" : "chiuso",
          disabled: !loose && !steps,
          run: () => void go(cell),
        },
      away.length > 0 && {
        label: "Colloca qui",
        icon: "put",
        items: lines(
          group.length > 1 && {
            label: "Tutto il gruppo",
            icon: "group",
            hint: String(group.length),
            disabled: busy,
            run: () =>
              void settle(
                group.map((t) => t.id),
                cell,
              ),
          },
          ...away.map((t): Item => ({
            label: t.label,
            icon: "pawn",
            disabled: busy,
            run: () => void settle([t.id], cell),
          })),
        ),
      },
      {
        label: "Indica a tutti",
        icon: "ping",
        apart: true,
        run: () =>
          void call("board_ping", { cx: cell.x, cy: cell.y }, { quiet: true }),
      },
      {
        label: "Misura da qui",
        icon: "measure",
        run: () => {
          take("Misura");
          measure([cell]);
        },
      },
      {
        label: "Area da qui",
        icon: "area",
        items: (Object.keys(shapes) as Area["shape"][]).map((name) => ({
          label: name,
          icon: shapes[name],
          run: () => {
            take("Area");
            form(name);
            if (spot) measure([spot]);
          },
        })),
      },
      !!fog && {
        label: "Nebbia",
        icon: "fog",
        items: [
          {
            label: "Scopri qui",
            icon: "eye",
            disabled: busy,
            run: () => uncover(true),
          },
          {
            label: "Copri qui",
            icon: "unseen",
            disabled: busy,
            run: () => uncover(false),
          },
          {
            label: "Scopri tutto",
            icon: "sun",
            apart: true,
            disabled: busy,
            run: () => uncover(true, true),
          },
          {
            label: "Copri tutto",
            icon: "dark",
            disabled: busy,
            run: () => uncover(false, true),
          },
          {
            label: "Scopri trascinando",
            icon: "fog",
            apart: true,
            run: () => take("Nebbia"),
          },
        ],
      },
      ...whole,
    );
  }
  // The keys of the table, silent while someone writes or a window is open.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const target = event.target as Element;
    // A pressed button may lose the focus, and the menu would not hear the key.
    if (popup && event.key === "Escape" && !event.defaultPrevented)
      return open(null);
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      popup ||
      !board ||
      target.closest?.("input, textarea, select, [contenteditable], dialog") ||
      document.querySelector("dialog[open], .user-menu.open")
    )
      return;
    const onMap =
      target === document.body || !!scroll.current?.contains(target);
    if (
      event.key === "ContextMenu" ||
      (event.key === "F10" && event.shiftKey)
    ) {
      const named = target.closest("[data-piece], [data-door]");
      const spot =
        named ??
        (onMap && token?.position
          ? scroll.current?.querySelector(
              `[data-pawn="${CSS.escape(token.id)}"]`,
            )
          : null);
      if (!spot && !onMap) return;
      event.preventDefault();
      const box = (spot ?? scroll.current!).getBoundingClientRect();
      ask(
        box.left + box.width / 2,
        box.top + box.height / 2,
        spot ?? scroll.current,
      );
      return;
    }
    if (event.key === "Escape") {
      if (release()) return;
      if (mode !== "Seleziona") take("Seleziona");
      else if (selected) pick("");
      return;
    }
    const turn = {
      ArrowUp: [0, -1],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowRight: [1, 0],
    }[event.key];
    if (turn) {
      if (!pos || !canMove || !(onMap || target.closest("[data-piece]")))
        return;
      event.preventDefault();
      return void go({ x: pos.x + turn[0], y: pos.y + turn[1] });
    }
    if (event.shiftKey && event.key !== "+") return;
    const key = event.key.toUpperCase();
    const next = (Object.keys(modes) as Mode[]).find(
      (name) => modes[name][1] === key && (dm || name !== "Nebbia"),
    );
    if (next) take(next);
    else if (key === "G") showGrid(!grid);
    else if (key === "+") scale(Math.min(6, zoom + 0.5));
    else if (key === "-") scale(Math.max(1, zoom - 0.5));
    else if (key === "0") scale(1);
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current(event);
    addEventListener("keydown", listen);
    return () => {
      removeEventListener("keydown", listen);
      clearTimeout(press.current.timer);
    };
  }, []);
  const nameless = people.some((p) => p.id === uid && !p.name);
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
        Math.min(6, Math.max(1, now * Math.exp(-event.deltaY * 0.0016))),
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
    <div
      className="board"
      ref={root}
      data-panel={tab || undefined}
      onContextMenu={(e) => {
        const target = e.target as Element;
        const piece = target.closest("[data-piece]");
        if (!piece) return;
        e.preventDefault();
        ask(e.clientX, e.clientY, piece);
      }}
    >
      <header>
        <IconButton icon="back" label="Campagne" onClick={back} />
        <div className="board-name">
          <h1>{live.name || "Tavolo"}</h1>
          {(board || role) && (
            <span>
              {dm ? "Master" : "Giocatore"}
              {board && " · Scena " + board.generation}
            </span>
          )}
        </div>
        {board && (
          <Turns
            table={table}
            dice={dice}
            sittings={sittings}
            selected={selected}
            point={point}
            place={place}
            pick={(id) => {
              select(id);
              take("Seleziona");
              find(id);
            }}
          />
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
            <IconButton
              icon="refresh"
              label="Aggiorna"
              onClick={live.refresh}
            />
            {dm && board === null && !failed && tab !== "Scene" && (
              <Scenes icons db={db} cid={cid} onChange={live.refresh} />
            )}
          </div>
        ) : (
          <div className="board-area">
            <div className="rail" data-tips="right">
              <div
                className="map-rail"
                role="group"
                aria-label="Strumenti della mappa"
              >
                {(Object.keys(modes) as Mode[])
                  .filter((label) => dm || label !== "Nebbia")
                  .map((label) => (
                    <IconButton
                      key={label}
                      icon={modes[label][0]}
                      label={label}
                      shortcut={modes[label][1]}
                      aria-pressed={mode === label}
                      onClick={() => take(label)}
                    />
                  ))}
                <IconButton
                  icon="grid"
                  label="Griglia"
                  shortcut="G"
                  aria-pressed={grid}
                  onClick={() => showGrid(!grid)}
                />
              </div>
              <div className="board-tools" role="group" aria-label="Zoom">
                <IconButton
                  icon="minus"
                  label="Riduci mappa"
                  disabled={zoom === 1}
                  onClick={() => scale(Math.max(1, zoom - 0.5))}
                />
                <button
                  data-tip="Mappa intera  ·  0"
                  aria-label={`Ripristina zoom, ora al ${Math.round(zoom * 100)}%`}
                  onClick={() => scale(1)}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <IconButton
                  icon="plus"
                  label="Ingrandisci mappa"
                  disabled={zoom === 6}
                  onClick={() => scale(Math.min(6, zoom + 0.5))}
                />
              </div>
            </div>
            {active && fight && (
              <div
                className="turn-call"
                key={fight.round + active.id}
                aria-hidden="true"
                data-round={"Round " + fight.round}
                data-who={active.control && !dm ? "Tocca a te" : active.label}
              />
            )}
            {dm && tiles.share !== undefined && (
              <div className="cutting" role="status">
                Preparo la mappa per i giocatori ·{" "}
                {Math.round(tiles.share * 100)}%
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
                clearTimeout(press.current.timer);
                if (e.pointerType === "touch") {
                  const { clientX: x, clientY: y } = e;
                  const target = e.target as Element;
                  const { scrollLeft: left, scrollTop: top } = e.currentTarget;
                  const timer = window.setTimeout(() => {
                    setCorner(null);
                    hold(null);
                    // Lifting the finger is not a press on the map.
                    drag.current = { x, y, left, top, moved: true };
                    quiet.current = Date.now();
                    ask(x, y, target);
                  }, 520);
                  press.current = { timer, x, y };
                }
                const right =
                  e.button === 2 ||
                  (e.button === 0 && e.ctrlKey && e.pointerType === "mouse");
                if (e.button > 1 && !right) return;
                if (right) {
                  drag.current = {
                    x: e.clientX,
                    y: e.clientY,
                    left: e.currentTarget.scrollLeft,
                    top: e.currentTarget.scrollTop,
                    moved: false,
                    right,
                  };
                  return;
                }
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
                if (
                  e.pointerType === "touch" &&
                  Math.hypot(
                    e.clientX - press.current.x,
                    e.clientY - press.current.y,
                  ) > 8
                )
                  clearTimeout(press.current.timer);
                if (!pull || !e.buttons) return;
                const dx = e.clientX - pull.x,
                  dy = e.clientY - pull.y;
                if (!pull.moved) {
                  if (Math.hypot(dx, dy) < 6) return;
                  // With the whole map in sight there is nothing to pull.
                  const {
                    scrollWidth,
                    clientWidth,
                    scrollHeight,
                    clientHeight,
                  } = e.currentTarget;
                  if (
                    pull.right &&
                    scrollWidth <= clientWidth &&
                    scrollHeight <= clientHeight
                  )
                    return;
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
                clearTimeout(press.current.timer);
                if (drag.current?.right) {
                  const { moved, menu } = drag.current;
                  // On a Mac the press with Ctrl is followed by a click.
                  if (e.button === 2) drag.current = null;
                  else drag.current.moved = true;
                  if (moved) quiet.current = Date.now();
                  // Opened now, the menu would be closed by the request to come.
                  else if (menu || !e.button)
                    ask(e.clientX, e.clientY, e.target as Element);
                  return;
                }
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
                clearTimeout(press.current.timer);
                setCorner(null);
                drag.current = null;
                hold(null);
              }}
              onPointerLeave={() => aim(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // With a mouse the menu waits for the release: a pull moves the map.
                if (drag.current?.right) {
                  drag.current.menu = true;
                  return;
                }
                if (Date.now() - quiet.current < 700) return;
                clearTimeout(press.current.timer);
                drag.current = null;
                ask(e.clientX, e.clientY, e.target as Element);
              }}
              tabIndex={0}
              role="group"
              aria-label="Mappa"
              aria-keyshortcuts="Shift+F10"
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
                  // At 100% the whole map is in sight.
                  width: `calc(min(100cqw, 100cqh * ${board.width / board.height}) * ${zoom})`,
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
                  onDoor={dm ? door : undefined}
                  locked={mode !== "Seleziona" || carried.length > 0 || still}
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
            <div
              className="context-bar"
              data-idle={
                (!token &&
                  !carried.length &&
                  ["Seleziona", "Sposta"].includes(mode)) ||
                undefined
              }
            >
              {carried.length > 0 ? (
                <>
                  <Icon name="put" />
                  <p role="status">
                    Clicca dove collocare{" "}
                    {carried.length === 1
                      ? (board.tokens.find((t) => t.id === carried[0])?.label ??
                        "la pedina")
                      : carried.length + " pedine"}
                  </p>
                  <IconButton
                    icon="close"
                    label="Annulla"
                    shortcut="Esc"
                    onClick={() => carry([])}
                  />
                </>
              ) : mode === "Misura" ? (
                <>
                  <Icon name="measure" />
                  <p aria-live="polite">
                    {end
                      ? "Distanza · " +
                        feet(
                          Math.max(
                            Math.abs(end.x - start.x),
                            Math.abs(end.y - start.y),
                          ),
                        )
                      : start
                        ? "Indica la seconda casella"
                        : "Indica la prima casella"}
                  </p>
                </>
              ) : mode === "Area" ? (
                <>
                  <div className="choices" role="group" aria-label="Forma">
                    {(Object.keys(shapes) as Area["shape"][]).map((name) => (
                      <IconButton
                        key={name}
                        icon={shapes[name]}
                        label={name}
                        aria-pressed={shape === name}
                        onClick={() => {
                          form(name);
                          measure([]);
                        }}
                      />
                    ))}
                  </div>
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
                    <IconButton
                      icon="target"
                      badge={caught.length}
                      className="lit"
                      label={`Prendi di mira chi è dentro (${caught.length})`}
                      tip="Prendi di mira chi è dentro"
                      disabled={!caught.length}
                      onClick={() => dice.aimAt(caught.map((t) => t.id))}
                    />
                  ) : (
                    <p>{areas[shape]}</p>
                  )}
                </>
              ) : mode === "Nebbia" ? (
                <FogTools {...{ table, brush, tiles }} change={setBrush} />
              ) : mode === "Indica" ? (
                <>
                  <Icon name="ping" />
                  <p>Clicca un punto: lo vedranno tutti per qualche secondo.</p>
                </>
              ) : token ? (
                <PieceBar
                  key={token.id}
                  token={token}
                  hold={grip}
                  open={open}
                />
              ) : (
                <p className="hint">
                  {nameless
                    ? "Gli altri ti vedono senza nome. Sceglilo dal tuo account, in alto a destra."
                    : "Tasto destro su una pedina, una porta o una casella per tutte le azioni. Trascinando con il tasto destro si sposta la mappa."}
                </p>
              )}
            </div>
            {message && (
              <p className="toast" role="alert">
                {message}
                <IconButton
                  icon="close"
                  label="Chiudi avviso"
                  onClick={() => warn("")}
                />
              </p>
            )}
          </div>
        )}
        <aside
          className="portal board-panel"
          key={String(dm)}
          hidden={!tab}
          aria-label={tab || undefined}
        >
          <div className="board-book">
            {message && !board && <p role="alert">{message}</p>}
            <div hidden={tab !== "Chat"}>
              <Chat
                db={db}
                cid={cid}
                uid={uid}
                embedded
                away={tab !== "Chat"}
                onNews={(n) => tab !== "Chat" && count((now) => now + n)}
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
                {beast && token?.monster ? (
                  <>
                    <IconButton
                      icon="back"
                      label="Tutti i personaggi"
                      onClick={() => showBeast(false)}
                    />
                    <DiceBar table={table} dice={dice} />
                    <CreatureSheet
                      key={token.id}
                      table={table}
                      dice={dice}
                      token={token}
                      place={place}
                    />
                  </>
                ) : (
                  <>
                    <Roster
                      table={table}
                      sheets={sheets}
                      failed={unread}
                      open={unfold}
                    />
                    <DiceBar table={table} dice={dice} />
                  </>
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
              <Muster table={table} sheets={sheets ?? []} place={place} />
            )}
            {tab === "Scene" && (
              <Scenes icons db={db} cid={cid} onChange={live.refresh} />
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
        </aside>
        <div
          className="board-switch"
          role="group"
          aria-label="Pannello di gioco"
          data-tips="left"
        >
          {tabs.map((label) => (
            <IconButton
              key={label}
              icon={sections[label]}
              label={label}
              badge={label === "Chat" ? news : undefined}
              aria-pressed={label === tab}
              aria-expanded={label === tab}
              onClick={() => {
                // From a creature the button goes back to the characters.
                const back = label === "Scheda" && beast && !!token?.monster;
                show(label === tab && !back ? "" : label);
                showBeast(false);
                if (label === "Scheda") reload();
                if (label === "Chat") count(0);
              }}
            />
          ))}
        </div>
      </main>
      {popup && (
        <Flyout
          popup={popup}
          close={() => open(null)}
          {...(popup.piece
            ? {
                title:
                  (popup.only === "condition" ? "Condizioni · " : "") +
                  (popped?.label ?? "Pedina"),
                ...(popped &&
                  (popup.only
                    ? {
                        panel: pieceItems(popped, grip).find(
                          (item) => item.icon === popup.only,
                        )?.panel,
                      }
                    : {
                        items: pieceItems(popped, grip).filter(
                          (item) => !item.only,
                        ),
                      })),
              }
            : {
                title: popup.cell
                  ? `Casella ${popup.cell.x + 1} · ${popup.cell.y + 1}`
                  : "Mappa",
                items: here(popup),
              })}
        />
      )}
      <Tips root={root} />
    </div>
  );
}
