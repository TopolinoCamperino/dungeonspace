import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { calm } from "./graphics";
import "./home.css";

export const sections = [
  "Personaggi",
  "Campagne",
  "Mappe",
  "Compendio",
] as const;
export type Section = (typeof sections)[number];

/** Four names and a hanging lantern, which lights the chosen one. */
export function Selector({
  at,
  go,
}: {
  at: Section;
  go: (to: Section) => void;
}) {
  const place = sections.indexOf(at);
  const lamp = useRef<SVGSVGElement>(null);
  const was = useRef(place);
  // The lantern swings against the way it travels, then comes to rest.
  useLayoutEffect(() => {
    const by = Math.sign(place - was.current);
    was.current = place;
    if (!by || calm()) return;
    lamp.current?.animate(
      [0, 24, -14, 8, -4, 0].map((angle) => ({
        transform: `rotate(${angle * by}deg)`,
      })),
      { duration: 1500, easing: "ease-in-out" },
    );
  }, [place]);
  function move(event: KeyboardEvent<HTMLElement>) {
    const to = {
      ArrowRight: Math.min(sections.length - 1, place + 1),
      ArrowLeft: Math.max(0, place - 1),
      Home: 0,
      End: sections.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(sections[to]);
    event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[to].focus();
  }
  return (
    <div
      className="selector"
      role="tablist"
      aria-label="Sezioni"
      onKeyDown={move}
    >
      <span
        className="lamp"
        aria-hidden="true"
        style={{ transform: `translateX(${place * 100}%)` }}
      >
        <svg ref={lamp} viewBox="0 0 40 48">
          <path d="M20-20V10" />
          <path d="M13 17q0-7 7-7t7 7M11 17h18l-2 4H13ZM13 21h14l2 18H11ZM10 39h20v4H10Z" />
          <path className="flame" d="M20 24q6 7 3 11q-3 3-6 0q-3-4 3-11Z" />
        </svg>
      </span>
      {sections.map((name) => (
        <button
          key={name}
          role="tab"
          id={"voce-" + name}
          aria-selected={name === at}
          aria-controls={"stanza-" + name}
          tabIndex={name === at ? 0 : -1}
          onClick={() => go(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** Four rooms side by side: the view slides along the wall between them. */
export function Rooms({
  at,
  rooms,
}: {
  at: Section;
  rooms: Record<Section, ReactNode>;
}) {
  const panels = useRef(new Map<Section, HTMLElement>());
  const was = useRef(at);
  // A room is furnished the first time it is entered, then stays as it was.
  const [seen, see] = useState<Section[]>([at]);
  if (!seen.includes(at)) see([...seen, at]);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = at;
    if (from === at || calm()) return;
    const side = Math.sign(sections.indexOf(at) - sections.indexOf(from)) * 100;
    const timing = { duration: 720, easing: "cubic-bezier(.45,.05,.2,1)" };
    for (const panel of panels.current.values())
      for (const running of panel.getAnimations()) running.cancel();
    const old = panels.current.get(from)!;
    panels.current
      .get(at)!
      .animate(
        [{ transform: `translateX(${side}vw)` }, { transform: "none" }],
        timing,
      );
    old.classList.add("going");
    const leaving = old.animate(
      [{ transform: "none" }, { transform: `translateX(${-side}vw)` }],
      timing,
    );
    leaving.onfinish = leaving.oncancel = () => old.classList.remove("going");
  }, [at]);
  return (
    <div className="rooms">
      {sections.map((name) => (
        <div
          key={name}
          ref={(panel) => {
            if (!panel) return;
            panels.current.set(name, panel);
            return () => void panels.current.delete(name);
          }}
          id={"stanza-" + name}
          role="tabpanel"
          aria-labelledby={"voce-" + name}
          className={name === at ? "room" : "room away"}
          inert={name !== at}
        >
          {seen.includes(name) && rooms[name]}
        </div>
      ))}
    </div>
  );
}
