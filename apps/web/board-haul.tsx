import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as Press,
} from "react";
import type { Cell } from "./board-map";
import { Coin } from "./board-turns";

/** Pieces pulled from the panel, that reach the table only when let go on it. */
export type Load = {
  label: string;
  art?: string | null;
  face?: string;
  count?: number;
  /** In squares. The manual may take a moment to tell it. */
  size?: number | Promise<number>;
  /** Gives the pieces to put on the map, none when something went wrong. */
  bring: () => string[] | Promise<string[]>;
};
export type Lift = (event: Press<HTMLElement>, load: Load) => void;

/** From here a finger pulls a piece. Elsewhere it scrolls the list. */
const grips = ".counter, .catalog-token, .icon-button";

/** The cell that a piece of this size takes, its middle where the pointer is. */
export type Goal = (size: number) => Cell;

export function useHaul(
  goalAt: (event: { clientX: number; clientY: number }) => Goal | null,
  land: (load: Load, goal: Goal) => void,
) {
  const [load, set] = useState<Load | null>(null);
  const [cell, aim] = useState<Cell | null>(null);
  const [size, measure] = useState(1);
  const ghost = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const stop = useRef<(() => void) | null>(null);
  const latest = useRef({ goalAt, land });
  latest.current = { goalAt, land };
  useEffect(() => () => stop.current?.(), []);

  const follow = useCallback((node: HTMLDivElement | null) => {
    ghost.current = node;
    if (node) node.style.translate = `${at.current.x}px ${at.current.y}px`;
  }, []);

  const lift = useCallback<Lift>((event, load) => {
    // A button inside a row has already answered.
    if (stop.current || event.button || event.ctrlKey) return;
    const touch = event.pointerType === "touch";
    if (touch && !(event.target as Element).closest(grips)) return;
    const { pointerId, clientX, clientY } = event;
    const listening = new AbortController();
    const { signal } = listening;
    let moved = false;
    let size = typeof load.size === "number" ? load.size : 1;
    let goal: Goal | null = null;
    const look = () => {
      const next = goal && goal(size);
      aim((old) => (old?.x === next?.x && old?.y === next?.y ? old : next));
    };
    const end = () => {
      listening.abort();
      stop.current = null;
      set(null);
      aim(null);
    };
    stop.current = end;
    const on = <K extends keyof WindowEventMap>(
      name: K,
      run: (event: WindowEventMap[K]) => void,
    ) => addEventListener(name, run, { signal, capture: true });
    on("pointermove", (e) => {
      if (e.pointerId !== pointerId) return;
      if (!moved) {
        if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < 6) return;
        moved = true;
        set(load);
        measure(size);
        if (load.size instanceof Promise)
          void load.size.then((known) => {
            size = known;
            if (signal.aborted) return;
            measure(size);
            look();
          });
      }
      // Above the finger, that would cover the square.
      at.current = { x: e.clientX, y: e.clientY - (touch ? 44 : 0) };
      if (ghost.current)
        ghost.current.style.translate = `${at.current.x}px ${at.current.y}px`;
      goal = latest.current.goalAt(e);
      look();
    });
    on("pointerup", (e) => {
      if (e.pointerId !== pointerId) return;
      end();
      if (!moved) return;
      // Let go where it was taken, it is not a press on the button.
      const swallow = (click: Event) => {
        click.preventDefault();
        click.stopPropagation();
      };
      addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", swallow, true));
      goal = latest.current.goalAt(e);
      if (goal) latest.current.land(load, goal);
    });
    on("pointercancel", (e) => e.pointerId === pointerId && end());
    on("contextmenu", (e) => (touch || moved) && e.preventDefault());
    on("keydown", (e) => {
      if (!moved || e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      end();
    });
  }, []);
  return { load, cell, size, lift, follow };
}

/** What is being pulled, under the pointer. */
export function Ghost({
  load,
  follow,
}: {
  load: Load;
  follow: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div className="haul" ref={follow} aria-hidden="true">
      <Coin piece={load} face={load.face} />
      <span>
        {load.label}
        {(load.count ?? 1) > 1 && " ×" + load.count}
      </span>
    </div>
  );
}
