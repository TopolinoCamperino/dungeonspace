import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { Chat } from "./chat";
import { FieldJournal } from "./board-notes";
import type { Blast } from "../../packages/domain/creature";
import { reach } from "../../packages/domain/path";
import {
  areas,
  covers,
  Darkness,
  distance,
  doorName,
  Drawn,
  feet,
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
import {
  nameOf,
  useSketch,
  useTable,
  type Sketch,
  type Table,
  type Token,
} from "./board-table";
import { Apply, DiceBar, FreeRoll, useDice } from "./board-dice";
import { stepName, Steps } from "./board-steps";
import { kindOf, packs, Turns } from "./board-turns";
import { PieceBar, pieceItems, type Hold } from "./board-piece";
import { AreaResult, BlastPanel, rollSaves } from "./board-area";
import { GroupBar, groupItems } from "./board-group";
import { Flyout, lines, Tips, type Item, type Popup } from "./board-menu";
import { Icon, IconButton, type IconName } from "./board-icons";
import { Muster } from "./board-creatures";
import { CreatureSheet, type Tally } from "./board-creature-sheet";
import { portraitOf, Roster, tableSheet, useSheets } from "./board-sheet";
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
import { openScene, Scenes, type Scene } from "./scenes";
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
const centre = ({ x, y }: Cell): Cell => ({ x: x + 0.5, y: y + 0.5 });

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
  /** The piece that strikes the next one pressed, while it is the chosen one. */
  const [striker, arm] = useState("");
  /** More pieces chosen together by a master, the last one included. */
  const [group, gather] = useState<string[]>([]);
  /** The first square of the rectangle that chooses pieces. */
  const [net, cast] = useState<Cell | null>(null);
  /** An attack that waits for its place on the map. */
  const [blast, charge] = useState<{ blast: Blast; tally?: Tally }>();
  /** Measures and areas are shown to everyone while they are drawn. */
  const [shared, share] = useState(true);
  const [scenes, list] = useState<Scene[]>([]);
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
  const [pointed, point] = useState<string[]>([]);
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
    arm("");
    gather([]);
    charge(undefined);
    tool("Seleziona");
    scale(1);
  }, [board?.image]);
  const token = board?.tokens.find((t) => t.id === selected);
  const fight = board?.combat;
  const running = !!fight?.round;
  const active = board?.tokens.find((t) => t.id === fight?.current);
  const striking = !!token && striker === token.id;
  const faces = useMemo(
    () =>
      new Map(
        sheets?.flatMap((sheet) => {
          const face = portraitOf(sheet);
          return face ? [[sheet.sheet_id, face] as const] : [];
        }),
      ),
    [sheets],
  );
  const survey = useCallback(async () => {
    const { data, error } = await db.rpc("scenes", { cid });
    if (!error && Array.isArray(data)) list(data);
  }, [db, cid]);
  useEffect(() => {
    if (dm) void survey();
  }, [dm, survey, board?.generation]);
  const scene = scenes.find((one) => one.live);
  const changed = () => {
    live.refresh();
    void survey();
  };
  const chosen =
    board?.tokens.filter((t) => t.position && group.includes(t.id)) ?? [];
  const grouped = dm && chosen.length > 1;
  /** Chooses these pieces together, or the only one. */
  function together(ids: string[]) {
    arm("");
    warn("");
    pick(ids.at(-1) ?? "");
    gather(ids.length > 1 ? ids : []);
  }
  function join(id: string) {
    if (!dm) return select(id);
    const now = grouped
      ? chosen.map((t) => t.id)
      : token?.position
        ? [token.id]
        : [];
    together(now.includes(id) ? now.filter((one) => one !== id) : [...now, id]);
  }
  function select(id: string) {
    pick(id);
    gather([]);
    arm("");
    warn("");
  }
  function place(ids: string[]) {
    carry(ids);
    arm("");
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
    if (grouped) {
      await call(
        "group_pieces",
        {
          scene: board.generation,
          pieces: chosen.map((t) => t.id),
          action: "move",
          dx: goal.x - pos.x,
          dy: goal.y - pos.y,
        },
        { refused: "Il gruppo non si può spostare adesso." },
      );
      return;
    }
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
    mode === "Seleziona" &&
    !carried.length &&
    !striking &&
    !grouped &&
    !net &&
    canMove &&
    pos &&
    hover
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
  const last = end ?? hover;
  const sketch: Sketch | null =
    mode === "Misura" && start
      ? {
          shape: "Misura",
          length: 0,
          from: centre(start),
          to: last ? centre(last) : undefined,
        }
      : mode === "Area" && start
        ? area
        : null;
  useSketch(table, shared ? sketch : null);
  const finished = mode === "Misura" ? !!end : settled;
  const own = (board?.marks ?? []).filter((mark) => dm || mark.by === uid);
  const unpin = (marks: string[]) => void call("unpin_sketches", { marks });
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
    if (striking) return hit && hit.id !== selected ? lash(hit.id) : undefined;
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
    charge(undefined);
    measure([]);
    carry([]);
    arm("");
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
  /** The weapons, next to the piece to strike. */
  function lash(id: string) {
    const box = scroll.current
      ?.querySelector(`[data-pawn="${CSS.escape(id)}"]`)
      ?.getBoundingClientRect();
    arm("");
    if (box) open({ x: box.right, y: box.top, piece: id, only: "swords" });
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
    burst: (blast, targets, tally) => void launch(blast, targets, tally),
    join: dm && token?.position ? (piece) => join(piece.id) : undefined,
    strike(piece) {
      take("Seleziona");
      select(piece.id);
      arm(piece.id);
    },
    read,
    forget: () => select(""),
  };
  function ask(x: number, y: number, target?: Element | null) {
    // With pieces in hand the right button puts them back, as everywhere.
    if (
      (carried.length || corner || striking) &&
      scroll.current?.contains(target ?? null)
    )
      return void release();
    const spot = cellAt({ clientX: x, clientY: y });
    const near = target?.closest("[data-door]")?.getAttribute("data-door");
    const piece =
      target?.closest("[data-piece]")?.getAttribute("data-piece") ??
      (spot && scroll.current?.contains(target ?? null)
        ? pieceAt(spot.cell)?.id
        : undefined);
    if (piece && grouped && group.includes(piece))
      return open({ x, y, list: "group" });
    open({
      x,
      y,
      piece,
      cell: spot?.cell,
      spot: spot && board ? crossing(spot.exact, board.step) : undefined,
      door: near ? Number(near) : undefined,
    });
  }
  /** The attack is known, its place on the map is not yet. */
  function lay(blast: Blast, tally?: Tally) {
    take("Area");
    charge({ blast, tally });
    if (blast.shape) form(blast.shape);
    if (blast.length) extend(blast.length);
  }
  async function launch(blast: Blast, targets: string[], tally?: Tally) {
    const rid = crypto.randomUUID();
    const { label, formula, type, ability, dc, half } = blast;
    const { ok } = await call(
      "area_roll",
      {
        rid,
        label,
        formula,
        ability,
        dc,
        half,
        targets,
        harm_type: type || null,
        piece: attacker?.id ?? null,
        hidden: dice.hidden,
      },
      { quiet: true, refused: "Attacco non riuscito. Controlla i bersagli." },
    );
    if (!ok) return;
    take("Seleziona");
    if (!mobile) show("Chat");
    if (tally && attacker)
      void call("use_creature", {
        piece: attacker.id,
        name: tally.name,
        spent: Math.min(
          tally.uses,
          (attacker.monster?.used?.[tally.name] ?? 0) + 1,
        ),
      });
    // Characters roll for themselves, creatures at once.
    const foes = board?.tokens.filter(
      (t) => targets.includes(t.id) && !t.party,
    );
    if (dm && foes?.length)
      await rollSaves(
        table,
        { sender: uid, request: rid, ability },
        foes,
        sheets,
      );
  }
  /** Lets go of what is in hand. */
  function release() {
    if (carried.length) carry([]);
    else if (corner) setCorner(null);
    else if (net) cast(null);
    else if (striking) arm("");
    else if (points.length) measure([]);
    else return false;
    return true;
  }
  const popped = board?.tokens.find((t) => t.id === popup?.piece);
  /** The pieces to put on the map, copies together. */
  const waiting = (pieces: Token[], run: (piece: Token) => void) => {
    const line = (t: Token): Item => ({
      label: t.label,
      icon: "pawn",
      disabled: busy,
      run: () => run(t),
    });
    return packs(pieces).map(({ name, pieces }): Item =>
      pieces.length > 1
        ? {
            label: name,
            icon: "group",
            hint: "×" + pieces.length,
            items: pieces.map(line),
          }
        : line(pieces[0]),
    );
  };
  /** The lists that open from the top of the table. */
  function listed(what: NonNullable<Popup["list"]>) {
    if (what === "waiting")
      return {
        title: "Da collocare",
        items: waiting(
          board?.tokens.filter((t) => !t.position) ?? [],
          (piece) => {
            place([piece.id]);
            select(piece.id);
          },
        ),
      };
    if (what === "scenes")
      return {
        title: "Scene",
        items: [
          ...scenes.map((one, i): Item => ({
            // Two scenes may bear the same name.
            label:
              one.title +
              (scenes.findIndex((s) => s.title === one.title) < i
                ? " · " + (i + 1)
                : ""),
            icon: "scene",
            checked: one.live,
            hint: one.placed ? String(one.placed) : undefined,
            run: () =>
              void (
                one.live
                  ? Promise.resolve(undefined)
                  : openScene(db, cid, one.id)
              ).then((problem) => {
                if (problem) warn(problem);
                changed();
              }),
          })),
          {
            label: "Allestisci le scene",
            icon: "manage",
            apart: true,
            run: () => show("Scene"),
          } satisfies Item,
        ],
      };
    if (what === "group") {
      const items = groupItems(many);
      const only = items.find((item) => item.icon === popup?.only);
      return {
        title: only?.label ?? chosen.length + " pedine",
        ...(only ? { panel: only.panel } : { items: grouped ? items : [] }),
      };
    }
    if (what === "blast")
      return {
        title: blast ? blast.blast.label : "Attacco ad area",
        panel: (close: () => void) => (
          <BlastPanel
            attacker={attacker}
            sheets={sheets}
            caught={settled ? caught : undefined}
            ready={blast?.blast}
            busy={busy}
            go={(made, targets, tally) => {
              close();
              if (settled) void launch(made, targets, tally ?? blast?.tally);
              else lay(made, tally);
            }}
          />
        ),
      };
    const copies = (board?.tokens ?? []).filter(
      (t) => t.position && kindOf(t) === what.copies,
    );
    return {
      title: what.copies,
      items: [
        ...lines(
          dm && {
            label: "Seleziona tutte",
            icon: "group",
            hint: "×" + copies.length,
            run: () => {
              take("Seleziona");
              together(copies.map((t) => t.id));
            },
          },
        ),
        ...copies.map((t): Item => ({
          label: t.label,
          icon: t.state === "down" ? "skull" : "pawn",
          checked: t.id === selected,
          hint:
            t.hp != null
              ? t.hp + (t.maximum ? "/" + t.maximum : "")
              : undefined,
          run: () => choose(t.id),
        })),
      ],
    };
  }
  /** The last action, of anyone at the table. */
  async function revert(again: boolean) {
    const step = again ? board?.redo : board?.undo;
    if (!board || !step || still) return;
    const text =
      (again ? "Ripetuto: " : "Annullato: ") +
      stepName(step, board.tokens) +
      ".";
    const { ok, data } = await call("step_back", { step: step.id, again });
    if (!ok) return;
    if (data === false)
      return warn(
        "Nel frattempo qualcosa è cambiato: questa azione non si può più " +
          (again ? "ripetere." : "annullare."),
      );
    warn(text);
    setTimeout(() => warn((now) => (now === text ? "" : now)), 4000);
  }
  /** Pressed in the row above the map. */
  function choose(id: string, more = false) {
    find(id);
    if (more && dm) {
      take("Seleziona");
      return join(id);
    }
    if (striking && id !== selected) return lash(id);
    select(id);
    take("Seleziona");
  }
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
    const drawnHere = own.filter(({ shape, ...rest }) =>
      shape === "Misura"
        ? [rest.from, rest.to].some(
            (p) =>
              p && Math.floor(p.x) === cell.x && Math.floor(p.y) === cell.y,
          )
        : covers({ ...rest, shape }, { position: cell }),
    );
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
          label: "Sposta qui " + (grouped ? "il gruppo" : token.label),
          icon: "walk",
          hint:
            loose || grouped ? undefined : steps ? steps * 5 + " ft" : "chiuso",
          disabled: !loose && !grouped && !steps,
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
          ...waiting(away, (t) => void settle([t.id], cell)),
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
      drawnHere.length > 0 && {
        label: "Togli i disegni qui",
        icon: "erase",
        disabled: busy,
        run: () => unpin(drawnHere.map((mark) => mark.id)),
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
    const letter = event.key.toLowerCase();
    // After a damage the empty field of the hit points still has the focus.
    const writing =
      target.closest?.("input, textarea, select, [contenteditable], dialog") &&
      !(
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        !target.value
      );
    if (
      dm &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.defaultPrevented &&
      !popup &&
      !writing &&
      (letter === "z" || (letter === "y" && !event.shiftKey)) &&
      !document.querySelector("dialog[open]")
    ) {
      event.preventDefault();
      if (!event.repeat) void revert(letter === "y" || event.shiftKey);
      return;
    }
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
      else if (selected) select("");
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
  const many = { table, dice, pieces: chosen, forget: () => select("") };
  /** The usual sizes, and the one of the attack in hand. */
  const sizes = [...new Set([1, 2, 3, 4, 6, 8, 10, 12, 18, 20, length])].sort(
    (a, b) => a - b,
  );
  const over = (event: { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top, above: true };
  };
  /** While one of the group is pulled, the others follow it. */
  function heldAt(t: Token) {
    if (!hand || !board || !token?.position || !t.position) return null;
    if (t.id === selected) return hand;
    if (!grouped || !group.includes(t.id)) return null;
    const from = middle(token),
      to = middle(t);
    return {
      x: hand.x + (to.x - from.x) * board.step,
      y: hand.y + (to.y - from.y) * board.step,
    };
  }
  /** At the end of the bar of measures and areas: who sees them, and how long. */
  const drawing = (
    <div className="choices" role="group" aria-label="Disegni">
      <IconButton
        icon={shared ? "eye" : "unseen"}
        label="Visibile a tutti"
        tip={shared ? "Tutti vedono ciò che disegni" : "Lo vedi solo tu"}
        aria-pressed={shared}
        onClick={() => share(!shared)}
      />
      <IconButton
        icon="pin"
        label="Fissa sulla mappa"
        tip="Fissa sulla mappa, per tutti"
        disabled={!finished || busy}
        onClick={() =>
          void call("pin_sketch", { sketch }).then(
            ({ ok }) => ok && measure([]),
          )
        }
      />
      {own.length > 0 && (
        <IconButton
          icon="erase"
          badge={own.length}
          label={`Togli i disegni fissati (${own.length})`}
          tip={dm ? "Togli i disegni fissati" : "Togli i tuoi disegni"}
          disabled={busy}
          onClick={() => unpin(own.map((mark) => mark.id))}
        />
      )}
    </div>
  );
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
              {dm && board && (
                <button
                  className="scene-name"
                  aria-haspopup="menu"
                  aria-label={"Scena al tavolo: " + (scene?.title ?? "mappa")}
                  data-tip="Cambia scena"
                  onClick={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    void survey();
                    open({ x: box.left, y: box.bottom, list: "scenes" });
                  }}
                >
                  <span>{scene?.title ?? "Scene"}</span>
                  <Icon name="down" size={15} />
                </button>
              )}
            </span>
          )}
        </div>
        {board && (
          <Turns
            table={table}
            dice={dice}
            sittings={sittings}
            selected={grouped ? chosen.map((t) => t.id) : [selected]}
            point={point}
            place={place}
            pick={choose}
            open={open}
            faces={faces}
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
              <Scenes icons db={db} cid={cid} onChange={changed} />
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
              {dm && <Steps board={board} disabled={still} back={revert} />}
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
                if (
                  dm &&
                  e.shiftKey &&
                  !e.button &&
                  mode === "Seleziona" &&
                  !carried.length &&
                  !striking &&
                  spot
                ) {
                  cast(spot.cell);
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
                    if (grouped && group.includes(pull.piece)) pick(pull.piece);
                    else select(pull.piece);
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
                if (net) {
                  const end = cellAt(e)?.cell ?? hover ?? net;
                  cast(null);
                  // The click that follows is not one on the map.
                  drag.current = { x: 0, y: 0, left: 0, top: 0, moved: true };
                  const hit = pieceAt(end);
                  if (end.x === net.x && end.y === net.y)
                    return void (hit && join(hit.id));
                  const [left, right] = [net.x, end.x].sort((a, b) => a - b),
                    [top, bottom] = [net.y, end.y].sort((a, b) => a - b);
                  return together(
                    board.tokens
                      .filter(
                        ({ position: at, size = 1 }) =>
                          at &&
                          at.x <= right &&
                          at.x + size > left &&
                          at.y <= bottom &&
                          at.y + size > top,
                      )
                      .map((t) => t.id),
                  );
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
                cast(null);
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
                {net && hover && (
                  <rect
                    className="net"
                    x={Math.min(net.x, hover.x) * board.step}
                    y={Math.min(net.y, hover.y) * board.step}
                    width={(Math.abs(net.x - hover.x) + 1) * board.step}
                    height={(Math.abs(net.y - hover.y) + 1) * board.step}
                    strokeWidth={board.step * 0.06}
                  />
                )}
                {board.marks?.map((mark) => (
                  <Drawn key={mark.id} sketch={mark} step={board.step} fixed />
                ))}
                {live.sketches
                  .filter((one) => one.by !== uid)
                  .map((one) => (
                    <Drawn
                      key={one.by}
                      sketch={one}
                      step={board.step}
                      who={nameOf(people.find((p) => p.id === one.by))}
                    />
                  ))}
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
                        face={faces.get(t.sheet ?? "")}
                        step={board.step}
                        selected={
                          grouped ? group.includes(t.id) : t.id === selected
                        }
                        current={t.id === fight?.current}
                        pointed={pointed.includes(t.id)}
                        aimed={dice.targets.includes(t.id)}
                        held={heldAt(t)}
                        hurt={floats.find((f) => f.piece === t.id)?.amount}
                      />
                    ),
                )}
                {sketch?.shape === "Misura" && (
                  <Drawn sketch={sketch} step={board.step} />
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
              ) : striking && token ? (
                <>
                  <Icon name="swords" />
                  <p role="status">Scegli chi attacca {token.label}</p>
                  <IconButton
                    icon="blast"
                    label="Attacco ad area"
                    aria-haspopup="dialog"
                    onClick={(e) => open({ ...over(e), list: "blast" })}
                  />
                  <IconButton
                    icon="close"
                    label="Annulla"
                    shortcut="Esc"
                    onClick={() => arm("")}
                  />
                </>
              ) : mode === "Misura" ? (
                <>
                  <Icon name="measure" />
                  <p aria-live="polite">
                    {end
                      ? "Distanza · " + feet(distance(start, end))
                      : start
                        ? "Indica la seconda casella"
                        : "Indica la prima casella"}
                  </p>
                  {drawing}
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
                      {sizes.map((n) => (
                        <option key={n} value={n}>
                          {n * 5} ft
                        </option>
                      ))}
                    </select>
                  </label>
                  {blast && (
                    <p>
                      {blast.blast.label} · TS {blast.blast.ability} CD{" "}
                      {blast.blast.dc}
                    </p>
                  )}
                  {settled && (
                    <IconButton
                      icon="blast"
                      badge={caught.length}
                      className="lit burst"
                      label={`Attacca chi è dentro (${caught.length})`}
                      tip="Attacca chi è dentro"
                      aria-haspopup="dialog"
                      disabled={!caught.length}
                      onClick={(e) => open({ ...over(e), list: "blast" })}
                    />
                  )}
                  {settled ? (
                    <IconButton
                      icon="target"
                      label={`Prendi di mira chi è dentro (${caught.length})`}
                      tip="Prendi di mira chi è dentro"
                      disabled={!caught.length}
                      onClick={() => dice.aimAt(caught.map((t) => t.id))}
                    />
                  ) : (
                    <p>{areas[shape]}</p>
                  )}
                  {drawing}
                </>
              ) : mode === "Nebbia" ? (
                <FogTools {...{ table, brush, tiles }} change={setBrush} />
              ) : mode === "Indica" ? (
                <>
                  <Icon name="ping" />
                  <p>Clicca un punto: lo vedranno tutti per qualche secondo.</p>
                </>
              ) : grouped ? (
                <GroupBar group={many} open={open} />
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
            <div hidden={tab !== "Chat" && tab !== "Scheda"}>
              <DiceBar table={table} dice={dice} />
            </div>
            <div hidden={tab !== "Chat"}>
              <Chat
                dice={dice}
                db={db}
                cid={cid}
                uid={uid}
                embedded
                away={tab !== "Chat"}
                onNews={(n) => tab !== "Chat" && count((now) => now + n)}
                pulse={live.pulse}
                actions={(roll) =>
                  roll.detail?.area ? (
                    <AreaResult
                      table={table}
                      dice={dice}
                      sheets={sheets}
                      message={roll}
                    />
                  ) : (
                    dm && <Apply table={table} dice={dice} message={roll} />
                  )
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
                    <CreatureSheet
                      key={token.id}
                      table={table}
                      dice={dice}
                      token={token}
                      place={place}
                    />
                  </>
                ) : (
                  <Roster
                    table={table}
                    sheets={sheets}
                    failed={unread}
                    open={unfold}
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
              <Muster table={table} sheets={sheets ?? []} place={place} />
            )}
            {tab === "Scene" && (
              <Scenes icons db={db} cid={cid} onChange={changed} />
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
                  (popup.only === "condition"
                    ? "Condizioni · "
                    : popup.only === "swords"
                      ? "Attacco contro "
                      : "") + (popped?.label ?? "Pedina"),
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
            : popup.list
              ? listed(popup.list)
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
