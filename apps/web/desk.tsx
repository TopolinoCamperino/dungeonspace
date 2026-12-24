import { useRef, type MouseEvent, type ReactNode } from "react";
import { calm } from "./graphics";
import "./desk.css";

/** Moves everything on the desk from where it was to where it is now. */
export function rearrange(desk: HTMLElement, change: () => void) {
  if (calm()) return change();
  const things = [...desk.children] as HTMLElement[];
  const before = things.map((thing) => thing.getBoundingClientRect());
  change();
  things.forEach((thing, i) => {
    const from = before[i],
      to = thing.getBoundingClientRect();
    if (!from.width || !to.width) return;
    for (const old of thing.getAnimations())
      if (old.id === "move") old.cancel();
    if (thing instanceof HTMLDetailsElement && thing.open) {
      // The chapter unfolds from the object that was picked up.
      thing.animate(
        [
          { opacity: 0, transform: "translateY(26px) scale(.985)" },
          { opacity: 1, transform: "none" },
        ],
        { id: "move", duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
      thing.querySelector(":scope > summary .relic")?.animate(
        [
          {
            transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(1.5) rotate(-9deg)`,
          },
          { transform: "none" },
        ],
        { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
      return;
    }
    const x = from.left - to.left,
      y = from.top - to.top;
    if (x || y)
      thing.animate(
        [
          {
            transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})`,
            transformOrigin: "0 0",
          },
          { transform: "none", transformOrigin: "0 0" },
        ],
        {
          id: "move",
          duration: 460 + i * 22,
          easing: "cubic-bezier(.25,.8,.2,1)",
        },
      );
  });
}

/** Opens one chapter and puts the others back on the desk. */
export function pick(chapter: HTMLDetailsElement, open: boolean) {
  const desk = chapter.closest<HTMLElement>(".desk");
  if (!desk) {
    chapter.open = open;
    return;
  }
  rearrange(desk, () => {
    for (const other of desk.querySelectorAll<HTMLDetailsElement>(
      ":scope > details[open]",
    ))
      if (other !== chapter) other.open = false;
    chapter.open = open;
  });
}

/** The campaign desk: each tool is an object to pick up. */
export function Desk({ children }: { children: ReactNode }) {
  const desk = useRef<HTMLDivElement>(null);
  function choose(event: MouseEvent) {
    const summary = (event.target as Element).closest("summary");
    const chapter = summary?.parentElement;
    if (
      !(chapter instanceof HTMLDetailsElement) ||
      chapter.parentElement !== desk.current
    )
      return;
    event.preventDefault();
    pick(chapter, !chapter.open);
    if (chapter.open && chapter.getBoundingClientRect().top < 0)
      chapter.scrollIntoView({ block: "start" });
  }
  return (
    <div
      ref={desk}
      className="campaign desk"
      onClick={choose}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty(
          "--x",
          event.clientX - box.left + "px",
        );
        event.currentTarget.style.setProperty(
          "--y",
          event.clientY - box.top + "px",
        );
      }}
    >
      {children}
    </div>
  );
}
