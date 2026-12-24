import { useEffect, useRef, useState } from "react";
import { calm } from "./graphics";
import type { Plan } from "./editor";

type Cell = { x: number; y: number };
export type Piece = {
  id: string;
  label: string;
  hp: string | null;
  position: { x: number; y: number; shared: boolean } | null;
};
type Float = {
  id: string;
  piece: string;
  amount: number;
  x: number;
  y: number;
};

const hinged = (edge: Plan["edges"][number]) =>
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
              x: p.position.x,
              y: p.position.y,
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

export function Walls({
  plan,
  opened,
  onDoor,
}: {
  plan: Plan;
  opened: number[];
  onDoor?: (index: number) => void;
}) {
  return (
    <>
      {plan.edges.map((e, i) => {
        const open = opened.includes(i);
        return (
          <line
            key={i}
            className={hinged(e) ? "door-leaf" : undefined}
            x1={e.a.x}
            y1={e.a.y}
            x2={e.b.x}
            y2={e.b.y}
            stroke={
              e.kind === "wall"
                ? "#eee3c9"
                : e.kind === "light"
                  ? "#ffe262"
                  : "#8a5a33"
            }
            strokeWidth={
              hinged(e)
                ? Math.max(e.width, 0.16) * plan.step
                : e.width * plan.step
            }
            style={
              hinged(e)
                ? {
                    transformOrigin: `${e.a.x}px ${e.a.y}px`,
                    transform: `rotate(${open ? -82 : 0}deg)`,
                  }
                : undefined
            }
          />
        );
      })}
      {plan.edges.map(
        (e, i) =>
          hinged(e) && (
            <g
              key={i}
              className={
                "door-ring" +
                (opened.includes(i) ? " open" : "") +
                (onDoor ? " active" : "")
              }
              transform={`translate(${(e.a.x + e.b.x) / 2} ${(e.a.y + e.b.y) / 2}) scale(${plan.step})`}
              onPointerDown={(event) => onDoor && event.stopPropagation()}
              onClick={(event) => {
                if (!onDoor) return;
                event.stopPropagation();
                onDoor(i);
              }}
            >
              <circle r=".32" />
              <text textAnchor="middle" y=".11" fontSize=".32">
                {i + 1}
              </text>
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
                    transform: `translate(${(p.position.x + 0.5) * step}px, ${(p.position.y + 0.5) * step}px) scale(${step * (p.id === current ? 7 : 3.4)})`,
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

export function Pawn({
  piece,
  step,
  selected,
  current,
  pointed,
  held,
  hurt,
}: {
  piece: Piece;
  step: number;
  selected: boolean;
  current: boolean;
  pointed: boolean;
  held?: Cell | null;
  hurt?: number;
}) {
  const at = piece.position!;
  const x = held ? held.x : (at.x + 0.5) * step,
    y = held ? held.y : (at.y + 0.5) * step;
  return (
    <g
      className={
        "pawn-piece" +
        (held ? " held" : "") +
        (selected ? " selected" : "") +
        (current ? " current" : "") +
        (pointed ? " pointed" : "")
      }
      style={{ transform: `translate(${x}px, ${y}px) scale(${step})` }}
    >
      <title>{piece.label}</title>
      {current && (
        <g className="turn-mark">
          <path d="M0 -.72 .72 0 0 .72 -.72 0Z" />
        </g>
      )}
      <ellipse className="foot" cy=".1" rx=".46" ry=".44" />
      <g key={at.x + ":" + at.y} className="hop">
        <g className={hurt ? (hurt < 0 ? "struck" : "healed") : undefined}>
          <circle className="coin" r=".43" />
          <circle className="rim" r=".35" />
          <text textAnchor="middle" y=".15" fontSize=".46">
            {piece.label.slice(0, 1)}
          </text>
        </g>
      </g>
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
      transform={`translate(${(f.x + 0.5) * step} ${(f.y + 0.1) * step}) scale(${step})`}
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
}: {
  start: Cell;
  steps: Cell[];
  goal: Cell;
  step: number;
}) {
  const all = [start, ...steps];
  return (
    <g
      className="trail-steps"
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
                  transform={`translate(${to.x + 0.5} ${to.y + 0.5}) rotate(${angle})`}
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
            width=".88"
            height=".88"
            rx=".08"
          />
          <g transform={`translate(${goal.x + 0.5} ${goal.y - 0.3})`}>
            <rect
              className="count"
              x="-1"
              y="-.36"
              width="2"
              height=".6"
              rx=".3"
            />
            <text textAnchor="middle" y=".1" fontSize=".42">
              {steps.length === 1 ? "1 casella" : steps.length + " caselle"}
            </text>
          </g>
        </>
      ) : (
        <path
          className="barred"
          d={`M${goal.x + 0.25} ${goal.y + 0.25}l.5 .5m0 -.5l-.5 .5`}
        />
      )}
    </g>
  );
}
