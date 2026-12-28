import {
  areaPolygon,
  circular,
  includesOrigin,
  type Area,
  type AreaShape,
} from "../../packages/domain/area";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawing } from "./board-icons";
import { calm } from "./graphics";
import type { Plan } from "../../packages/domain/plan-edit";
import type { Sketch, Token as Piece } from "./board-table";
import { useArtwork } from "./catalog-art";

export type Cell = { x: number; y: number };
/** The middle of a piece, in cells: a large one covers more than one. */
export const middle = (piece: Piece): Cell => ({
  x: piece.position!.x + (piece.size ?? 1) / 2,
  y: piece.position!.y + (piece.size ?? 1) / 2,
});
type Float = {
  id: string;
  piece: string;
  amount: number;
  x: number;
  y: number;
};

const hinged = (edge: Pick<Plan["edges"][number], "kind">) =>
  edge.kind === "door" || edge.kind === "secret";

/** Hit points that change while watching rise from the piece they belong to. */
export function useWounds(pieces?: Piece[]) {
  const before = useRef<Map<string, number> | null>(null);
  const [floats, set] = useState<Float[]>([]);
  useEffect(() => {
    if (!pieces) {
      before.current = null;
      return;
    }
    const known = before.current;
    before.current = new Map(
      pieces.flatMap((p) => (p.hp == null ? [] : [[p.id, Number(p.hp)]])),
    );
    if (!known || calm()) return;
    const fresh = pieces.flatMap((p) => {
      const amount = Number(p.hp) - (known.get(p.id) ?? NaN);
      return p.position && p.hp != null && amount
        ? [
            {
              id: crypto.randomUUID(),
              piece: p.id,
              amount,
              ...middle(p),
            },
          ]
        : [];
    });
    if (fresh.length) set((list) => [...list, ...fresh]);
  }, [pieces]);
  return {
    floats,
    drop: (id: string) => set((list) => list.filter((f) => f.id !== id)),
  };
}

export const doorName = (plan: Plan, opened: number[], index: number) =>
  [
    opened.includes(index) ? "Chiudi" : "Apri",
    "porta",
    plan.edges[index].kind === "secret" && "segreta",
    index + 1,
  ]
    .filter(Boolean)
    .join(" ");

export function Walls({
  plan,
  opened,
  onDoor,
  locked,
  quiet,
}: {
  plan: Plan;
  opened: number[];
  /** For who can open the doors, which are then buttons. */
  onDoor?: (index: number) => void;
  /** Not now: another tool is in hand, or an answer is on its way. */
  locked?: boolean;
  /** Players find the walls on the picture: here only the doors move. */
  quiet?: boolean;
}) {
  // A map can have a thousand walls: those that look the same are one drawing.
  const still = useMemo(() => {
    const looks = new Map<
      string,
      { color: string; width: number; d: string }
    >();
    const r = plan.step * 0.22;
    for (const { a, b, kind, visual, ...e } of plan.edges) {
      if (hinged({ kind })) continue;
      const light = kind === "light";
      const color = light
        ? "#ffe262"
        : kind === "obstacle"
          ? "#8a5a33"
          : visual === false
            ? "#7fc4dc"
            : "#eee3c9";
      const width = light ? 0.07 : e.width;
      // A light is a small ring where it burns, not a line as far as it goes.
      const d = light
        ? `M${a.x - r} ${a.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
        : `M${a.x} ${a.y}L${b.x} ${b.y}`;
      const look = looks.get(color + width);
      if (look) look.d += d;
      else looks.set(color + width, { color, width, d });
    }
    return [...looks.values()].map(({ color, width, d }) => (
      <path
        key={color + width}
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width * plan.step}
      />
    ));
  }, [plan.edges, plan.step]);
  return (
    <>
      {!quiet && still}
      {plan.edges.map(
        (e, i) =>
          hinged(e) && (
            <line
              key={i}
              className="door-leaf"
              x1={e.a.x}
              y1={e.a.y}
              x2={e.b.x}
              y2={e.b.y}
              stroke="#8a5a33"
              strokeWidth={Math.max(e.width, 0.16) * plan.step}
              style={{
                transformOrigin: `${e.a.x}px ${e.a.y}px`,
                transform: `rotate(${opened.includes(i) ? -82 : 0}deg)`,
              }}
            />
          ),
      )}
      {plan.edges.map(
        (e, i) =>
          !quiet &&
          hinged(e) && (
            <g
              key={i}
              data-door={i}
              {...(onDoor && {
                role: "button",
                tabIndex: 0,
                "aria-disabled": locked || undefined,
                "aria-label": doorName(plan, opened, i),
                onKeyDown: (event) => {
                  if (locked || !["Enter", " "].includes(event.key)) return;
                  event.preventDefault();
                  onDoor(i);
                },
              })}
              className={
                "door-ring" +
                (opened.includes(i) ? " open" : "") +
                (onDoor && !locked ? " active" : "")
              }
              transform={`translate(${(e.a.x + e.b.x) / 2} ${(e.a.y + e.b.y) / 2}) scale(${plan.step})`}
              onPointerDown={(event) =>
                onDoor && !locked && !event.button && event.stopPropagation()
              }
              onClick={(event) => {
                if (!onDoor || locked) return;
                event.stopPropagation();
                onDoor(i);
              }}
            >
              <title>{doorName(plan, opened, i)}</title>
              <circle r=".34" />
              <path
                d={drawing(opened.includes(i) ? "opened" : "door")}
                transform="translate(-.2 -.2) scale(.0167)"
              />
              {e.kind === "secret" && (
                <text textAnchor="middle" x=".3" y="-.16" fontSize=".3">
                  S
                </text>
              )}
            </g>
          ),
      )}
    </>
  );
}

/** During a fight the hall is dark and only the pieces carry light. */
export function Darkness({
  width,
  height,
  step,
  pieces,
  current,
}: {
  width: number;
  height: number;
  step: number;
  pieces: Piece[];
  current?: string | null;
}) {
  return (
    <>
      <defs>
        <radialGradient id="torch">
          <stop offset=".25" stopColor="#000" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <mask
          id="dark"
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          {...{ width, height }}
        >
          <rect width={width} height={height} fill="#fff" />
          {pieces.map(
            (p) =>
              p.position && (
                <circle
                  key={p.id}
                  className="torch"
                  r={1}
                  fill="url(#torch)"
                  style={{
                    transform: `translate(${middle(p).x * step}px, ${middle(p).y * step}px) scale(${step * ((p.size ?? 1) - 1 + (p.id === current ? 7 : 3.4))})`,
                  }}
                />
              ),
          )}
        </mask>
      </defs>
      <rect
        className="darkness"
        width={width}
        height={height}
        mask="url(#dark)"
        pointerEvents="none"
      />
    </>
  );
}

function Likeness({ piece, face }: { piece: Piece; face?: string }) {
  const url = useArtwork(piece.art ?? "", !face && !!piece.art) ?? face;
  return url ? (
    <image
      href={url}
      x="-.39"
      y="-.39"
      width=".78"
      height=".78"
      clipPath="url(#coin)"
      preserveAspectRatio="xMidYMid slice"
    />
  ) : null;
}

/**
 * Hit points as a ring around the piece, emptied clockwise from the top.
 * Who cannot know the points only gets a thin line, broken once wounded.
 * Drawn a hundred times larger: browsers measure a tiny circle badly.
 */
function Vitality({ piece }: { piece: Piece }) {
  const share =
    piece.hp != null && piece.maximum
      ? Math.min(1, Math.max(0, Number(piece.hp) / piece.maximum))
      : null;
  if (share === null)
    return piece.state === "fine" || piece.state === "bloodied" ? (
      <g
        className={"pawn-health guessed " + piece.state}
        transform="scale(.01)"
      >
        <circle className="left" r="45.5" />
      </g>
    ) : null;
  // The last points stay in sight.
  const left = share && Math.max(share, 0.04);
  return (
    <g
      className={
        "pawn-health " +
        (share > 0.5 ? "fine" : share > 0.25 ? "bloodied" : "dying")
      }
      transform="scale(.01)"
    >
      <circle className="track" r="45.5" />
      <circle
        className="left"
        r="45.5"
        pathLength="1"
        transform="scale(-1 1) rotate(-90)"
        style={{ strokeDasharray: `${left} 1` }}
      />
    </g>
  );
}

export function Pawn({
  piece,
  face,
  step,
  selected,
  current,
  pointed,
  aimed,
  held,
  hurt,
  faded,
}: {
  piece: Piece;
  /** The portrait written on its sheet. */
  face?: string;
  step: number;
  selected: boolean;
  current: boolean;
  pointed: boolean;
  aimed: boolean;
  held?: Cell | null;
  hurt?: number;
  /** On a layer that is not the one in hand. */
  faded?: boolean;
}) {
  const at = piece.position!;
  const size = piece.size ?? 1;
  const centre = middle(piece);
  const x = held ? held.x : centre.x * step,
    y = held ? held.y : centre.y * step;
  const marks = piece.conditions ?? [];
  return (
    <g
      data-pawn={piece.id}
      className={
        "pawn-piece" +
        (held ? " held" : "") +
        (selected ? " selected" : "") +
        (current ? " current" : "") +
        (pointed ? " pointed" : "") +
        (aimed ? " aimed" : "") +
        (piece.party ? " party" : "") +
        (piece.state ? " " + piece.state : "") +
        (at.shared ? "" : " unseen-piece") +
        (faded ? " faded" : "")
      }
      style={{ transform: `translate(${x}px, ${y}px) scale(${step * size})` }}
    >
      <title>
        {[
          piece.label,
          piece.torch && "Torcia accesa",
          ...marks.map((mark) => mark.name),
        ]
          .filter(Boolean)
          .join(" · ")}
      </title>
      <ellipse className="foot" cy=".1" rx=".46" ry=".44" />
      <g key={at.x + ":" + at.y} className="hop">
        <g className={hurt ? (hurt < 0 ? "struck" : "healed") : undefined}>
          <circle className="coin" r=".39" />
          <text textAnchor="middle" y=".14" fontSize=".42">
            {piece.label.slice(0, 1)}
          </text>
          {(face || piece.art) && <Likeness piece={piece} face={face} />}
          <circle className="rim" r={face || piece.art ? ".39" : ".32"} />
          {piece.state === "down" && (
            <path className="fallen" d="M-.28 -.28 .28 .28M.28 -.28-.28 .28" />
          )}
        </g>
      </g>
      <Vitality piece={piece} />
      {current && (
        <g
          className="turn-mark"
          transform={`translate(0 -.455) scale(${1 / Math.sqrt(size)})`}
        >
          <path d="M0-.17C.03-.09.1-.05.1.03A.1.1 0 0 1-.1.03C-.1-.03-.03-.07 0-.17Z" />
        </g>
      )}
      {piece.torch && (
        <g className="pawn-torch" transform="translate(-.33 -.3)">
          <circle r=".16" />
          <path
            d={drawing("torch")}
            transform="translate(-.13 -.13) scale(.0108)"
          />
        </g>
      )}
      {marks.length > 0 && (
        <g className="pawn-marks" transform="translate(.32 -.32)">
          <circle r=".17" />
          <text textAnchor="middle" y=".09" fontSize=".25">
            {marks.length}
          </text>
        </g>
      )}
      {aimed && (
        <path
          className="aim"
          d="M0-.68v.18M0 .5v.18M-.68 0h.18M.5 0h.18M.54 0A.54.54 0 1 1-.54 0 .54.54 0 1 1 .54 0Z"
        />
      )}
    </g>
  );
}

export function Wounds({
  floats,
  step,
  drop,
}: {
  floats: Float[];
  step: number;
  drop: (id: string) => void;
}) {
  return floats.map((f) => (
    <g
      key={f.id}
      transform={`translate(${f.x * step} ${(f.y - 0.4) * step}) scale(${step})`}
      pointerEvents="none"
    >
      <text
        className={f.amount < 0 ? "wound" : "wound heal"}
        textAnchor="middle"
        fontSize="1.1"
        onAnimationEnd={() => drop(f.id)}
      >
        {f.amount < 0 ? "−" + -f.amount : "+" + f.amount}
      </text>
    </g>
  ));
}

/** The steps a piece would take, drawn as footprints. */
export function Trail({
  start,
  steps,
  goal,
  step,
  size = 1,
  left,
}: {
  start: Cell;
  steps: Cell[];
  goal: Cell;
  step: number;
  size?: number;
  /** Cells still allowed by the speed in this turn. */
  left?: number;
}) {
  const all = [start, ...steps];
  const far = left !== undefined && steps.length > left;
  return (
    <g
      className={far ? "trail-steps far" : "trail-steps"}
      transform={`scale(${step})`}
      pointerEvents="none"
    >
      {steps.length ? (
        <>
          {steps.map((to, i) => {
            const from = all[i];
            const angle =
              (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
            const last = i === steps.length - 1;
            return (
              !last && (
                <g
                  key={i}
                  transform={`translate(${to.x + size / 2} ${to.y + size / 2}) rotate(${angle})`}
                >
                  <ellipse cx="-.14" cy="-.11" rx=".12" ry=".055" />
                  <ellipse cx=".14" cy=".11" rx=".12" ry=".055" />
                </g>
              )
            );
          })}
          <rect
            className="goal"
            x={goal.x + 0.06}
            y={goal.y + 0.06}
            width={size - 0.12}
            height={size - 0.12}
            rx=".08"
          />
          <g transform={`translate(${goal.x + size / 2} ${goal.y - 0.3})`}>
            <rect
              className="count"
              x="-1.7"
              y="-.36"
              width="3.4"
              height=".6"
              rx=".3"
            />
            <text textAnchor="middle" y=".1" fontSize=".42">
              {steps.length === 1 ? "1 casella" : steps.length + " caselle"}
              {" · " + steps.length * 5 + " ft"}
            </text>
          </g>
        </>
      ) : (
        <path
          className="barred"
          d={`M${goal.x + size / 2 - 0.25} ${goal.y + size / 2 - 0.25}l.5 .5m0 -.5l-.5 .5`}
        />
      )}
    </g>
  );
}

export { type Area } from "../../packages/domain/area";
export const areas: Record<AreaShape, string> = {
  Sfera: "Scegli il centro della sfera.",
  Cilindro: "Scegli il centro della base del cilindro.",
  Cubo: "Scegli l’origine sulla faccia del cubo, poi la direzione.",
  Cono: "Scegli il vertice del cono, poi la direzione.",
  Linea: "Scegli il punto di partenza della linea, poi la direzione.",
  Emanazione:
    "Scegli la pedina della creatura o dell’oggetto da cui parte l’area.",
};

/** Steps between two squares: a diagonal counts as one. */
export const distance = (a: Cell, b: Cell) =>
  Math.round(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)));
/** The straight parts of a measure, one after the other. */
export function legs({
  from,
  via = [],
  to,
}: Pick<Sketch, "from" | "via" | "to">) {
  const points = to ? [from, ...via, to] : [from];
  return points.slice(1).map((point, i) => [points[i], point] as const);
}
/** How long a measure is, all its parts together, in squares. */
export const extent = (sketch: Pick<Sketch, "from" | "via" | "to">) =>
  legs(sketch).reduce((sum, [a, b]) => sum + distance(a, b), 0);

/** The points a measure passes through: where it turns, at most this many. */
const turns = 30;
/** The last point is there twice: the measure is over. */
export const isOver = (points: Cell[]) => {
  const [a, b] = points.slice(-2);
  return points.length > 2 && a.x === b.x && a.y === b.y;
};
/** A press goes on with the line. On its last point it ends it, then another begins. */
export function lengthen(points: Cell[], cell: Cell): Cell[] {
  const last = points.at(-1);
  if (!last || isOver(points)) return [cell];
  if (last.x === cell.x && last.y === cell.y)
    return points.length > 1 ? [...points, last] : points;
  return points.length > turns ? [...points, last] : [...points, cell];
}

/** True near the outline of a drawing or the point it starts from, in squares. */
export function onOutline(sketch: Sketch, at: Cell, near = 0.3): boolean {
  const { shape, length, from, to, via, sourceSize = 1 } = sketch;
  if (shape === "Misura" && via?.length)
    return legs(sketch).some(([from, to]) =>
      onOutline({ shape, length, from, to }, at, near),
    );
  if (Math.hypot(at.x - from.x, at.y - from.y) <= near) return true;
  if (shape !== "Misura" && circular(shape))
    return Math.abs(Math.hypot(at.x - from.x, at.y - from.y) - length) <= near;
  if (shape === "Emanazione") {
    const dx = Math.max(from.x - at.x, 0, at.x - from.x - sourceSize);
    const dy = Math.max(from.y - at.y, 0, at.y - from.y - sourceSize);
    return Math.abs(Math.hypot(dx, dy) - length) <= near;
  }
  const corners =
    shape === "Misura"
      ? to
        ? [from, to]
        : []
      : areaPolygon({ ...sketch, shape });
  return corners.some((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const share = Math.min(
      1,
      Math.max(
        0,
        ((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    return Math.hypot(at.x - a.x - share * dx, at.y - a.y - share * dy) <= near;
  });
}

export const feet = (squares: number) =>
  (squares === 1 ? "1 casella" : squares + " caselle") +
  " · " +
  squares * 5 +
  " ft";
/** What someone has drawn on the map: an area, or a distance. */
export function Drawn({
  sketch,
  step,
  who,
  fixed,
}: {
  sketch: Sketch;
  step: number;
  who?: string;
  fixed?: boolean;
}) {
  const { shape, from, to } = sketch;
  const parts = shape === "Misura" ? legs(sketch) : [];
  const long = extent({ ...sketch, to: parts.length ? to : undefined });
  const bent = parts.length > 1;
  const words = [who, long > 0 && feet(long)].filter(Boolean);
  const at =
    shape === "Misura" && to
      ? // The total of a line that turns goes where the line has arrived.
        bent
        ? to
        : { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
      : from;
  return (
    <g
      className={"drawn" + (fixed ? " fixed" : "") + (who ? " theirs" : "")}
      pointerEvents="none"
    >
      {shape === "Misura" ? (
        <g className="ruler" transform={`scale(${step})`}>
          {parts.map(([a, b], i) => (
            <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          ))}
          {[from, ...parts.map(([, b]) => b)].map((point, i) => (
            <circle
              key={i}
              cx={point.x}
              cy={point.y}
              r={i && i < parts.length ? ".1" : ".14"}
            />
          ))}
        </g>
      ) : (
        <Template area={{ ...sketch, shape }} step={step} />
      )}
      {bent &&
        parts.map(([a, b], i) => {
          const part = distance(a, b);
          // On a single square there is no room beside the total.
          return (
            part > 1 && (
              <text
                key={i}
                className="leg"
                transform={`scale(${step}) translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + 0.12})`}
                textAnchor="middle"
                fontSize=".36"
              >
                {part * 5} ft
              </text>
            )
          );
        })}
      {words.length > 0 && (
        <text
          transform={`scale(${step}) translate(${at.x} ${at.y - 0.35})`}
          textAnchor="middle"
          fontSize=".5"
        >
          {words.join(" · ")}
        </text>
      )}
    </g>
  );
}

export function Template({
  area,
  step,
  cells,
}: {
  area: Area;
  step: number;
  cells?: Cell[];
}) {
  const { shape, length, from, sourceSize = 1 } = area;
  const outline = areaPolygon(area);
  return (
    <g className="area" pointerEvents="none" transform={`scale(${step})`}>
      {cells && (
        <path
          className="affected-cells"
          d={cells.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join("")}
        />
      )}
      {circular(shape) ? (
        <circle cx={from.x} cy={from.y} r={length} />
      ) : shape === "Emanazione" ? (
        <rect
          x={from.x - length}
          y={from.y - length}
          width={sourceSize + 2 * length}
          height={sourceSize + 2 * length}
          rx={length}
        />
      ) : (
        outline.length > 0 && (
          <polygon points={outline.map(({ x, y }) => `${x},${y}`).join(" ")} />
        )
      )}
      {shape === "Emanazione" ? (
        <rect
          className={includesOrigin(area) ? "origin" : "excluded-origin"}
          x={from.x}
          y={from.y}
          width={sourceSize}
          height={sourceSize}
        />
      ) : (
        <circle
          className={includesOrigin(area) ? "origin" : "excluded-origin"}
          cx={from.x}
          cy={from.y}
          r=".12"
        />
      )}
    </g>
  );
}
