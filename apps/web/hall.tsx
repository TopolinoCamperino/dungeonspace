import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { calm } from "./graphics";
import { View, type Place } from "./view";
import "./hall.css";

export type Door = {
  id: string;
  name: string;
  role: string;
  place: Place;
  calendar: ReactNode;
};

const PASSAGE = 1000; // ms, as long as the walk in hall.css

// Signs cut around the arch: each letter of the code lights one.
const signs = [
  "M0 8V-8L7-1",
  "M-5 8L0-8L5 8M-4 2H4",
  "M0 8V-8M-6-3L0 3L6-3",
  "M-5-8V8M-5-6L5 0L-5 5",
  "M0-8V8M-6 5L6-5",
  "M-5 8V-8L5 8V-8",
  "M-6-7L6 7M6-7L-6 7",
  "M0 8V-2L-6-8M0-2L6-8",
  "M-4 8V-8L5-3L-4 1L5 8",
];

/** The hall turns by itself; only on narrow screens must the page scroll. */
function show(field: HTMLElement | null) {
  field?.focus({ preventScroll: true });
  if (matchMedia("(max-width: 680px)").matches)
    field?.closest("form")?.scrollIntoView({ block: "center" });
}

function ring(step: number, count: number, radius: number) {
  // The two arcs of a pointed arch, from the left springer to the right one.
  const along = (step / (count - 1)) * 2;
  const left = along <= 1;
  const angle = (left ? along : 2 - along) * (Math.PI / 3);
  const x = (left ? 400 : 0) - Math.cos(angle) * radius * (left ? 1 : -1);
  return { x, y: 346.4 - Math.sin(angle) * radius, left, angle };
}

function Runes({ lit }: { lit: number }) {
  return (
    <svg className="runes" viewBox="0 0 400 346" aria-hidden="true">
      {signs.map((sign, i) => {
        const { x, y } = ring(i, signs.length, 362);
        return (
          <path
            key={sign}
            className={i < lit ? "on" : undefined}
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
            d={sign}
          />
        );
      })}
    </svg>
  );
}

const BLOCKS = 13;
/** An arch that builds itself, stone after stone, while its name is written. */
function Works({ laid }: { laid: number }) {
  const blocks = Array.from({ length: BLOCKS }, (_, i) => {
    const corners = [
      [i, 402],
      [i, 446],
      [i + 1, 446],
      [i + 1, 402],
    ].map(([step, radius]) => {
      const { x, y } = ring(step, BLOCKS + 1, radius);
      return (x + 60).toFixed(1) + " " + (y + 50).toFixed(1);
    });
    return "M" + corners.join("L") + "Z";
  });
  // Stones rise from both sides and the keystone closes the arch.
  const order = blocks.map((_, i) =>
    i <= BLOCKS / 2 ? i * 2 : (BLOCKS - 1 - i) * 2 + 1,
  );
  return (
    <svg viewBox="0 0 520 670" aria-hidden="true">
      <path
        className="plan"
        d="M60 668V396.4A400 400 0 0 1 260 50A400 400 0 0 1 460 396.4V668"
      />
      {[16, 462].flatMap((x) =>
        [398, 452, 506, 560, 614].map((y) => (
          <path
            key={x + "-" + y}
            className="block on"
            d={`M${x} ${y}h42v52h-42Z`}
          />
        )),
      )}
      {blocks.map((d, i) => (
        <path
          key={i}
          className={order[i] < laid ? "block on" : "block"}
          d={d}
        />
      ))}
    </svg>
  );
}

export function Hall({
  doors,
  busy,
  creating,
  onCreating,
  onOpen,
  onCreate,
  onRedeem,
}: {
  doors: Door[];
  busy: boolean;
  creating: boolean;
  onCreating: (open: boolean) => void;
  onOpen: (id: string) => void;
  onCreate: (name: string) => void;
  onRedeem: (code: string) => Promise<boolean>;
}) {
  const hall = useRef<HTMLDivElement>(null);
  // From left to right: the code, the campaigns, the arch still to build.
  const slab = 0,
    works = doors.length + 1,
    last = creating ? works : doors.length;
  const [front, face] = useState(Math.min(1, doors.length));
  const [passing, pass] = useState<string | null>(null);
  const [letters, spell] = useState(0);
  const [title, carve] = useState("");
  const [refused, refuse] = useState(false);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const [pull, drift] = useState(0);
  const facing = Math.min(front, last);
  const go = (to: number) => face(Math.max(0, Math.min(last, to)));

  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  function open(index: number) {
    if (passing) return;
    const { id } = doors[index - 1];
    if (calm()) return onOpen(id);
    const far = index !== facing;
    face(index);
    pass(far ? null : id);
    timer.current = window.setTimeout(
      () => {
        if (!far) return onOpen(id);
        pass(id);
        timer.current = window.setTimeout(() => onOpen(id), PASSAGE);
      },
      far ? 720 : PASSAGE,
    );
  }

  function place(index: number): CSSProperties {
    const d = index - facing - pull;
    return {
      "--d": d.toFixed(3),
      "--a": Math.abs(d).toFixed(3),
      "--seen": Math.abs(d) > 3.4 ? 0 : 1,
    } as CSSProperties;
  }
  function look(index: number, more = "") {
    return (
      "door" +
      (index === facing ? " facing" : "") +
      (passing && index === facing ? " leaving" : "") +
      more
    );
  }
  function press(event: PointerEvent) {
    if ((event.target as Element).closest("input, .hall-title, .hall-steps"))
      return;
    drag.current = { x: event.clientX, from: facing, moved: false };
  }
  function move(event: PointerEvent) {
    const box = hall.current!;
    box.style.setProperty(
      "--yaw",
      ((event.clientX / innerWidth) * 2 - 1).toFixed(3),
    );
    const start = drag.current;
    if (!start || !event.buttons) return;
    const by = start.x - event.clientX;
    if (Math.abs(by) > 8) start.moved = true;
    if (start.moved) {
      const room = by / 420;
      drift(
        Math.max(-0.35 - start.from, Math.min(last - start.from + 0.35, room)),
      );
    }
  }
  function release() {
    if (drag.current?.moved) {
      go(Math.round(facing + pull + Math.sign(pull) * 0.2));
      drift(0);
    } else drag.current = null;
  }
  function keys(event: KeyboardEvent) {
    if ((event.target as Element).matches("input")) return;
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const to = Math.max(0, Math.min(last, facing + by));
    go(to);
    const door = hall.current?.querySelector<HTMLElement>(
      `[data-place="${to}"]`,
    );
    (door?.querySelector("input") ?? door)?.focus({ preventScroll: true });
  }
  function submit(event: FormEvent<HTMLFormElement>, name: string) {
    event.preventDefault();
    return String(new FormData(event.currentTarget).get(name)).trim();
  }
  function begin() {
    onCreating(!creating);
    carve("");
    if (creating) return go(1);
    face(works);
    requestAnimationFrame(() => show(document.getElementById("nuova")));
  }

  return (
    <div
      ref={hall}
      className={
        "hall" +
        (passing ? " passing" : "") +
        (drag.current?.moved && pull ? " dragging" : "")
      }
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onKeyDown={keys}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        // The end of a pull is not a knock.
        if (drag.current?.moved) event.stopPropagation();
        drag.current = null;
      }}
    >
      <div className="hall-title">
        <h1 id="campagne" tabIndex={-1}>
          Quale porta apri stanotte?
        </h1>
        <div>
          <button className="resume" aria-expanded={creating} onClick={begin}>
            Nuova campagna
          </button>
          <button
            onClick={() => {
              go(slab);
              show(document.getElementById("codice"));
            }}
          >
            Unisciti con codice
          </button>
        </div>
      </div>
      <div className="nave">
        <div className="walk">
          {doors.length > 0 && (
            <div className="adventures">
              {doors.map((door, i) => (
                <button
                  key={door.id}
                  data-place={i + 1}
                  className={look(i + 1)}
                  style={place(i + 1)}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible"))
                      go(i + 1);
                  }}
                  onClick={() => open(i + 1)}
                >
                  <span className="arch" aria-hidden="true">
                    <View place={door.place} live={i + 1 === facing} />
                  </span>
                  <span className="leaf" aria-hidden="true" />
                  <span className="leaf right" aria-hidden="true" />
                  <span className="stones" aria-hidden="true" />
                  <span className="words">
                    <strong>{door.name}</strong>
                    <span>{door.role}</span>
                    {door.calendar}
                    <span className="enter" aria-hidden="true">
                      Apri la campagna
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <form
            data-place={slab}
            className={look(slab, " slab" + (refused ? " refused" : ""))}
            style={place(slab)}
            onFocus={() => go(slab)}
            onAnimationEnd={() => refuse(false)}
            onClick={() => go(slab)}
            onSubmit={async (event) => {
              const form = event.currentTarget;
              const code = submit(event, "code");
              if (!code) return;
              const entered = await onRedeem(code);
              if (entered) {
                form.reset();
                spell(0);
              } else refuse(true);
            }}
          >
            <span className="arch" aria-hidden="true" />
            <span className="stones" aria-hidden="true" />
            <Runes lit={letters} />
            <div className="words">
              <h2>Hai un codice?</h2>
              <p>È monouso e vale per questo account.</p>
              <label>
                Codice di invito
                <input
                  id="codice"
                  autoComplete="off"
                  name="code"
                  required
                  onChange={(e) => spell(e.target.value.trim().length)}
                />
              </label>
              <button disabled={busy}>Accetta invito</button>
            </div>
          </form>
          {creating && (
            <form
              data-place={works}
              className={look(works, " slab built")}
              style={place(works)}
              onFocus={() => go(works)}
              onSubmit={(event) => onCreate(submit(event, "title"))}
            >
              <span className="arch" aria-hidden="true" />
              <span className="stones" aria-hidden="true">
                <Works laid={title.trim() ? title.trim().length + 2 : 0} />
              </span>
              <div className="words">
                <h2>Crea una campagna</h2>
                <p>Sarai il master e potrai invitare i giocatori.</p>
                <label>
                  Nome della campagna
                  <input
                    name="title"
                    id="nuova"
                    autoComplete="off"
                    required
                    maxLength={120}
                    onChange={(e) => carve(e.target.value)}
                  />
                </label>
                <button disabled={busy}>Crea campagna</button>
              </div>
            </form>
          )}
        </div>
        <div className="hall-steps">
          <button
            type="button"
            aria-label="Porta precedente"
            disabled={facing === 0}
            onClick={() => go(facing - 1)}
          >
            ‹
          </button>
          {Array.from({ length: last + 1 }, (_, i) => (
            <i key={i} className={i === facing ? "on" : undefined} />
          ))}
          <button
            type="button"
            aria-label="Porta successiva"
            disabled={facing === last}
            onClick={() => go(facing + 1)}
          >
            ›
          </button>
        </div>
      </div>
    </div>
  );
}
