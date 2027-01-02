import {
  Suspense,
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
import {
  areaCoverage,
  areaPoint,
  areaPolygon,
  circular,
  covers,
  directed as isDirected,
  reachableOrigin,
  resolveArea,
  type AreaShape,
  type Barrier,
} from "../../packages/domain/area";
import { reach, seat, towards } from "../../packages/domain/path";
import {
  areas,
  Darkness,
  extent,
  doorName,
  Drawn,
  feet,
  middle,
  isOver,
  lengthen,
  onOutline,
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
  type Layer,
  type Prop,
  type Sketch,
  type Table,
  type Token,
} from "./board-table";
import { Apply, DiceBar, FreeRoll, useDice } from "./board-dice";
import { stepName, Steps } from "./board-steps";
import { kindOf, packs, Turns } from "./board-turns";
import { PieceBar, pieceItems, type Hold } from "./board-piece";
import { AreaResult, AreaSettings, BlastPanel, rollSaves } from "./board-area";
import { GroupBar, groupItems } from "./board-group";
import {
  inSight,
  layerOf,
  LayerPanel,
  layers,
  Lit,
  markItems,
  markName,
  propAt,
  PropForm,
  propItems,
  propName,
  Props,
  ThingBar,
} from "./board-layers";
import {
  brief,
  Flyout,
  lines,
  opened,
  Tips,
  titled,
  type Item,
  type Popup,
} from "./board-menu";
import { Icon, IconButton, type IconName } from "./board-icons";
import { Muster } from "./board-creatures";
import { Ghost, useHaul, type Goal, type Load } from "./board-haul";
import { CreatureSheet, type Tally } from "./board-creature-sheet";
import { portraitOf, Roster, tableSheet, useSheets } from "./board-sheet";
import { useSheetWindows } from "./sheet-window";
import type { Sheet } from "./sheets";
import { SessionPanel, useSittings } from "./board-session";
import { LootPanel } from "./board-loot";
import {
  FogTools,
  Dusk,
  Memory,
  Shroud,
  useDiscovered,
  useTiles,
  type Brush,
} from "./board-fog";
import { within } from "../../packages/domain/tiles";
import { CampaignMaps, openMap, type CampaignMap } from "./campaign-maps";
import { PrepareHere, toPrepare, type Bare } from "./map-ready";
import { Editor } from "./map-table";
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
  Sfera: "circle",
  Cilindro: "circle",
  Emanazione: "blast",
  Cubo: "cube",
  Cono: "cone",
  Linea: "line",
} as const satisfies Record<AreaShape, IconName>;
const sections = {
  Chat: "chat",
  Scheda: "sheet",
  Pedine: "pawn",
  Mappe: "scene",
  Bottino: "loot",
  Diario: "journal",
  Manuali: "books",
  Sessione: "session",
} as const satisfies Record<string, IconName>;
type Section = keyof typeof sections;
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
  const [shape, form] = useState<AreaShape>("Sfera");
  const [length, extend] = useState(4);
  const [areaWidth, widen] = useState(1);
  const [areaHeight, raiseArea] = useState(4);
  const [base, setBase] = useState<"top" | "bottom">("bottom");
  const [offset, setOffset] = useState(50);
  const [face, setFace] = useState<"side" | "top" | "bottom">("side");
  const [faceDepth, setFaceDepth] = useState(50);
  const [includeOrigin, include] = useState(false);
  const [follows, followOrigin] = useState(true);
  const [ignoreCover, disregardCover] = useState(false);
  const [areaSource, setAreaSource] = useState<{
    id: string;
    from: Cell;
    size: number;
  }>();
  const [pointer, pointArea] = useState<Cell | null>(null);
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
  const [blast, charge] = useState<{
    blast: Blast;
    tally?: Tally;
    source?: string;
  }>();
  /** Measures and areas are shown to everyone while they are drawn. */
  const [shared, share] = useState(true);
  /** Where the master works: what is added goes there, what is pressed is there. */
  const [layer, setLayer] = useState<Layer>("pieces");
  /** Layers taken off this screen. */
  const [veiled, veil] = useState<Layer[]>([]);
  /** The master looks at the map as the group does. */
  const [glance, look] = useState(false);
  /** The chosen text, picture or drawing. */
  const [held, grab] = useState("");
  /** The master is changing walls and lights, and everybody sees it. */
  const [walling, wall] = useState(false);
  /** A map without walls, on its way to the table. */
  const [bare, strip] = useState<Bare | undefined>(() => toPrepare.get(cid));
  useEffect(() => void toPrepare.delete(cid), [cid]);
  const editing = walling || !!bare;
  const [slide, setSlide] = useState<{ id: string; x: number; y: number }>();
  const [scenes, list] = useState<CampaignMap[]>([]);
  // A pull moves the map, or the piece it started from.
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    piece?: string;
    /** From where a large piece was taken to its middle, in cells. */
    grip?: Cell;
    /** A text or a picture, and where it was taken. */
    prop?: { id: string; dx: number; dy: number };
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
  /** Where the pointer is, by quarters of a cell. */
  const [near, aim] = useState<Cell | null>(null);
  const hover = near && { x: Math.floor(near.x), y: Math.floor(near.y) };
  const [pointed, point] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ x: number; y: number; u: number; v: number }>(null);
  const [media] = useState(() => matchMedia("(max-width: 780px)"));
  const [mobile, resize] = useState(media.matches);
  const [pane, show] = useState<Section | "">(media.matches ? "" : "Chat");
  const tabs = (Object.keys(sections) as Section[]).filter(
    (name) => dm || !["Pedine", "Mappe"].includes(name),
  );
  const tab = pane && tabs.includes(pane) ? pane : "";
  const [start, end] = points;
  function toggleGrid() {
    showGrid(!grid);
    if (mode === "Area" && shape !== "Emanazione") measure([]);
  }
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
    setAreaSource(undefined);
    pick("");
    carry([]);
    arm("");
    gather([]);
    charge(undefined);
    tool("Seleziona");
    scale(1);
    setLayer("pieces");
    veil([]);
    look(false);
    grab("");
    wall(false);
  }, [board?.image]);
  const token = board?.tokens.find((t) => t.id === selected);
  // Who chooses a piece goes back among the pieces. The layer of the masters stays
  // a choice: a drawing is never hidden, nor shown, by surprise.
  useEffect(() => {
    if (selected)
      setLayer((now) => (now === "map" || now === "over" ? "pieces" : now));
  }, [selected]);
  const prop = dm ? board?.props?.find((one) => one.id === held) : undefined;
  const mark = dm ? board?.marks?.find((one) => one.id === held) : undefined;
  /** Pieces are pressed from both of their layers. */
  const among = !dm || layer === "pieces" || layer === "master";
  /** What is on this screen: a layer may be off, or the view that of the group. */
  const onScreen = (t: Token) =>
    glance
      ? inSight(board!, t)
      : !dm || t.id === selected || !veiled.includes(layerOf(t));
  const drawnOn = (one: Layer = "pieces") =>
    glance ? one !== "master" : !dm || !veiled.includes(one);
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
    const { data, error } = await db.rpc("campaign_maps", { cid });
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
  function prepareHere(map: Bare) {
    if (board?.combat)
      return warn(
        "Il tavolo è occupato: concludi lo scontro in corso, poi riprova.",
      );
    take("Seleziona");
    select("");
    if (mobile) show("");
    strip(map);
  }
  const chosen =
    board?.tokens.filter((t) => t.position && group.includes(t.id)) ?? [];
  const grouped = dm && chosen.length > 1;
  /** Chooses these pieces together, or the only one. */
  function together(ids: string[]) {
    arm("");
    grab("");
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
    grab("");
    gather([]);
    arm("");
    warn("");
  }
  function place(ids: string[]) {
    wall(false);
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
  const sizeOf = (id?: string) =>
    board?.tokens.find((t) => t.id === id)?.size ?? 1;
  async function drop(point: Cell) {
    const cell = seat(board!, point, sizeOf(carried[0]));
    if ((await settle(carried, cell)).ok) carry([]);
  }
  /** Pieces let go on the map from the panel. */
  async function land(load: Load, goal: Goal) {
    take("Seleziona");
    const [pieces, size] = await Promise.all([load.bring(), load.size]);
    const cell = goal(size ?? 1);
    // Those that found no place stay in hand, for another square.
    if (pieces.length && !(await settle(pieces, cell)).ok) carry(pieces);
  }
  const haul = useHaul((event) => {
    // Enlarged, the map goes on under the panel.
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const spot =
      under && scroll.current?.contains(under) ? cellAt(event) : null;
    return spot && ((size) => seat(board!, spot.near, size));
  }, land);
  const { floats, drop: forget } = useWounds(board?.tokens);
  const speed = token?.speed;
  /** Where the chosen piece would stand: pulled there, or if one pressed now. */
  const goal =
    board && pos && near
      ? hand
        ? seat(board, { x: hand.x / board.step, y: hand.y / board.step }, wide)
        : towards(board, pos, near, wide)
      : null;
  const guided =
    mode === "Seleziona" &&
    !haul.load &&
    !carried.length &&
    !striking &&
    !grouped &&
    !net &&
    canMove &&
    pos &&
    goal
      ? loose
        ? null
        : way
          ? { goal, steps: way(goal) }
          : null
      : null;
  const blockers = useMemo(
    () =>
      board?.edges.flatMap((edge, i): Barrier[] =>
        (edge.kind !== "wall" &&
          edge.kind !== "door" &&
          edge.kind !== "secret") ||
        ("physical" in edge && edge.physical === false) ||
        board.opened.includes(i)
          ? []
          : [
              {
                a: { x: edge.a.x / board.step, y: edge.a.y / board.step },
                b: { x: edge.b.x / board.step, y: edge.b.y / board.step },
              },
            ],
      ) ?? [],
    [board],
  );
  const caster = board?.tokens.find(
    (t) => t.id === blast?.source && t.position,
  );
  const placement = (p: Cell) => {
    const target = areaPoint(p, !grid);
    return caster && !ignoreCover
      ? reachableOrigin(middle(caster), target, blockers, !grid)
      : target;
  };
  const makeSource = (t: Token) => ({
    id: t.id,
    from: t.position!,
    size: t.size ?? 1,
  });
  const directed = isDirected(shape);
  const source = shape === "Emanazione" ? areaSource : undefined;
  const originPoint =
    shape === "Emanazione"
      ? source?.from
      : (start ?? (pointer && placement(pointer)));
  const area: Area | null =
    mode === "Area" && originPoint
      ? {
          shape,
          from: originPoint,
          length,
          rules: 2024,
          free: !grid,
          includeOrigin,
          ignoreCover,
          ...(directed && {
            to: end ?? (start ? (pointer ?? undefined) : undefined),
          }),
          ...(shape === "Cubo" || shape === "Linea"
            ? { offset: offset / 100 }
            : {}),
          ...(shape === "Linea" && { width: areaWidth }),
          ...(shape === "Cubo" && { face, faceDepth: faceDepth / 100 }),
          ...(shape === "Cilindro" && { height: areaHeight, base }),
          ...(source && {
            source: source.id,
            sourceSize: source.size,
            follows,
          }),
        }
      : null;
  const placed = area && resolveArea(area, board?.tokens ?? []);
  const settled =
    !!placed &&
    (shape === "Emanazione" ? !!source : !!start && (!directed || !!end));
  const caught =
    settled && placed
      ? (board?.tokens.filter(
          (t) => onScreen(t) && covers(placed, t, blockers),
        ) ?? [])
      : [];
  const affected = useMemo(() => {
    if (!settled || !placed || placed.free || !board) return undefined;
    const { from, length, sourceSize = 1, shape } = placed;
    const points =
      circular(shape) || shape === "Emanazione"
        ? [
            { x: from.x - length, y: from.y - length },
            {
              x: from.x + length + (shape === "Emanazione" ? sourceSize : 0),
              y: from.y + length + (shape === "Emanazione" ? sourceSize : 0),
            },
          ]
        : areaPolygon(placed);
    const cells: Cell[] = [];
    const right = Math.min(
      Math.floor(board.width / board.step),
      Math.ceil(Math.max(...points.map((p) => p.x))),
    );
    const bottom = Math.min(
      Math.floor(board.height / board.step),
      Math.ceil(Math.max(...points.map((p) => p.y))),
    );
    for (
      let y = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y))));
      y < bottom;
      y++
    )
      for (
        let x = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x))));
        x < right;
        x++
      ) {
        const cell = { x, y };
        if (areaCoverage(placed, cell, blockers) >= 0.5 - 1e-9)
          cells.push(cell);
      }
    return cells;
  }, [
    settled,
    board?.width,
    board?.height,
    board?.step,
    blockers,
    placed?.shape,
    placed?.from.x,
    placed?.from.y,
    placed?.length,
    placed?.width,
    placed?.to?.x,
    placed?.to?.y,
    placed?.offset,
    placed?.face,
    placed?.faceDepth,
    placed?.free,
    placed?.sourceSize,
    placed?.ignoreCover,
  ]);
  const sourceToken = source && board?.tokens.find((t) => t.id === source.id);
  const secretSource = dm && sourceToken && !sourceToken.position?.shared;
  /** The line through these squares. */
  const ruled = (cells: Cell[]): Sketch => {
    const [from, ...rest] = cells.map(centre);
    const to = rest.pop();
    return {
      shape: "Misura",
      length: 0,
      from,
      ...(rest.length > 0 && { via: rest }),
      to,
    };
  };
  const ended = mode === "Misura" && isOver(points);
  const stops = ended ? points.slice(0, -1) : points;
  /** What is measured so far, without the part that follows the pointer. */
  const path = mode === "Misura" && start ? ruled(stops) : null;
  const tip = stops.at(-1);
  const sketch: Sketch | null =
    path && !ended && hover && !(hover.x === tip!.x && hover.y === tip!.y)
      ? ruled([...stops, hover])
      : path
        ? path
        : mode === "Area" && (start || source) && placed
          ? placed
          : null;
  // What is drawn on the layer of the masters is shown to nobody.
  const secret = dm && (layer === "master" || !!secretSource);
  useSketch(table, shared && !secret ? sketch : null);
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
      // Enough to tell which cells a piece of any size would take.
      near: {
        x: Math.floor((x / board.step) * 2) / 2 + 0.25,
        y: Math.floor((y / board.step) * 2) / 2 + 0.25,
      },
    };
  }
  const pieceAt = (cell?: Cell) =>
    cell &&
    board?.tokens.find(
      (t) =>
        t.position &&
        onScreen(t) &&
        cell.x >= t.position.x &&
        cell.x < t.position.x + (t.size ?? 1) &&
        cell.y >= t.position.y &&
        cell.y < t.position.y + (t.size ?? 1),
    );
  /** A text or a picture of the layer in hand. */
  const thingAt = (exact?: Cell) =>
    dm && board && exact && !glance && !veiled.includes(layer)
      ? propAt(board.props, layer, {
          x: exact.x / board.step,
          y: exact.y / board.step,
        })
      : undefined;
  /** A drawing of the layer in hand, pressed on its outline. */
  const drawnAt = (exact?: Cell) =>
    dm && board?.props && exact && !glance && drawnOn(layer)
      ? board.marks?.findLast(
          (one) =>
            (one.layer ?? "pieces") === layer &&
            (() => {
              const view = sketchOnMap(one);
              return (
                view &&
                onOutline(view, {
                  x: exact.x / board.step,
                  y: exact.y / board.step,
                })
              );
            })(),
        )
      : undefined;
  function sketchOnMap<T extends Sketch>(one: T): T | null {
    if (one.shape === "Misura") return one;
    const resolved = resolveArea(
      { ...one, shape: one.shape },
      board?.tokens.filter(onScreen) ?? [],
    );
    return (
      resolved && {
        ...one,
        from: resolved.from,
        sourceSize: resolved.sourceSize,
      }
    );
  }
  function seize(id: string) {
    select("");
    grab(id);
  }
  function work(next: Layer) {
    setLayer(next);
    veil(veiled.filter((one) => one !== next));
    const on = prop?.layer ?? (mark && (mark.layer ?? "pieces"));
    if (on !== next) grab("");
    if (next === "map" || next === "over") select("");
  }
  function click({
    cell,
    exact,
    near,
  }: NonNullable<ReturnType<typeof cellAt>>) {
    if (!board || glance || mode === "Sposta" || mode === "Nebbia") return;
    if (mode === "Misura") return measure(lengthen(points, cell));
    if (mode === "Area") {
      if (shape === "Emanazione") {
        const origin = pieceAt(cell);
        if (origin) setAreaSource(makeSource(origin));
        return;
      }
      const p = { x: exact.x / board.step, y: exact.y / board.step };
      if (directed && points.length === 1) {
        const next = areaPoint(p, true);
        if (next.x !== start.x || next.y !== start.y) measure([start, next]);
      } else measure([placement(p)]);
      return;
    }
    if (mode === "Indica")
      return void call(
        "board_ping",
        { cx: cell.x, cy: cell.y },
        { quiet: true },
      );
    if (carried.length) return void drop(near);
    const hit = pieceAt(cell);
    const thing = striking ? undefined : thingAt(exact);
    if (thing) return seize(thing.id);
    const line = drawnAt(exact);
    if (!among) return line ? seize(line.id) : grab("");
    if (striking) return hit && hit.id !== selected ? lash(hit.id) : undefined;
    if (hit) {
      select(hit.id);
    } else if (line && !(canMove && pos)) seize(line.id);
    else if (prop || mark) grab("");
    else if (canMove && pos) void go(towards(board, pos, near, wide));
    else if (token && !pos && dm)
      void settle([token.id], seat(board, near, wide));
  }
  /** Under the pointer. A piece being pulled may still be over its own cells. */
  const below = hover ? pieceAt(hover) : undefined;
  const door = (index: number) =>
    void call("board_action", {
      expected: board?.version,
      action: "door",
      door: index,
    });
  const still = busy || !!fight?.paused;
  function take(next: Mode) {
    wall(false);
    tool(next);
    if (next !== "Sposta") look(false);
    charge(undefined);
    setAreaSource(undefined);
    disregardCover(false);
    include(false);
    followOrigin(true);
    setOffset(50);
    setFace("side");
    setFaceDepth(50);
    setBase("bottom");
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
    burst: (blast, targets, tally) => {
      if (blast.shape) lay(blast, tally);
      else void launch(blast, targets, tally);
    },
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
    if (glance && scroll.current?.contains(target ?? null)) return;
    const spot = cellAt({ clientX: x, clientY: y });
    const thing = scroll.current?.contains(target ?? null)
      ? thingAt(spot?.exact)
      : undefined;
    if (thing) {
      seize(thing.id);
      return open({ x, y, prop: thing.id });
    }
    const line =
      scroll.current?.contains(target ?? null) &&
      !target?.closest("[data-door]") &&
      !(among && pieceAt(spot?.cell))
        ? drawnAt(spot?.exact)
        : undefined;
    // Elsewhere on a drawing the square keeps its own menu.
    if (line && line.id === held) return open({ x, y, mark: line.id });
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
      near: spot?.near,
      spot:
        spot && board
          ? areaPoint(
              { x: spot.exact.x / board.step, y: spot.exact.y / board.step },
              !grid,
            )
          : undefined,
      door: near ? Number(near) : undefined,
    });
  }
  /** The attack is known, its place on the map is not yet. */
  function lay(blast: Blast, tally?: Tally) {
    take("Area");
    charge({ blast, tally, source: attacker?.id });
    form(blast.shape ?? "Sfera");
    extend(blast.length ?? 4);
    widen(blast.width ?? 1);
    raiseArea(blast.height ?? 4);
    if (blast.shape === "Emanazione" && attacker?.position)
      setAreaSource(makeSource(attacker));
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
      (t) => targets.includes(t.id) && (!t.party || t.companion),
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
    else if (points.length || areaSource) {
      measure([]);
      setAreaSource(undefined);
    } else return false;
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
  /** The middle of the part of the map on screen, in squares. */
  function inView(): Cell {
    const area = scroll.current?.getBoundingClientRect();
    const map = scroll.current?.querySelector("svg")?.getBoundingClientRect();
    if (!area || !map || !board) return { x: 1, y: 1 };
    const k = board.width / map.width / board.step;
    const mid = (a: number, b: number, c: number, d: number) =>
      (Math.max(a, c) + Math.min(b, d)) / 2;
    return {
      x: (mid(area.left, area.right, map.left, map.right) - map.left) * k,
      y: (mid(area.top, area.bottom, map.top, map.bottom) - map.top) * k,
    };
  }
  const adding = (kind: "text" | "image", at: Cell, close: () => void) => (
    <PropForm
      table={table}
      kind={kind}
      layer={layer}
      at={at}
      done={(id, on) => {
        close();
        if (!id || !on) return;
        take("Seleziona");
        seize(id);
        setLayer(on);
        veil((now) => now.filter((one) => one !== on));
      }}
    />
  );
  /** The lists that open from the top of the table. */
  function listed(what: NonNullable<Popup["list"]>) {
    if (what === "waiting") {
      const away = board?.tokens.filter((t) => !t.position) ?? [];
      const group = away.filter((t) => t.party);
      return {
        title: "Da collocare",
        items: lines(
          group.length > 1 && {
            label: "Tutto il gruppo",
            icon: "group",
            hint: String(group.length),
            disabled: busy,
            run: () => place(group.map((t) => t.id)),
          },
          ...waiting(away, (piece) => {
            place([piece.id]);
            select(piece.id);
          }),
        ),
      };
    }
    if (what === "scenes")
      return {
        title: "Mappe",
        items: [
          ...scenes.map((one, i): Item => ({
            // Two maps may bear the same name.
            label:
              one.title +
              (scenes.findIndex((s) => s.title === one.title) < i
                ? " · " + (i + 1)
                : ""),
            icon: "scene",
            checked: one.live,
            hint: !one.edited
              ? "da preparare"
              : one.placed
                ? String(one.placed)
                : undefined,
            run: () =>
              !one.edited
                ? prepareHere(one)
                : void (
                    one.live
                      ? Promise.resolve(undefined)
                      : openMap(db, cid, one)
                  ).then((problem) => {
                    if (problem) warn(problem);
                    changed();
                  }),
          })),
          {
            label: "Tutte le mappe",
            icon: "manage",
            apart: true,
            run: () => show("Mappe"),
          } satisfies Item,
        ],
      };
    if (what === "group") {
      const items = groupItems(many);
      const only = items.find((item) => item.icon === popup?.only);
      const menu = brief(items);
      return {
        title: only?.label ?? chosen.length + " pedine",
        ...(only
          ? { panel: only.panel, items: only.items }
          : { items: grouped ? menu : [] }),
      };
    }
    if (what === "layers")
      return {
        title: "Layer",
        panel: (close: () => void) =>
          board && (
            <LayerPanel
              board={board}
              layer={layer}
              choose={work}
              veiled={veiled}
              veil={veil}
              pick={(id) => {
                take("Seleziona");
                seize(id);
                close();
              }}
              walls={() => {
                take("Seleziona");
                select("");
                work("pieces");
                close();
                // On a phone the panel covers the map.
                if (mobile) show("");
                wall(true);
              }}
              glance={() => {
                take("Seleziona");
                select("");
                look(true);
                close();
              }}
            />
          ),
      };
    if (what === "text" || what === "image")
      return {
        title: what === "text" ? "Aggiungi testo" : "Aggiungi immagine",
        panel: (close: () => void) => adding(what, inView(), close),
      };
    if (what === "area-settings")
      return {
        title: "Dimensioni e regole dell’area",
        panel: () => (
          <AreaSettings
            {...{
              shape,
              length,
              extend,
              areaWidth,
              widen,
              areaHeight,
              raiseArea,
              base,
              setBase,
              offset,
              setOffset,
              face,
              setFace,
              faceDepth,
              setFaceDepth,
              includeOrigin,
              include,
              follows,
              follow: followOrigin,
              ignoreCover,
              disregardCover,
            }}
          />
        ),
      };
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
    const { cell, spot, near } = at;
    // Beside the map there are only the things that regard all of it.
    if (!cell)
      return [
        {
          label: "Griglia",
          icon: "grid",
          checked: grid,
          run: toggleGrid,
        },
        {
          label: "Mappa intera",
          icon: "fit",
          disabled: zoom === 1,
          run: () => scale(1),
        },
      ];
    const fog = dm ? board.fog : undefined;
    /** Where a piece of this size stands, its middle on the point pressed. */
    const under = (size?: number) =>
      seat(board, near ?? { x: cell.x + 0.5, y: cell.y + 0.5 }, size);
    const there =
      pos && towards(board, pos, near ?? { x: cell.x, y: cell.y }, wide);
    const steps =
      there && canMove && !loose ? (way?.(there)?.length ?? 0) : undefined;
    const uncover = (shown: boolean) =>
      void call("reveal", {
        scene: board.generation,
        who: brush.who || null,
        spots: within(fog!, cell, cell),
        shown,
      });
    const away = board.tokens.filter((t) => !t.position && dm);
    const group = away.filter((t) => t.party);
    const drawnHere = own.filter((mark) => {
      if (!drawnOn(mark.layer)) return false;
      const view = sketchOnMap(mark);
      if (!view) return false;
      const { shape, ...rest } = view;
      return shape === "Misura"
        ? onOutline(view, centre(cell), 0.5)
        : covers({ ...rest, shape }, { position: cell });
    });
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
        !!there &&
        canMove && {
          label: "Sposta qui " + (grouped ? "il gruppo" : token.label),
          icon: "walk",
          hint:
            loose || grouped ? undefined : steps ? steps * 5 + " ft" : "chiuso",
          disabled: !loose && !grouped && !steps,
          run: () => void go(there),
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
                under(group[0].size),
              ),
          },
          ...waiting(away, (t) => void settle([t.id], under(t.size))),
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
        items: (Object.keys(shapes) as AreaShape[]).map((name) => ({
          label: name,
          icon: shapes[name],
          run: () => {
            take("Area");
            form(name);
            if (name === "Emanazione") {
              const origin = pieceAt(cell);
              if (origin) setAreaSource(makeSource(origin));
            } else if (spot) measure([spot]);
          },
        })),
      },
      dm &&
        !!board.props && {
          label: "Aggiungi qui",
          icon: "layers",
          items: (["text", "image"] as const).map((kind) => ({
            label: kind === "text" ? "Testo" : "Immagine",
            icon: kind,
            panel: (close) => adding(kind, centre(cell), close),
          })),
        },
      dm &&
        !!board.props &&
        drawnHere.length > 0 && {
          label: "Scegli un disegno",
          icon: "select",
          // Two of the same size keep different names.
          items: drawnHere.map((one, i): Item => ({
            label:
              markName(one) + (drawnHere.length > 1 ? " · " + (i + 1) : ""),
            icon:
              one.shape === "Misura"
                ? "measure"
                : one.shape === "Raggio"
                  ? "circle"
                  : shapes[one.shape],
            hint: layers[one.layer ?? "pieces"][0],
            run: () => {
              take("Seleziona");
              seize(one.id);
              setLayer(one.layer ?? "pieces");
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
        label: "Scopri qui",
        icon: "eye",
        apart: true,
        disabled: busy,
        run: () => uncover(true),
      },
      !!fog && {
        label: "Copri qui",
        icon: "unseen",
        disabled: busy,
        run: () => uncover(false),
      },
    );
  }
  // The keys of the table, silent while someone writes or a window is open.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    // The editor has its own keys.
    if (editing) return;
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
      const chosen = prop
        ? `[data-prop="${CSS.escape(prop.id)}"]`
        : mark
          ? `[data-mark="${CSS.escape(mark.id)}"]`
          : token?.position && `[data-pawn="${CSS.escape(token.id)}"]`;
      const spot =
        named ??
        (onMap && chosen ? scroll.current?.querySelector(chosen) : null);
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
      else if (glance) look(false);
      else if (selected || held) select("");
      return;
    }
    if (event.key === "Backspace" && stops.length && mode === "Misura") {
      event.preventDefault();
      return measure(stops.slice(0, -1));
    }
    const turn = {
      ArrowUp: [0, -1],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowRight: [1, 0],
    }[event.key];
    if (turn && prop && onMap) {
      event.preventDefault();
      return void shift(prop, prop.x + turn[0] / 2, prop.y + turn[1] / 2);
    }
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
    else if (key === "L" && dm && board.props) {
      const box = root.current
        ?.querySelector("[data-layers]")
        ?.getBoundingClientRect();
      if (box) open({ x: box.right, y: box.top, list: "layers" });
    } else if (key === "G") toggleGrid();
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
  const over = (event: { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top, above: true };
  };
  /** Moves a text or a picture, to the nearest half of a square. */
  function shift({ id, w, h }: Prop, x: number, y: number) {
    if (!board || busy) return;
    const near = (n: number, size: number, most: number) =>
      Math.min(
        Math.floor(most / board.step) - 0.5,
        Math.max(0.5 - Math.floor(size), Math.round(n * 2) / 2),
      );
    return call("edit_prop", {
      prop: id,
      x: near(x, w, board.width),
      y: near(y, h, board.height),
    });
  }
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
        icon={shared && !secret ? "eye" : "unseen"}
        label="Visibile a tutti"
        tip={
          secret
            ? "Lo vedi solo tu: sei sul layer Master"
            : shared
              ? "Tutti vedono ciò che disegni"
              : "Lo vedi solo tu"
        }
        disabled={secret}
        aria-pressed={shared && !secret}
        onClick={() => share(!shared)}
      />
      <IconButton
        icon="pin"
        label="Fissa sulla mappa"
        tip={
          secret
            ? "Fissa sul layer Master, solo per te"
            : layer === "pieces"
              ? "Fissa sulla mappa, per tutti"
              : `Fissa sul layer ${layers[layer][0]}, per tutti`
        }
        disabled={!finished || busy}
        onClick={() =>
          void (
            dm && board?.props && (layer !== "pieces" || secretSource)
              ? call("pin_on_layer", {
                  sketch,
                  layer: secretSource ? "master" : layer,
                })
              : call("pin_sketch", { sketch: path ?? sketch })
          ).then(({ ok }) => {
            if (ok) {
              measure([]);
              setAreaSource(undefined);
            }
          })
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
  const follow = (next?: Layer) => (next ? setLayer(next) : grab(""));
  function propPopup(prop: Prop, { only }: Popup) {
    const items = propItems(table, prop, follow);
    if (only) return opened(items, only);
    return { items };
  }
  /** Players, and who looks like them, see only what is discovered. */
  const cut = !!board?.fog && (!dm || glance);
  const laid = (one: Layer) =>
    board && (
      <Props
        table={table}
        board={board}
        layer={one}
        selected={held}
        moved={slide}
        clip={cut}
        opacity={({ x, y, w, h }) => {
          if (one === "map" || glance) return 1;
          if (dm) return one === layer ? 1 : one === "over" ? 0.45 : 0.6;
          // Who is under a roof still sees its own piece.
          return board.tokens.some((t) => {
            const at = t.control && t.position && middle(t);
            return at && at.x >= x && at.y >= y && at.x < x + w && at.y < y + h;
          })
            ? 0.35
            : 1;
        }}
      />
    );
  const pinned = (one: Layer) =>
    board?.marks
      ?.filter((mark) => (mark.layer ?? "pieces") === one)
      .map(sketchOnMap)
      .map(
        (mark) =>
          mark && (
            <g
              key={mark.id}
              data-mark={mark.id}
              className={
                [one === "master" && "private", mark.id === held && "chosen"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            >
              <Drawn sketch={mark} step={board.step} fixed />
            </g>
          ),
      );
  /** A closed secret door is a wall for the group. */
  const disguised = board && {
    ...board,
    edges: board.edges.map((edge, i) =>
      edge.kind === "secret" && !board.opened.includes(i)
        ? { ...edge, kind: "wall" as const }
        : edge,
    ),
  };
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
  }, [present, editing]);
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
      {haul.load && <Ghost load={haul.load} follow={haul.follow} />}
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
                  aria-label={"Mappa al tavolo: " + (scene?.title ?? "mappa")}
                  data-tip="Cambia mappa"
                  onClick={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    void survey();
                    open({ x: box.left, y: box.bottom, list: "scenes" });
                  }}
                >
                  <span>{scene?.title ?? "Mappe"}</span>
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
            pick={choose}
            open={open}
            faces={faces}
          />
        )}
        <UserMenu db={db} user={user} />
      </header>
      <main>
        {bare && dm && board !== undefined ? (
          <PrepareHere
            key={bare.id ?? bare.manual?.dm}
            {...{ db, bare }}
            bring={(id) => openMap(db, cid, { id, scene: null })}
            onClose={() => {
              strip(undefined);
              changed();
            }}
          />
        ) : !board ? (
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
                  ? "Porta al tavolo una mappa. Se non ha ancora muri e luci si apre l’Editor. Chat, schede e sessione funzionano già qui accanto."
                  : "Il master non ha ancora mostrato una mappa. Chat, scheda e diario funzionano già qui accanto."}
            </p>
            <IconButton
              icon="refresh"
              label="Aggiorna"
              onClick={live.refresh}
            />
            {dm && board === null && !failed && tab !== "Mappe" && (
              <CampaignMaps
                icons
                db={db}
                cid={cid}
                onChange={changed}
                onBare={prepareHere}
              />
            )}
          </div>
        ) : walling && dm ? (
          <Suspense
            fallback={
              <p className="board-empty" role="status">
                Apro l’editor…
              </p>
            }
          >
            <Editor
              key={board.image}
              {...{ db, cid }}
              mid={board.image}
              title={scene?.title ?? "questa mappa"}
              src={board.png}
              live={{
                pieces: board.tokens.flatMap((t) =>
                  t.position
                    ? [
                        {
                          ...t.position,
                          size: t.size ?? 1,
                          label: t.label,
                          party: !!t.party,
                        },
                      ]
                    : [],
                ),
              }}
              onClose={() => {
                wall(false);
                live.refresh();
              }}
            />
          </Suspense>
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
                {dm && board.props && (
                  <IconButton
                    icon="layers"
                    label={"Layer: " + layers[layer][0]}
                    shortcut="L"
                    data-layers={layer}
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      const box = e.currentTarget.getBoundingClientRect();
                      open({
                        x: mobile ? box.left : box.right,
                        y: box.top,
                        above: mobile,
                        list: "layers",
                      });
                    }}
                  />
                )}
                <IconButton
                  icon="grid"
                  label="Griglia"
                  shortcut="G"
                  aria-pressed={grid}
                  onClick={toggleGrid}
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
                    setSlide(undefined);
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
                  aim(spot.near);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                if (
                  dm &&
                  !glance &&
                  among &&
                  e.shiftKey &&
                  !e.button &&
                  mode === "Seleziona" &&
                  !carried.length &&
                  !striking &&
                  spot
                ) {
                  cast(spot.cell);
                  aim(spot.near);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                const idle =
                  mode === "Seleziona" &&
                  !e.button &&
                  !carried.length &&
                  !glance;
                const thing =
                  idle && !striking ? thingAt(spot?.exact) : undefined;
                const hit =
                  idle && !thing && among ? pieceAt(spot?.cell) : undefined;
                if (
                  mode !== "Sposta" &&
                  e.pointerType === "touch" &&
                  !hit &&
                  !thing
                )
                  return;
                const heart = hit && middle(hit);
                drag.current = {
                  x: e.clientX,
                  y: e.clientY,
                  left: e.currentTarget.scrollLeft,
                  top: e.currentTarget.scrollTop,
                  piece: movable(hit?.id) ? hit?.id : undefined,
                  // A small one jumps under the pointer, a large one would be
                  // carried away from its place by the jump.
                  grip:
                    heart && spot && (hit.size ?? 1) > 1
                      ? {
                          x: heart.x - spot.exact.x / board.step,
                          y: heart.y - spot.exact.y / board.step,
                        }
                      : undefined,
                  prop:
                    thing && spot && !busy
                      ? {
                          id: thing.id,
                          dx: thing.x - spot.exact.x / board.step,
                          dy: thing.y - spot.exact.y / board.step,
                        }
                      : undefined,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                const spot = cellAt(e);
                const next = spot?.near ?? null;
                if (next?.x !== near?.x || next?.y !== near?.y) aim(next);
                if (mode === "Area")
                  pointArea(
                    spot &&
                      areaPoint(
                        {
                          x: spot.exact.x / board.step,
                          y: spot.exact.y / board.step,
                        },
                        true,
                      ),
                  );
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
                if (pull.prop) {
                  if (held !== pull.prop.id) seize(pull.prop.id);
                  if (spot)
                    setSlide({
                      id: pull.prop.id,
                      x: spot.exact.x / board.step + pull.prop.dx,
                      y: spot.exact.y / board.step + pull.prop.dy,
                    });
                } else if (pull.piece)
                  hold(
                    spot && {
                      x: spot.exact.x + (pull.grip?.x ?? 0) * board.step,
                      y: spot.exact.y + (pull.grip?.y ?? 0) * board.step,
                    },
                  );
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
                          !veiled.includes(at.shared ? "pieces" : "master") &&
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
                else if (pull.prop) {
                  const thing = board.props?.find(
                    (one) => one.id === pull.prop!.id,
                  );
                  // Where it is released: the last move may not be drawn yet.
                  const end = cellAt(e)?.exact;
                  const goal = end
                    ? {
                        x: end.x / board.step + pull.prop.dx,
                        y: end.y / board.step + pull.prop.dy,
                      }
                    : slide;
                  if (thing && goal) void shift(thing, goal.x, goal.y);
                  setSlide(undefined);
                } else if (pull.piece) {
                  const spot = cellAt(e);
                  const goal =
                    spot &&
                    seat(
                      board,
                      {
                        x: spot.exact.x / board.step + (pull.grip?.x ?? 0),
                        y: spot.exact.y / board.step + (pull.grip?.y ?? 0),
                      },
                      sizeOf(pull.piece),
                    );
                  if (goal && (goal.x !== pos?.x || goal.y !== pos?.y))
                    void go(goal);
                }
                hold(null);
              }}
              onPointerCancel={() => {
                clearTimeout(press.current.timer);
                setCorner(null);
                cast(null);
                setSlide(undefined);
                drag.current = null;
                hold(null);
              }}
              onPointerLeave={() => {
                aim(null);
                pointArea(null);
              }}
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
                  if (spot) click(spot);
                }}
              >
                <image
                  width={board.width}
                  height={board.height}
                  href={
                    (board.fog && !dm ? discovered : board.png) || undefined
                  }
                />
                {drawnOn("map") && laid("map")}
                {dm && board.fog && (
                  <Shroud
                    board={board}
                    who={mode === "Nebbia" ? brush.who : ""}
                    solid={glance}
                  />
                )}
                <Memory
                  board={board}
                  who={dm && mode === "Nebbia" ? brush.who : ""}
                />
                {!(dm && mode === "Nebbia" && brush.who) && (
                  <Dusk board={board} />
                )}
                <defs>
                  {board.fog && <Lit board={board} />}
                  <radialGradient id="lantern">
                    <stop offset=".3" stopColor="#efb850" stopOpacity=".26" />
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
                    <circle r=".39" />
                  </clipPath>
                </defs>
                {drawnOn("map") && pinned("map")}
                {grid && (
                  <rect
                    width="100%"
                    height="100%"
                    fill="url(#cells)"
                    // In the dark not even the squares are seen.
                    clipPath={cut && board.fog?.dark ? "url(#lit)" : undefined}
                  />
                )}
                {running && (
                  <Darkness
                    width={board.width}
                    height={board.height}
                    step={board.step}
                    pieces={
                      glance ? board.tokens.filter(onScreen) : board.tokens
                    }
                    current={fight?.current}
                  />
                )}
                <g clipPath={cut ? "url(#lit)" : undefined}>
                  <Walls
                    plan={glance ? disguised! : board}
                    quiet={!dm || glance}
                    opened={board.opened}
                    onDoor={dm && !glance ? door : undefined}
                    locked={
                      mode !== "Seleziona" ||
                      carried.length > 0 ||
                      still ||
                      !!prop ||
                      !among
                    }
                  />
                </g>
                {active?.position && onScreen(active) && (
                  <circle
                    className="turn-light"
                    r="1"
                    fill="url(#lantern)"
                    pointerEvents="none"
                    style={{
                      transform: `translate(${middle(active).x * board.step}px, ${middle(active).y * board.step}px) scale(${board.step * ((active.size ?? 1) / 2 + 1.1)})`,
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
                {drawnOn("pieces") && pinned("pieces")}
                {live.sketches
                  .filter((one) => one.by !== uid)
                  .map((one) => {
                    const view = sketchOnMap(one);
                    return (
                      view && (
                        <Drawn
                          key={one.by}
                          sketch={view}
                          step={board.step}
                          who={nameOf(people.find((p) => p.id === one.by))}
                        />
                      )
                    );
                  })}
                {placed && (
                  <Template area={placed} step={board.step} cells={affected} />
                )}
                {guided &&
                  pos &&
                  !(guided.goal.x === pos.x && guided.goal.y === pos.y) &&
                  (!below || (hand && below.id === selected)) && (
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
                    t.position &&
                    onScreen(t) && (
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
                        faded={
                          dm &&
                          t.id !== selected &&
                          !group.includes(t.id) &&
                          layerOf(t) === "master" &&
                          layer !== "master"
                        }
                      />
                    ),
                )}
                {haul.load && haul.cell && (
                  <rect
                    className="landing"
                    x={haul.cell.x * board.step}
                    y={haul.cell.y * board.step}
                    width={haul.size * board.step}
                    height={haul.size * board.step}
                    strokeWidth={board.step * 0.06}
                  />
                )}
                {drawnOn("over") && laid("over")}
                {drawnOn("over") && pinned("over")}
                {drawnOn("master") && laid("master")}
                {drawnOn("master") && pinned("master")}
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
              onWheel={(event) => {
                // Where the bar is longer than the map, the wheel runs along it.
                event.currentTarget.scrollLeft += event.deltaY;
              }}
              data-idle={
                (!token &&
                  !carried.length &&
                  !prop &&
                  !mark &&
                  !glance &&
                  layer === "pieces" &&
                  ["Seleziona", "Sposta"].includes(mode)) ||
                undefined
              }
            >
              {glance ? (
                <>
                  <Icon name="group" />
                  <p role="status">
                    Vedi ciò che vede il gruppo. Solo la nebbia di un singolo
                    giocatore può essere diversa.
                  </p>
                  <IconButton
                    icon="close"
                    label="Torna alla vista del master"
                    shortcut="Esc"
                    onClick={() => take("Seleziona")}
                  />
                </>
              ) : carried.length > 0 ? (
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
                    {path && end
                      ? "Distanza · " + feet(extent(path))
                      : start
                        ? "Indica la seconda casella"
                        : "Indica la prima casella"}
                  </p>
                  {end && (
                    <div className="choices" role="group" aria-label="Linea">
                      <IconButton
                        icon="undo"
                        label="Togli l’ultimo punto"
                        shortcut="Backspace"
                        onClick={() => measure(stops.slice(0, -1))}
                      />
                      <IconButton
                        icon="check"
                        label="Termina la linea"
                        tip={
                          ended
                            ? "Linea terminata: il prossimo clic ne inizia un’altra"
                            : "Termina la linea, o clicca di nuovo l’ultimo punto"
                        }
                        disabled={ended}
                        onClick={() => measure(lengthen(points, tip!))}
                      />
                    </div>
                  )}
                  {drawing}
                </>
              ) : mode === "Area" ? (
                <>
                  <div className="choices" role="group" aria-label="Forma">
                    {(Object.keys(shapes) as AreaShape[]).map((name) => (
                      <IconButton
                        key={name}
                        icon={shapes[name]}
                        label={name}
                        aria-pressed={shape === name}
                        onClick={() => {
                          form(name);
                          measure([]);
                          setAreaSource(undefined);
                          if (name === "Emanazione" && caster)
                            setAreaSource(makeSource(caster));
                        }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(event) =>
                      open({ ...over(event), list: "area-settings" })
                    }
                  >
                    Dimensioni e regole
                  </button>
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
              ) : prop ? (
                <ThingBar
                  key={prop.id}
                  kind={prop.image ? "Immagine" : "Testo"}
                  name={propName(prop)}
                  layer={prop.layer}
                  about={{ prop: prop.id }}
                  items={propItems(table, prop, follow)}
                  open={open}
                  forget={() => grab("")}
                />
              ) : mark ? (
                <ThingBar
                  key={mark.id}
                  kind="Disegno"
                  name={markName(mark)}
                  layer={mark.layer ?? "pieces"}
                  about={{ mark: mark.id }}
                  items={markItems(table, mark, follow)}
                  open={open}
                  forget={() => grab("")}
                />
              ) : grouped ? (
                <GroupBar group={many} open={open} />
              ) : token ? (
                <PieceBar
                  key={token.id}
                  token={token}
                  hold={grip}
                  open={open}
                />
              ) : dm && layer !== "pieces" ? (
                <>
                  <Icon name={layers[layer][1]} />
                  <p>
                    Layer {layers[layer][0]} · {layers[layer][2].toLowerCase()}
                  </p>
                  {(["text", "image"] as const).map((kind) => (
                    <IconButton
                      key={kind}
                      icon={kind}
                      label={
                        kind === "text" ? "Aggiungi testo" : "Aggiungi immagine"
                      }
                      aria-haspopup="dialog"
                      disabled={busy}
                      onClick={(e) => open({ ...over(e), list: kind })}
                    />
                  ))}
                  <IconButton
                    icon="close"
                    label="Torna alle pedine"
                    onClick={() => work("pieces")}
                  />
                </>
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
            <div className="panel-title">
              {tab === "Scheda" && beast && token?.monster && (
                <IconButton
                  icon="back"
                  label="Tutti i personaggi"
                  onClick={() => showBeast(false)}
                />
              )}
              <h2>{tab}</h2>
            </div>
            {message && !board && <p role="alert">{message}</p>}
            {/* The sheet of a character has its own, in its window. */}
            <div
              hidden={
                tab !== "Chat" && !(tab === "Scheda" && beast && token?.monster)
              }
            >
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
                more={
                  <FreeRoll
                    dice={dice}
                    piece={
                      token?.control && token.position ? token.id : undefined
                    }
                  />
                }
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
                  <CreatureSheet
                    key={token.id}
                    table={table}
                    dice={dice}
                    token={token}
                    place={place}
                  />
                ) : (
                  <Roster
                    table={table}
                    sheets={sheets}
                    failed={unread}
                    open={unfold}
                  />
                )}
              </>
            )}
            {tab === "Pedine" && (
              <Muster
                table={table}
                sheets={sheets ?? []}
                faces={faces}
                place={place}
                lift={(event, load) => {
                  // An old pull on the map must not wake up under this one.
                  drag.current = null;
                  haul.lift(event, load);
                }}
              />
            )}
            {tab === "Mappe" && (
              <CampaignMaps
                icons
                db={db}
                cid={cid}
                onChange={changed}
                onBare={prepareHere}
              />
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
          {...(popup.prop
            ? {
                title: prop ? propName(prop) : "Contenuto",
                ...(prop && propPopup(prop, popup)),
              }
            : popup.mark
              ? {
                  title: mark ? markName(mark) : "Disegno",
                  ...(mark &&
                    (popup.only
                      ? opened(markItems(table, mark, follow), popup.only)
                      : { items: markItems(table, mark, follow) })),
                }
              : popup.piece
                ? {
                    title:
                      popped && popup.only && popup.only !== "swords"
                        ? titled(
                            pieceItems(popped, grip),
                            popup.only,
                            popped.label,
                          )
                        : (popup.only ? "Attacco contro " : "") +
                          (popped?.label ?? "Pedina"),
                    ...(popped &&
                      (popup.only
                        ? opened(pieceItems(popped, grip), popup.only)
                        : {
                            items: brief(pieceItems(popped, grip)),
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
