import type { ButtonHTMLAttributes } from "react";

/** One stroke, on a square of 24 points. */
const drawings = {
  back: "M14 5l-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  next: "M9 5l7 7-7 7",
  refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  check: "M5 12.500l4.500 4.500L19 7",

  chat: "M4 5h16v11H10l-5 4v-4H4ZM8 9h8M8 12h5",
  sheet: "M6 3h9l4 4v14H6ZM15 3v4h4M9 12h7M9 16h7M9 8h3",
  detach: "M13 4h7v7M20 4l-9 9M9 5H4v15h15v-5",
  pawn: "M12 3a3.500 3.500 0 1 1 0 7a3.500 3.500 0 0 1 0-7ZM9 10h6M10 10c0 4-1 6-3 8h10c-2-2-3-4-3-8M5 21h14",
  scene: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14",
  loot: "M9 4h6l-1.500 4h-3ZM10.500 8C6 10 4 14 4 17c0 2.500 2 4 8 4s8-1.500 8-4c0-3-2-7-6.500-9M12 12v5M10 14.500h4",
  journal: "M5 21C6 12 11 5 20 3c0 8-5 13-12 13M5 21l8-10",
  books:
    "M4 5c3-1.500 6-1 8 1 2-2 5-2.500 8-1v14c-3-1.500-6-1-8 1-2-2-5-2.500-8-1ZM12 6v14",
  session:
    "M6 3h12M6 21h12M7 3c0 5 3 6 5 9-2 3-5 4-5 9M17 3c0 5-3 6-5 9 2 3 5 4 5 9",

  select: "M5 3l14 10-7 1-3 7Z",
  pan: "M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4",
  measure: "M2 16L16 2l6 6L8 22ZM6 12l3 3m1-7 3 3m1-7 3 3",
  area: "M12 3 22 20H2ZM12 3v3",
  ping: "M12 21s7-7 7-12A7 7 0 0 0 5 9c0 5 7 12 7 12ZM12 6.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5",
  fog: "M6 13a4 4 0 1 1 1-7.900A5.500 5.500 0 0 1 17.500 7 3.500 3.500 0 0 1 18 13ZM4 17h13M8 21h12",
  layers: "M12 3l9 5-9 5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5",
  roof: "M2 13 12 4l10 9M6 10v10h12V10",
  text: "M5 8V5h14v3M12 5v14M9 19h6",
  image: "M4 5h16v14H4ZM4 16l5-5 4 4 3-3 4 4M15.500 8.500h.01",
  grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  down: "M5 9l7 7 7-7",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",

  circle: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 12h8",
  cube: "M5 5h14v14H5ZM12 12h.01",
  cone: "M4 12 19 5v14Z",
  line: "M4 17 17 4l3 3L7 20Z",

  blast:
    "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  target: "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v5M12 17v5M2 12h5M17 12h5",
  attack: "M20 4 9 15M20 4h-4M20 4v4M6 12l6 6M8.500 15.500 4 20",
  swords:
    "M4 4l13 13M4 4h3M4 4v3M20 4 7 17M20 4h-3M20 4v3M14.500 19.500l5-5M9.500 19.500l-5-5M17.500 17.500l3 3M6.500 17.500l-3 3",
  hurt: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11ZM9 14h6",
  heal: "M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20ZM12 10v5M9.500 12.500h5",
  shield: "M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6ZM12 9v6M9 12h6",
  write: "M4 20l1-5L16 4l4 4L9 19ZM14 6l4 4",
  condition:
    "M12 12a1.500 1.500 0 0 1 3 0c0 3-6 3.500-6 0 0-5 9-5.500 9 .5 0 7-12.500 7-12.500-.5C5.500 6 10 3 14 3.500",
  eye: "M2 12c5-7.500 15-7.500 20 0-5 7.500-15 7.500-20 0ZM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  unseen:
    "M2 12c5-7.500 15-7.500 20 0-5 7.500-15 7.500-20 0ZM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M4 20 20 4",
  ghost:
    "M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2ZM9.500 11h.01M14.500 11h.01",
  skull:
    "M7 17c-3-1.500-4-4-4-6.500a9 8 0 0 1 18 0c0 2.500-1 5-4 6.500v4H7ZM8.500 11h.01M15.500 11h.01M12 14v1M10.500 21v-2M13.500 21v-2",
  d20: "M12 2l9 5v10l-9 5-9-5V7ZM12 7l6 9H6ZM12 2v5M21 7l-9 0L3 7M18 16l3 1M6 16l-3 1M6 16l6 6 6-6",
  walk: "M7 4c2 0 2.500 2 2 4.500S7.500 12 6 11.500 4 4 7 4ZM5.500 14l3 .5c.5 3-3.500 3-3 -.5ZM17 9c2.500 0 2 7 .5 7.500s-3-1-3-3.500S15 9 17 9ZM15 19l3-.5c.5 3.500-3 3.500-3 .5Z",
  put: "M12 3v11M8 10l4 4 4-4M4 16c0 6 16 6 16 0",
  leave: "M12 14V3M8 7l4-4 4 4M4 16c0 6 16 6 16 0",
  manage: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4v6M8 14v6",
  pin: "M9 3h6l-1 7 4 4H6l4-4ZM12 14v7",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14M10.500 11v6M13.500 11v6",
  up: "M12 20V5M6 11l6-6 6 6",
  later: "M12 4v15M6 13l6 6 6-6",
  undo: "M4 9h10a5.500 5.500 0 0 1 0 11h-4M8 5 4 9l4 4",
  redo: "M20 9H10a5.500 5.500 0 0 0 0 11h4M16 5l4 4-4 4",
  copy: "M8 8h12v12H8ZM16 8V4H4v12h4",
  group:
    "M8 5a3 3 0 1 0 0 6a3 3 0 1 0 0-6M2.500 20c0-8 11-8 11 0ZM16 6a2.500 2.500 0 1 1 0 5M16.500 14c3 0 5 2 5 6h-4",
  order: "M4 6h9M4 12h9M4 18h9M18 19V5M15 8l3-3 3 3",

  turn: "M5 5l8 7-8 7ZM18 5v14",
  previous: "M19 5l-8 7 8 7ZM6 5v14",
  flag: "M5 21V4M5 5c5-3 8 3 14 0v9c-6 3-9-3-14 0",
  erase: "M9 20 3 14 14 3l7 7L11 20ZM8 9l7 7M11 20h10",
  play: "M7 4l13 8-13 8Z",
  pause: "M8 5v14M16 5v14",
  camp: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 2 1.500 2 2 2 1-3 0-5 1-8ZM5 21l14-2M5 19l14 2",
  moon: "M19.500 15A8.500 8.500 0 1 1 9 4.500 7 7 0 0 0 19.500 15ZM17 3v4M15 5h4",

  better: "M6 12l6-6 6 6M6 19l6-6 6 6",
  worse: "M6 5l6 6 6-6M6 12l6 6 6-6",
  lock: "M5 11h14v10H5ZM8 11V8a4 4 0 0 1 8 0v3M12 15v2",
  send: "M3 11 21 3l-6 18-4-8ZM11 13 21 3",
  take: "M4 12v5c0 3 2 4 5 4h5c3 0 6-4 6-7M8 12V6a1.500 1.500 0 0 1 3 0v5M11 6V4.500a1.500 1.500 0 0 1 3 0V11M14 6.500a1.500 1.500 0 0 1 3 0V12M17 9a1.500 1.500 0 0 1 3 0v5M8 13l-2-2a1.500 1.500 0 0 0-2 2",
  coins:
    "M8 4a5 2.500 0 1 0 0 5a5 2.500 0 1 0 0-5M3 6.500v5c0 1.500 2 2.500 5 2.500M13 6.500V9M15 11a5 2.500 0 1 0 0 5a5 2.500 0 1 0 0-5M10 13.500v5c0 3 10 3 10 0v-5",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5",
  torch:
    "M12 2c3 3 4 5 4 7a4 4 0 0 1-8 0c0-2 1.500-4 4-7ZM8.500 15h7M10 15l1 7h2l1-7",
  dark: "M4 4h16v16H4ZM4 12 12 4M4 20 20 4M12 20l8-8",
  door: "M6 21V3h12v18M4 21h16M14.500 12h.01",
  opened: "M6 21V3h12v18M4 21h16M6 3l8 3v12l-8 3M11.500 12h.01",

  pen: "M6.500 16.500 10 9M12.500 8l4 5M5 17a2 2 0 1 0 0 4 2 2 0 1 0 0-4M11 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4M18 13a2 2 0 1 0 0 4 2 2 0 1 0 0-4",
  free: "M3 17c3-10 6-10 7-4s4 5 6-1 3-5 5-5",
  trace:
    "M5 17a2 2 0 1 0 0 4 2 2 0 1 0 0-4M19 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4M7 19h6a3.500 3.500 0 0 0 0-7h-3a3.500 3.500 0 0 1 0-7h7",
  room: "M3 3h11v11H3ZM16.500 9.500a6 6 0 1 1-7 7",
  square: "M4 5h16v14H4Z",
  round: "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16",
  double: "M3 21V4h18v17M12 4v17M9.500 13h.01M14.500 13h.01M2 21h20",
  secret:
    "M6 21V3h12v18M4 21h16M10 9a2 2 0 1 1 2.800 1.800c-.6.4-.8.9-.8 1.700M12 15.500h.01",
  window: "M5 3h14v18H5ZM12 3v18M5 12h14",
  wall: "M3 5h18v14H3ZM3 9.700h18M3 14.300h18M9 5v4.700M15 9.700v4.600M9 14.300V19",
  obstacle: "M3 11h18v8H3ZM3 15h18M9 11v4M15 11v4M12 15v4M8 7l4-3 4 3",
  arrow: "M4 20 20 4M10 4h10v10",
  wand: "M4 20 15 9M13 7l4 4M18 2.500v4M16 4.500h4M20 12v3M18.500 13.500h3M9 3v3M7.500 4.500h3",
  zone: "M4 8V4h4M11 4h2M16 4h4v4M20 11v2M20 16v4h-4M13 20h-2M8 20H4v-4M4 13v-2",
  drop: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11ZM9 15a3 3 0 0 0 3 3",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  split: "M12 3v18M3 12h5M16 12h5M6 9l-3 3 3 3M18 9l3 3-3 3",
  unite: "M12 3v18M2 12h7M22 12h-7M6 9l3 3-3 3M18 9l-3 3 3 3",
  level: "M4 4v16h16ZM8 13.500V16h2.500",
  gap: "M2 12h7M22 12h-7M6 8.500 9.500 12 6 15.500M18 8.500 14.500 12l3.500 3.500",
  chain:
    "M9 15l6-6M10 6l2-2a4.200 4.200 0 0 1 6 6l-2 2M14 18l-2 2a4.200 4.200 0 0 1-6-6l2-2",
  safe: "M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6ZM8.500 12l2.500 2.500 4.500-5",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700M12 16.500h.01",
  solid: "M12 3l8 4.500v9L12 21l-8-4.500v-9ZM4 7.500l8 4.500 8-4.500M12 12v9",
  save: "M4 4h13l3 3v13H4ZM8 4v5h7V4M7 20v-7h10v7",
  past: "M4 12a8 8 0 1 0 2.500-5.800M4 4v5h5M12 8v4l3 2",
  import: "M12 3v11M8 10l4 4 4-4M4 15v5h16v-5",
} as const;
export type IconName = keyof typeof drawings;

export const drawing = (name: IconName) => drawings[name];

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={drawings[name]} />
    </svg>
  );
}

/** A button without words: its name is read aloud and shown when pointed. */
export function IconButton({
  icon,
  label,
  tip,
  shortcut,
  badge,
  className = "",
  ...rest
}: {
  icon: IconName;
  label: string;
  /** What appears next to it, when the name alone says too little. */
  tip?: string;
  shortcut?: string;
  badge?: number;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={("icon-button " + className).trim()}
      aria-label={label}
      aria-keyshortcuts={shortcut?.replace("Ctrl", "Control")}
      data-tip={(tip ?? label) + (shortcut ? "  ·  " + shortcut : "")}
    >
      <Icon name={icon} />
      {!!badge && (
        <span className="badge" aria-hidden="true">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}
