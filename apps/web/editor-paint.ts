import {
  box,
  distance,
  gaps,
  hides,
  inks,
  isDoor,
  isLight,
  lookOf,
  middle,
  near,
  noteBox,
  cross,
  radius,
  sight,
  unit,
  type Draft,
  type Edge,
  type Gap,
  type Line,
  type Look,
  type Mark,
  type Point,
} from "../../packages/domain/plan-edit";
import { drawing, type IconName } from "./board-icons";

export type View = { x: number; y: number; z: number };
/** What the master has asked to see. */
export type Shown = Record<
  "all" | "master" | "lights" | "walls" | "map" | "grid",
  boolean
>;
/** The piece that tries the map, and the doors it has opened. */
export type Trial = Point & { open: Set<number> };
/** A piece on the table, in squares. */
export type Pawn = {
  x: number;
  y: number;
  size: number;
  label: string;
  party: boolean;
  shared: boolean;
};
/** A tract found by the search, before the master takes it. */
export type Offered = Edge & { off?: boolean; was?: Look };

const night = "#0e0b13",
  dusk = "#1a0f2a",
  sulphur = "#efb850";
export const colors: Record<Look, string> = {
  wall: "#c7a5ff",
  window: "#7fe3ff",
  obstacle: "#c3e07a",
  door: "#ff9d4d",
  secret: "#ff7fc4",
};

export type Scene = {
  view: View;
  picture: CanvasImageSource;
  size: Point;
  draft: Draft;
  shown: Shown;
  chosen: number[];
  sign?: number;
  /** Corners can be taken. */
  corners: boolean;
  /** Openings are looked for only on a drawing at rest. */
  gaps: Gap[];
  offer?: Offered[];
  /** What the tool would leave if released now. */
  ghost?: Edge[];
  stroke?: Point[];
  mark?: Mark;
  frame?: Line;
  rubber?: Point & { r: number };
  held?: Point;
  clicks?: Point[];
  trial?: Trial;
  /** Those on the table: seen, never touched from here. */
  pieces?: Pawn[];
};

const known = new WeakMap<Edge[], Gap[]>();
export function gapsOf(edges: Edge[]) {
  let list = known.get(edges);
  if (!list) known.set(edges, (list = gaps(edges)));
  return list;
}
const lit = new WeakMap<Edge[], WeakMap<Edge, Point[]>>();
function glowOf(edges: Edge[], light: Edge, size: Point) {
  let all = lit.get(edges);
  if (!all) lit.set(edges, (all = new WeakMap()));
  let area = all.get(light);
  if (!area) {
    area = sight(light.a, edges.filter(hides), size, 2 * radius(light) * unit);
    all.set(light, area);
  }
  return area;
}

let shade: HTMLCanvasElement | undefined;

export function paint(canvas: HTMLCanvasElement, scene: Scene) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { view, size, draft, shown, chosen, trial } = scene;
  const dense = devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dense),
    h = Math.round(canvas.clientHeight * dense);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const place = (c: CanvasRenderingContext2D) =>
    c.setTransform(
      dense * view.z,
      0,
      0,
      dense * view.z,
      dense * view.x,
      dense * view.y,
    );
  const px = 1 / view.z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  place(ctx);
  ctx.lineCap = ctx.lineJoin = "round";

  const path = (points: Point[], c = ctx) => {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  };
  const disc = (p: Point, r: number) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, 7);
  };
  const line = (width: number, color: string) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const fill = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
  };
  const icon = (name: IconName, at: Point, scale: number) => {
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(scale, scale);
    ctx.translate(-12, -12);
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D(drawing(name)));
    ctx.restore();
  };
  function wall(e: Edge, { ghost = false, on = false, off = false } = {}) {
    const wide = Math.max(5 * px, 4.5),
      look = lookOf(e);
    path([e.a, e.b]);
    if (on) line(wide + 9 * px, sulphur);
    ctx!.globalAlpha = off ? 0.25 : 1;
    line(wide + 3 * px, dusk);
    ctx!.setLineDash(
      ghost
        ? [9 * px, 9 * px]
        : look === "obstacle"
          ? [2 * px, 9 * px]
          : look === "window"
            ? [16 * px, 8 * px]
            : [],
    );
    line(wide, ghost && look === "wall" ? sulphur : colors[look]);
    ctx!.setLineDash([]);
    ctx!.globalAlpha = 1;
  }
  function badge(e: Edge) {
    const look = lookOf(e);
    const r = Math.max(9 * px, 11);
    disc(middle(e), r);
    fill(night);
    line(r * 0.14, colors[look]);
    icon(look === "secret" ? "secret" : "door", middle(e), r / 15);
  }
  function glow(light: Edge, strength: number) {
    const { a } = light,
      // Bright as far as it is drawn, dim as far again, as at the table.
      far = 2 * radius(light) * unit;
    const warm = ctx!.createRadialGradient(a.x, a.y, 0, a.x, a.y, far);
    warm.addColorStop(0, `rgba(255,206,92,${strength})`);
    warm.addColorStop(0.49, `rgba(255,200,82,${strength * 0.6})`);
    warm.addColorStop(0.51, `rgba(255,190,70,${strength * 0.32})`);
    warm.addColorStop(1, `rgba(255,190,70,${strength * 0.12})`);
    path(glowOf(draft.edges, light, size));
    ctx!.fillStyle = warm;
    ctx!.fill();
  }
  function sign({ t, pts, c, all, text }: Mark) {
    const color = inks[c];
    if (t === "note") {
      const { w, h } = noteBox(text!);
      const [{ x, y }] = pts;
      ctx!.beginPath();
      ctx!.roundRect(
        x - (w * unit) / 2,
        y - (h * unit) / 2,
        w * unit,
        h * unit,
        6,
      );
      fill("#0e0b13ee");
      if (!all) ctx!.setLineDash([6, 4]);
      line(2, color);
      ctx!.setLineDash([]);
      ctx!.fillStyle = c ? color : "#ffb29a";
      ctx!.font = "600 30px Grenze, serif";
      ctx!.textAlign = "center";
      ctx!.textBaseline = "middle";
      ctx!.fillText(text!, x, y + 2, w * unit - 8);
      return;
    }
    if (pts.length < 2) return;
    if (t === "area") {
      path(box({ a: pts[0], b: pts[1] }));
      fill(color + "44");
      return line(4, color);
    }
    path(pts);
    line(6, color);
    if (t === "arrow") {
      path(tip(pts[0], pts[1], 24));
      line(6, color);
    }
  }

  if (shown.map || trial) ctx.drawImage(scene.picture, 0, 0, size.x, size.y);
  else {
    ctx.fillStyle = "#191422";
    ctx.fillRect(0, 0, size.x, size.y);
  }
  if (!trial && (shown.grid || !shown.map)) {
    ctx.beginPath();
    for (let x = 0; x <= size.x; x += unit) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size.y);
    }
    for (let y = 0; y <= size.y; y += unit) {
      ctx.moveTo(0, y);
      ctx.lineTo(size.x, y);
    }
    line(1.5 * px, "#d9730099");
  }
  const lights = draft.edges.filter(isLight);

  if (trial) {
    const closed = draft.edges.filter((e, i) => hides(e) && !trial.open.has(i));
    lights.forEach((light) => glow(light, 0.45));
    draft.marks.filter((mark) => mark.all).forEach(sign);
    draft.edges.forEach((e, i) => {
      if (e.kind !== "door") return;
      const { a, b } = e;
      path([
        a,
        trial.open.has(i) ? { x: a.x - (b.y - a.y), y: a.y + (b.x - a.x) } : b,
      ]);
      line(13, dusk);
      line(8, "#a5642f");
    });
    // What is out of sight is night, not a shadow: nothing shows through it.
    shade ??= document.createElement("canvas");
    shade.width = w;
    shade.height = h;
    const dark = shade.getContext("2d")!;
    dark.fillStyle = night;
    dark.fillRect(0, 0, w, h);
    place(dark);
    dark.globalCompositeOperation = "destination-out";
    path(sight(trial, closed, size), dark);
    dark.fill();
    dark.lineWidth = 9;
    dark.lineJoin = "round";
    dark.stroke();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(shade, 0, 0);
    place(ctx);
    disc(trial, unit * 0.39);
    fill("#2a2136");
    line(5, sulphur);
    icon("pawn", trial, 1.3);
    for (const e of draft.edges) {
      const m = middle(e);
      if (
        e.kind === "door" &&
        distance(m, trial) < 7 * unit &&
        !closed.some((o) => near(m, o).d > 2 && cross(trial, m, o.a, o.b))
      )
        badge(e);
    }
    return;
  }

  for (const { x, y, size: wide, label, party, shared } of scene.pieces ?? []) {
    const heart = { x: (x + wide / 2) * unit, y: (y + wide / 2) * unit };
    ctx.globalAlpha = shared ? 0.9 : 0.55;
    disc(heart, wide * unit * 0.4);
    fill(night);
    if (!shared) ctx.setLineDash([8, 6]);
    line(3, party ? "#b3a2c6" : "#e6dccb");
    ctx.setLineDash([]);
    ctx.fillStyle = "#e6dccb";
    ctx.font = `600 ${wide * 30}px Grenze, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label.slice(0, 1), heart.x, heart.y + 2);
    ctx.globalAlpha = 1;
  }
  if (shown.lights)
    draft.edges.forEach((e, i) => {
      if (!isLight(e)) return;
      glow(e, 0.5);
      disc(e.a, 12 * px);
      fill(night);
      line((chosen.includes(i) ? 4 : 2) * px, "#ffce5c");
      icon("sun", e.a, 0.62 * px);
    });
  draft.marks.forEach((mark, i) => {
    if (!shown[mark.all ? "all" : "master"]) return;
    ctx.save();
    if (scene.sign === i) {
      ctx.shadowColor = sulphur;
      ctx.shadowBlur = 24;
    }
    sign(mark);
    ctx.restore();
  });
  if (shown.walls) {
    const walls = draft.edges.filter((e) => !isLight(e));
    draft.edges.forEach((e, i) => {
      if (!isLight(e)) wall(e, { on: chosen.includes(i) });
    });
    walls.filter(isDoor).forEach(badge);
    if (scene.corners && view.z > 0.3)
      for (const e of walls)
        for (const p of [e.a, e.b]) {
          disc(p, 3.4 * px);
          fill("#fff");
          line(1.4 * px, dusk);
        }
    const only = chosen.length === 1 ? draft.edges[chosen[0]] : undefined;
    if (scene.corners && only && !isDoor(only) && !isLight(only)) {
      disc(middle(only), 7 * px);
      fill(sulphur);
      line(2 * px, dusk);
    }
    for (const gap of scene.gaps) {
      disc(middle(gap), Math.max(13 * px, gap.d / 2 + 6 * px));
      line(5 * px, dusk);
      line(2.5 * px, "#ff6a4d");
    }
  }
  scene.offer?.forEach((e) => wall(e, { ghost: true, off: e.off }));
  scene.ghost?.forEach((e) => {
    wall(e, { ghost: !isDoor(e), on: isDoor(e) });
    if (isDoor(e)) badge(e);
  });
  if (scene.stroke) {
    path(scene.stroke);
    line(5 * px, sulphur);
  }
  if (scene.mark) sign(scene.mark);
  if (scene.frame) {
    path(box(scene.frame));
    fill("#efb85022");
    ctx.setLineDash([8 * px, 6 * px]);
    line(2 * px, sulphur);
    ctx.setLineDash([]);
  }
  for (const p of scene.clicks ?? []) {
    disc(p, 8 * px);
    line(6 * px, dusk);
    line(3 * px, sulphur);
  }
  if (scene.rubber) {
    disc(scene.rubber, scene.rubber.r);
    fill("#ff6a4d33");
    line(2 * px, dusk);
  }
  if (scene.held) {
    disc(scene.held, 9 * px);
    line(5 * px, dusk);
    line(2.5 * px, sulphur);
  }
}

/** The head of an arrow. */
export function tip(a: Point, b: Point, size: number): Point[] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const side = (by: number) => ({
    x: b.x - Math.cos(angle + by) * size,
    y: b.y - Math.sin(angle + by) * size,
  });
  return [side(-0.5), b, side(0.5)];
}
