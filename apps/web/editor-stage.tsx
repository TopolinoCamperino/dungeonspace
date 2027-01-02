import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent,
  type Ref,
  type RefObject,
} from "react";
import {
  box,
  corner,
  cut,
  distance,
  doorAt,
  doorBetween,
  dressed,
  hang,
  isDoor,
  isLight,
  lamp,
  meet,
  middle,
  near,
  nearest,
  pull,
  round,
  rub,
  same,
  settled,
  shift,
  simpler,
  strikes,
  strokes,
  tenth,
  unit,
  walk,
  weld,
  type Draft,
  type Edge,
  type Line,
  type Look,
  type Mark,
  type Point,
} from "../../packages/domain/plan-edit";
import {
  reach,
  room,
  snap,
  tidy,
  type Held,
  type Hold,
  type Ink,
} from "../../packages/domain/plan-magnet";
import {
  gapsOf,
  paint,
  type Offered,
  type Pawn,
  type Shown,
  type Trial,
  type View,
} from "./editor-paint";

export type Tool =
  | "select"
  | "pen"
  | "free"
  | "trace"
  | "room"
  | "door"
  | "light"
  | "erase"
  | "mark"
  | "note"
  | "wand";
export type Options = {
  look: Look;
  shape: "square" | "round";
  door: "door" | "double" | "secret" | "window";
  light: number;
  rubber: number;
  precision: number;
  mark: "pen" | "arrow" | "area";
  ink: number;
  all: boolean;
  /** What a press means while the walls are searched. */
  wand?: "zone" | "color";
};
export type Magnets = Record<"ink" | "walls" | "grid", boolean>;
export type Chosen = { edges: number[]; mark?: number };
export type StageApi = {
  zoom: (by: number) => void;
  fit: () => void;
  look: (at: Point) => void;
  focus: () => void;
};

type Props = {
  api: Ref<StageApi>;
  label: string;
  picture: HTMLImageElement;
  size: Point;
  ink?: Ink;
  draft: Draft;
  /** False when the draft cannot take it. */
  change: (next: Partial<Draft>) => boolean;
  tool: Tool;
  options: Options;
  magnets: Magnets;
  shown: Shown;
  grid: boolean;
  chosen: Chosen;
  choose: (next: Chosen) => void;
  pen?: Point[];
  draw: (points?: Point[]) => void;
  offer?: Offered[];
  toggle: (index: number) => void;
  trial?: Trial;
  /** At the table, to see where everybody is. */
  pieces?: Pawn[];
  play: (next: Trial) => void;
  /** Filled here: one step of that piece from the keyboard. */
  nudge: RefObject<((d: Point) => void) | undefined>;
  clicks?: Point[];
  press: (at: Point) => void;
  zone: (area: Line) => void;
  /** A line drawn by hand, before it was made neat. */
  handed: (raw: Point[]) => void;
  menu: (index: number, at: Point, x: number, y: number) => void;
  chain: (index: number) => void;
  say: (message: string) => void;
};

type Drag =
  | { t: "pan"; x: number; y: number; moved: number; at: Point; right: boolean }
  | { t: "node"; from: Point; base: Edge[]; moved: boolean; bend: boolean }
  | { t: "walls" | "mark"; from: Point; moved: boolean }
  | { t: "box" | "zone" | "door" | "room"; a: Point; b: Point }
  | { t: "pen"; from: Point }
  | { t: "rub" | "pawn" };

const least = 0.04,
  largest = 6;

/** The map under the hands: it feels where the pen is and draws everything. */
export function Stage(props: Props) {
  const { draft, tool, options, trial, offer, pen, ink, size, say } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const view = useRef<View>({ x: 0, y: 0, z: 0.5 });
  const drag = useRef<Drag>(undefined),
    stroke = useRef<Point[]>(undefined),
    live = useRef<Draft>(undefined),
    mouse = useRef<Point>(undefined),
    held = useRef<Held>(undefined),
    keys = useRef({ alt: false, shift: false, space: false }),
    fingers = useRef(new Map<number, Point>()),
    pinch = useRef<Point & { d: number }>(undefined),
    touch = useRef(false),
    waiting = useRef(0);
  const [tag, show] = useState<{ why: string; x: number; y: number }>();
  const [note, write] = useState<Point>();
  const written = useRef(false);

  const px = () => 1 / view.current.z;
  const hold = (edges = latest.current.draft.edges): Hold => {
    const { ink, magnets, size } = latest.current;
    return {
      edges,
      ink: magnets.ink ? ink : undefined,
      walls: magnets.walls,
      grid: magnets.grid,
      px: px(),
      free: keys.current.alt,
      square: keys.current.shift,
      size,
    };
  };
  const doorLook = (): Look =>
    options.door === "double" ? "door" : options.door;
  const opening = (a: Point, b?: Point) =>
    (b && doorBetween(draft.edges, { a, b }, 24 * px())) ||
    doorAt(draft.edges, a, {
      squares: options.door === "double" ? 2 : 1,
      reach: 24 * px(),
      free: keys.current.alt,
    });
  const roomLine = (line: Line) =>
    options.shape === "round" ? round(line) : box(line);

  function ghosts(): Edge[] | undefined {
    const at = held.current ?? mouse.current,
      now = drag.current;
    if (now?.t === "room") return strokes(roomLine(now), options.look);
    if (!at) return;
    if (tool === "door") {
      const spot =
        now?.t === "door"
          ? opening(now.a, now.b)
          : now
            ? undefined
            : opening(at);
      return spot && [dressed(spot, doorLook())];
    }
    const last = pen?.at(-1);
    if (!last) return;
    if (tool === "trace")
      return strokes(ink?.follow(last, at) ?? [last, at], options.look);
    const line = !keys.current.alt && props.magnets.ink && ink?.lock(last, at);
    return strokes(line ? [line.a, line.b] : [last, at], options.look);
  }
  const frame = useRef(() => {});
  frame.current = () => {
    if (!canvas.current) return;
    const now = drag.current;
    const at = mouse.current;
    const still = !live.current;
    const area = now?.t === "box" || now?.t === "zone" ? now : undefined;
    paint(canvas.current, {
      view: view.current,
      picture: props.picture,
      size,
      draft: live.current ?? draft,
      shown: { ...props.shown, grid: props.grid },
      chosen: props.chosen.edges,
      sign: props.chosen.mark,
      corners: ["select", "pen", "trace"].includes(tool),
      gaps: still ? gapsOf(draft.edges) : [],
      offer,
      ghost: trial || offer ? undefined : ghosts(),
      stroke: tool === "free" ? stroke.current : undefined,
      mark:
        tool === "mark" && stroke.current
          ? {
              t: options.mark,
              pts: stroke.current,
              c: options.ink,
              all: options.all,
            }
          : undefined,
      frame: area,
      rubber:
        tool === "erase" && at && !trial
          ? { ...at, r: options.rubber }
          : undefined,
      held: held.current?.why ? held.current : undefined,
      clicks: props.clicks,
      pieces: props.pieces,
      trial,
    });
  };
  const redraw = () => {
    if (waiting.current) return;
    waiting.current = requestAnimationFrame(() => {
      waiting.current = 0;
      frame.current();
    });
  };
  useEffect(redraw);
  useEffect(() => () => cancelAnimationFrame(waiting.current), []);
  // Nothing half done survives a change of tool.
  useEffect(() => {
    drag.current = stroke.current = live.current = held.current = undefined;
    show(undefined);
    write(undefined);
  }, [tool, !!trial, !!offer]);

  function zoom(by: number, cx?: number, cy?: number) {
    const { clientWidth, clientHeight } = canvas.current!;
    cx ??= clientWidth / 2;
    cy ??= clientHeight / 2;
    const now = view.current;
    const z = Math.max(least, Math.min(largest, now.z * by)),
      k = z / now.z;
    view.current = { z, x: cx - (cx - now.x) * k, y: cy - (cy - now.y) * k };
    redraw();
  }
  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas.current!;
    const z = Math.min(w / size.x, h / size.y) * 0.97;
    view.current = { z, x: (w - size.x * z) / 2, y: (h - size.y * z) / 2 };
    redraw();
  }
  useImperativeHandle(props.api, () => ({
    zoom: (by) => zoom(by),
    fit,
    look: (at) => {
      const { clientWidth: w, clientHeight: h } = canvas.current!;
      const z = Math.max(view.current.z, 1.4);
      view.current = { z, x: w / 2 - at.x * z, y: h / 2 - at.y * z };
      redraw();
    },
    focus: () => canvas.current?.focus(),
  }));
  // The wheel must be able to stop the page, and React cannot promise it.
  useEffect(() => {
    const node = canvas.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const { left, top } = node.getBoundingClientRect();
      zoom(
        Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0014)),
        event.clientX - left,
        event.clientY - top,
      );
    };
    node.addEventListener("wheel", wheel, { passive: false });
    let wide = 0;
    const observer = new ResizeObserver(() => {
      if (Math.abs(node.clientWidth - wide) > 1 && node.clientWidth) fit();
      wide = node.clientWidth;
      redraw();
    });
    observer.observe(node);
    const key = (event: KeyboardEvent) => {
      const now = keys.current;
      now.alt = event.altKey;
      now.shift = event.shiftKey;
      if (event.key === " " && event.target === node) {
        now.space = event.type === "keydown";
        event.preventDefault();
      }
      redraw();
    };
    addEventListener("keydown", key);
    addEventListener("keyup", key);
    return () => {
      node.removeEventListener("wheel", wheel);
      observer.disconnect();
      removeEventListener("keydown", key);
      removeEventListener("keyup", key);
    };
    // The size of the squares changes where the map ends.
  }, [size.x, size.y]);

  const spot = (event: { clientX: number; clientY: number }): Point => {
    const { left, top } = canvas.current!.getBoundingClientRect();
    const { x, y, z } = view.current;
    return {
      x: (event.clientX - left - x) / z,
      y: (event.clientY - top - y) / z,
    };
  };
  function feel(next?: Held) {
    held.current = next;
    const { x, y, z } = view.current;
    show(
      next?.why && {
        why: next.why,
        x: Math.min(canvas.current!.clientWidth - 90, next.x * z + x + 16),
        y: next.y * z + y + 12,
      },
    );
  }

  /** One more corner of a wall made by points. */
  function penTo(p: Point) {
    const at = { x: p.x, y: p.y };
    if (!pen) {
      if (tool === "trace") ink?.start(at);
      return props.draw([at]);
    }
    const last = pen[pen.length - 1],
      first = pen[0];
    if (distance(last, at) < 3) return props.draw();
    const shut = pen.length > 2 && distance(first, at) < 13 * px();
    let to = shut ? first : at;
    let edges = draft.edges;
    const line =
      tool === "pen" && !keys.current.alt && props.magnets.ink
        ? ink?.lock(last, to)
        : undefined;
    let points = pen;
    if (line) {
      let a = reach(edges, line, "a"),
        b = shut ? first : reach(edges, line, "b");
      if (pen.length > 1) {
        // The corner goes where this wall crosses the one before.
        const x = meet({ a: pen[pen.length - 2], b: last }, line);
        a = tenth(x && distance(x, last) < 50 ? x : last);
        edges = pull(edges, last, a);
      }
      if (shut) {
        const x = meet(line, { a: pen[0], b: pen[1] });
        if (x && distance(x, first) < 50) {
          b = tenth(x);
          edges = pull(edges, first, b);
        }
      }
      a = tenth(a);
      to = tenth(b);
      points = [...pen.slice(0, -1), a];
      edges = weld(edges, strokes([a, to], options.look));
    } else
      edges = weld(
        edges,
        strokes(
          tool === "trace" && ink ? ink.follow(last, to) : [last, to],
          options.look,
        ),
      );
    if (!props.change({ edges })) return props.draw();
    const landed =
      line && nearest(edges, to, 1, (e) => !same(e.a, to) && !same(e.b, to));
    if (shut || landed) {
      say(shut ? "Muro chiuso" : "Arrivato al muro");
      return props.draw();
    }
    if (tool === "trace") ink?.start(to);
    props.draw([...points, to]);
  }

  const markAt = (p: Point) =>
    draft.marks.findLastIndex(
      (mark) =>
        props.shown[mark.all ? "all" : "master"] &&
        strikes(mark, p, mark.t === "note" ? 0 : 8 * px()),
    );
  const lightAt = (p: Point) =>
    props.shown.lights
      ? draft.edges.findIndex((e) => isLight(e) && distance(e.a, p) < 14 * px())
      : -1;
  function erase(p: Point) {
    const now = live.current ?? draft;
    live.current = {
      ...now,
      edges: rub(now.edges, p, options.rubber),
      marks: now.marks.filter((mark) => !strikes(mark, p, options.rubber)),
    };
  }

  function down(event: PointerEvent<HTMLCanvasElement>) {
    const node = canvas.current!;
    node.focus({ preventScroll: true });
    node.setPointerCapture(event.pointerId);
    touch.current = event.pointerType === "touch";
    const { clientX: x, clientY: y } = event;
    fingers.current.set(event.pointerId, { x, y });
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      pinch.current = { d: distance(a, b), ...middle({ a, b }) };
      drag.current = stroke.current = live.current = undefined;
      return redraw();
    }
    const p = spot(event);
    mouse.current = p;
    keys.current.alt = event.altKey;
    keys.current.shift = event.shiftKey;
    const pan = (): Drag => ({
      t: "pan",
      x,
      y,
      moved: 0,
      at: p,
      right: event.button === 2,
    });
    if (event.button || keys.current.space) {
      drag.current = pan();
      return;
    }
    if (trial) {
      drag.current = distance(p, trial) < unit * 0.6 ? { t: "pawn" } : pan();
      return;
    }
    if (offer) {
      let best = -1,
        far = 12 * px();
      offer.forEach((e, i) => {
        const { d } = near(p, e);
        if (d < far) {
          best = i;
          far = d;
        }
      });
      if (best < 0) drag.current = pan();
      else props.toggle(best);
      return;
    }
    switch (tool) {
      case "pen":
      case "trace":
        drag.current = { t: "pen", from: p };
        penTo(snap(p, hold(), penHold()));
        break;
      case "free":
        stroke.current = [p];
        break;
      case "mark":
        stroke.current = [p];
        break;
      case "room": {
        const a = snap(p, hold());
        drag.current = { t: "room", a, b: a };
        break;
      }
      case "door":
        if (opening(p)) drag.current = { t: "door", a: p, b: p };
        else say("Avvicinati a un muro");
        break;
      case "light":
        props.change({
          edges: [...draft.edges, lamp(tenth(p), options.light, size)],
        });
        break;
      case "erase":
        drag.current = { t: "rub" };
        erase(p);
        break;
      case "note":
        // The press would take the focus away from the field that opens.
        event.preventDefault();
        written.current = false;
        write(p);
        break;
      case "wand":
        if (options.wand === "zone") drag.current = { t: "zone", a: p, b: p };
        else if (options.wand === "color") props.press(p);
        else drag.current = pan();
        break;
      default:
        take(p);
    }
    redraw();
  }
  const penHold = () => ({
    from: pen?.at(-1),
    wide: tool === "trace" ? 2 : 1,
  });

  /** With the arrow: a corner, a sign, a wall, or a frame around many. */
  function take(p: Point) {
    const { edges } = props.chosen;
    const { shift: more } = keys.current;
    const walls = props.shown.walls ? draft.edges : [];
    const only = edges.length === 1 ? walls[edges[0]] : undefined;
    if (only && !isLight(only) && !isDoor(only)) {
      const m = tenth(middle(only));
      if (distance(m, p) < 11 * px()) {
        const base = cut(draft.edges, edges[0], m);
        drag.current = { t: "node", from: m, base, moved: false, bend: true };
        return;
      }
    }
    const end = !more && corner(walls, p, 10 * px());
    if (end) {
      drag.current = {
        t: "node",
        from: { x: end.x, y: end.y },
        base: draft.edges,
        moved: false,
        bend: false,
      };
      return;
    }
    const wall = nearest(walls, p, 10 * px());
    const close = wall && wall.d < 4 * px();
    const light = close ? -1 : lightAt(p);
    const mark = close || light >= 0 ? -1 : markAt(p);
    if (mark >= 0) {
      props.choose({ edges: [], mark });
      drag.current = { t: "mark", from: p, moved: false };
      return;
    }
    const i = light >= 0 ? light : wall?.i;
    if (i === undefined) {
      if (!more) props.choose({ edges: [] });
      drag.current = { t: "box", a: p, b: p };
      return;
    }
    if (more)
      props.choose({
        edges: edges.includes(i) ? edges.filter((n) => n !== i) : [...edges, i],
      });
    else if (!edges.includes(i)) props.choose({ edges: [i] });
    drag.current = { t: "walls", from: p, moved: false };
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const { clientX: x, clientY: y } = event;
    if (fingers.current.has(event.pointerId))
      fingers.current.set(event.pointerId, { x, y });
    const before = pinch.current;
    if (before) {
      if (fingers.current.size !== 2) return;
      const [a, b] = [...fingers.current.values()];
      const m = middle({ a, b }),
        d = distance(a, b);
      const { left, top } = canvas.current!.getBoundingClientRect();
      view.current.x += m.x - before.x;
      view.current.y += m.y - before.y;
      zoom(d / before.d, m.x - left, m.y - top);
      pinch.current = { d, ...m };
      return;
    }
    const p = spot(event);
    mouse.current = p;
    keys.current.alt = event.altKey;
    keys.current.shift = event.shiftKey;
    const now = drag.current;
    let felt: Held | undefined;
    switch (now?.t) {
      case "pan":
        now.moved += Math.abs(x - now.x) + Math.abs(y - now.y);
        if (now.moved > 4) {
          view.current.x += x - now.x;
          view.current.y += y - now.y;
        }
        now.x = x;
        now.y = y;
        break;
      case "pawn":
        step(p);
        break;
      case "rub":
        erase(p);
        break;
      case "node":
        if (!now.moved && distance(p, now.from) < 4 * px()) break;
        now.moved = true;
        felt = snap(p, hold(now.base), {
          only: (e) => !same(e.a, now.from) && !same(e.b, now.from),
        });
        live.current = { ...draft, edges: pull(now.base, now.from, felt) };
        break;
      case "walls":
      case "mark": {
        if (!now.moved && distance(p, now.from) < 4 * px()) break;
        now.moved = true;
        const d = { x: p.x - now.from.x, y: p.y - now.from.y };
        live.current =
          now.t === "walls"
            ? { ...draft, edges: shift(draft.edges, props.chosen.edges, d) }
            : {
                ...draft,
                marks: draft.marks.map((mark, i) =>
                  i === props.chosen.mark
                    ? {
                        ...mark,
                        pts: mark.pts.map((q) => ({
                          x: q.x + d.x,
                          y: q.y + d.y,
                        })),
                      }
                    : mark,
                ),
              };
        break;
      }
      case "room":
        felt = snap(p, hold());
        if (event.shiftKey) {
          const m = Math.max(Math.abs(p.x - now.a.x), Math.abs(p.y - now.a.y));
          felt = {
            x: now.a.x + Math.sign(p.x - now.a.x) * m,
            y: now.a.y + Math.sign(p.y - now.a.y) * m,
          };
        }
        now.b = { x: felt.x, y: felt.y };
        break;
      case "box":
      case "zone":
      case "door":
        now.b = p;
        break;
      default:
        if (stroke.current) {
          if (tool === "free" || options.mark === "pen") {
            const points = event.nativeEvent.getCoalescedEvents?.() ?? [];
            for (const each of points.length ? points : [event])
              stroke.current.push(spot(each));
          } else stroke.current[1] = p;
        } else if (!trial && !offer) {
          if (tool === "pen" || tool === "trace")
            felt = snap(p, hold(), penHold());
          else if (tool === "room") felt = snap(p, hold());
        }
    }
    if (felt || held.current) feel(felt);
    redraw();
  }

  function up(event: PointerEvent<HTMLCanvasElement>) {
    if (!fingers.current.delete(event.pointerId)) return;
    if (pinch.current) {
      if (!fingers.current.size) pinch.current = undefined;
      return;
    }
    const p = spot(event),
      now = drag.current,
      next = live.current,
      raw = stroke.current;
    drag.current = live.current = stroke.current = undefined;
    feel(undefined);
    if (raw) finish(raw);
    switch (now?.t) {
      case "pan":
        if (now.moved > 4) break;
        if (now.right) {
          if (pen) props.draw();
          else menuAt(now.at, event);
        } else if (trial) visit(p);
        break;
      case "pen":
        if (pen && distance(now.from, p) > 16 * px())
          penTo(snap(p, hold(), penHold()));
        break;
      case "node": {
        if (!now.moved) {
          const wall = now.bend
            ? undefined
            : nearest(draft.edges, p, 12 * px());
          if (wall) props.choose({ edges: [wall.i] });
          break;
        }
        const at = snap(p, hold(now.base), {
          only: (e) => !same(e.a, now.from) && !same(e.b, now.from),
        });
        props.change({
          edges: settled(pull(now.base, now.from, tenth(at)), tenth(at)),
        });
        props.choose({ edges: [] });
        break;
      }
      case "walls":
      case "mark":
      case "rub":
        if (next) props.change(next);
        break;
      case "room": {
        const { a, b } = now;
        if (Math.abs(a.x - b.x) < 8 || Math.abs(a.y - b.y) < 8) break;
        const { alt, shift } = keys.current;
        const fitted =
          options.shape === "square" && !alt && !shift
            ? room(now, hold())
            : { a, b, moved: false };
        const done = props.change({
          edges: weld(draft.edges, strokes(roomLine(fitted), options.look)),
        });
        if (done && fitted.moved)
          say("I lati si sono messi sui muri disegnati");
        break;
      }
      case "zone":
        if (distance(now.a, now.b) > 20) props.zone(now);
        break;
      case "door": {
        const at = opening(now.a, now.b);
        if (at && props.change({ edges: hang(draft.edges, at, doorLook()) }))
          say(
            at.i === undefined
              ? "Messa nell’apertura"
              : "Inserita nel muro, larga " +
                  squares(distance(at.a, at.b) / unit),
          );
        break;
      }
      case "box": {
        if (distance(now.a, now.b) < 6 * px()) break;
        const inside = (q: Point) =>
          q.x >= Math.min(now.a.x, now.b.x) &&
          q.x <= Math.max(now.a.x, now.b.x) &&
          q.y >= Math.min(now.a.y, now.b.y) &&
          q.y <= Math.max(now.a.y, now.b.y);
        const found = draft.edges.flatMap((e, i) =>
          (isLight(e) ? props.shown.lights : props.shown.walls) &&
          inside(e.a) &&
          (isLight(e) || inside(e.b))
            ? [i]
            : [],
        );
        props.choose({
          edges: [...new Set([...props.chosen.edges, ...found])],
        });
      }
    }
    redraw();
  }
  function finish(raw: Point[]) {
    if (tool === "free") {
      const line = tidy(raw, hold(), options.precision);
      if (line.length < 2) return;
      if (
        !props.change({ edges: weld(draft.edges, strokes(line, options.look)) })
      )
        return;
      props.handed(raw);
      const n = line.length - 1;
      say(
        (n === 1 ? "Un tratto pulito" : n + " tratti puliti") +
          (same(line[0], line[n]) ? ", chiuso" : ""),
      );
      return;
    }
    const far = Math.max(...raw.map((p) => distance(p, raw[0])));
    if (far < 8) return;
    const mark: Mark = {
      t: options.mark,
      pts: (options.mark === "pen" ? simpler(raw, 1.5) : raw).map(tenth),
      c: options.ink,
      all: options.all,
    };
    props.change({ marks: [...draft.marks, mark] });
  }
  function menuAt(p: Point, event: { clientX: number; clientY: number }) {
    if (trial || offer) return;
    const light = lightAt(p);
    const i = light >= 0 ? light : nearest(draft.edges, p, 12 * px())?.i;
    if (i !== undefined) props.menu(i, p, event.clientX, event.clientY);
  }

  // The piece that tries the map.
  const cell = (p: Point) => ({
    x: (Math.floor(p.x / unit) + 0.5) * unit,
    y: (Math.floor(p.y / unit) + 0.5) * unit,
  });
  function step(to: Point) {
    const at = cell(to);
    if (!trial || same(at, trial)) return;
    if (at.x < 0 || at.y < 0 || at.x > size.x || at.y > size.y) return;
    const wall = walk(draft.edges, trial.open, trial, at);
    if (wall) return say("La pedina è ferma contro un muro o una porta");
    say("");
    props.play({ ...trial, ...at });
  }
  useEffect(() => {
    props.nudge.current = (d) =>
      trial && step({ x: trial.x + d.x, y: trial.y + d.y });
  });
  /** A press on a door opens it, elsewhere it puts the piece there. */
  function visit(p: Point) {
    const i = draft.edges.findIndex(
      (e) =>
        e.kind === "door" && distance(middle(e), p) < Math.max(18 * px(), 26),
    );
    if (i < 0) {
      const at = cell(p);
      if (at.x > 0 && at.y > 0 && at.x < size.x && at.y < size.y)
        props.play({ ...trial!, ...at });
      return;
    }
    const open = new Set(trial!.open);
    if (!open.delete(i)) open.add(i);
    props.play({ ...trial!, open });
  }

  function keep(form: HTMLInputElement, yes: boolean) {
    // Leaving the field answers twice, with the key and with the focus.
    if (written.current) return;
    written.current = true;
    const text = form.value.trim();
    if (yes && text && note)
      props.change({
        marks: [
          ...draft.marks,
          {
            t: "note",
            pts: [tenth(note)],
            c: options.ink,
            all: options.all,
            text,
          },
        ],
      });
    write(undefined);
  }
  return (
    <>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={props.label}
        data-tool={trial ? "trial" : tool}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(event) => {
          fingers.current.delete(event.pointerId);
          pinch.current = drag.current = undefined;
          stroke.current = live.current = undefined;
          redraw();
        }}
        onPointerLeave={() => {
          if (drag.current || stroke.current) return;
          mouse.current = undefined;
          feel(undefined);
          redraw();
        }}
        onDoubleClick={(event) => {
          if (tool !== "select" || trial) return;
          const wall = nearest(draft.edges, spot(event), 10 * px());
          if (wall) props.chain(wall.i);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          // A finger held still, while the mouse answers on release.
          if (!touch.current || pinch.current || tool !== "select") return;
          drag.current = undefined;
          menuAt(spot(event), event);
        }}
      />
      {tag && (
        <div className="held" style={{ left: tag.x, top: tag.y }}>
          {tag.why}
        </div>
      )}
      {note && (
        <input
          key={note.x + "," + note.y}
          className="note-field"
          aria-label="Testo della nota"
          placeholder="Scrivi e premi Invio"
          maxLength={80}
          autoFocus
          style={{
            left: Math.max(
              4,
              Math.min(
                canvas.current!.clientWidth - 234,
                note.x * view.current.z + view.current.x - 115,
              ),
            ),
            top: Math.max(
              4,
              Math.min(
                canvas.current!.clientHeight - 50,
                note.y * view.current.z + view.current.y - 22,
              ),
            ),
          }}
          onBlur={(event) => keep(event.currentTarget, true)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key !== "Enter" && event.key !== "Escape") return;
            event.preventDefault();
            keep(event.currentTarget, event.key === "Enter");
            canvas.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

/** A length in squares, as it is said. */
export function squares(n: number) {
  const text = n.toFixed(1).replace(".", ",").replace(",0", "");
  return text + (text === "1" ? " casella" : " caselle");
}
