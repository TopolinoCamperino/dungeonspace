import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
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

const PASSAGE = 700; // ms, as long as the light rising in hall.css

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

function show(id: string) {
  const field = document.getElementById(id);
  field?.focus({ preventScroll: true });
  field?.closest("form")?.scrollIntoView({ block: "nearest" });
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
        const { x, y } = ring(i + 1, signs.length + 2, 362);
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
    <svg viewBox="16 0 488 1100" aria-hidden="true">
      <path
        className="plan"
        d="M60 1100V396.4A400 400 0 0 1 260 50A400 400 0 0 1 460 396.4V1100"
      />
      {[16, 462].flatMap((x) =>
        Array.from({ length: 13 }, (_, i) => 398 + i * 54).map((y) => (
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
  const [near, approach] = useState<string | null>(null);
  const [passing, pass] = useState<string | null>(null);
  const [letters, spell] = useState(0);
  const [title, carve] = useState("");
  const [refused, refuse] = useState(false);

  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  function open(id: string) {
    if (passing) return;
    if (calm()) return onOpen(id);
    pass(id);
    timer.current = window.setTimeout(() => onOpen(id), PASSAGE);
  }
  // The first campaign fills the left side, the others go three to a row.
  function place(order: number): CSSProperties {
    return { "--col": 2 + (order % 3), "--i": order + 1 } as CSSProperties;
  }
  const small = Math.max(0, doors.length - 1);
  const shift = creating ? 1 : 0;
  function submit(event: FormEvent<HTMLFormElement>, name: string) {
    event.preventDefault();
    return String(new FormData(event.currentTarget).get(name)).trim();
  }
  function begin() {
    onCreating(!creating);
    carve("");
    if (!creating) requestAnimationFrame(() => show("nuova"));
  }

  return (
    <div className={"hall" + (passing ? " passing" : "")}>
      <div className="hall-title">
        <h1 id="campagne" tabIndex={-1}>
          Quale porta apri stanotte?
        </h1>
        <div>
          <button className="resume" aria-expanded={creating} onClick={begin}>
            Nuova campagna
          </button>
          <button onClick={() => show("codice")}>Unisciti con codice</button>
        </div>
      </div>
      {creating && (
        <form
          className="door slab built"
          style={place(0)}
          onSubmit={(event) => onCreate(submit(event, "title"))}
        >
          <Works laid={title.trim() ? title.trim().length + 2 : 0} />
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
        </form>
      )}
      {doors.length > 0 && (
        <div className="adventures">
          {doors.map((door, i) => (
            <button
              key={door.id}
              className={
                "door" +
                (i ? "" : " main") +
                (passing === door.id ? " leaving" : "")
              }
              style={i ? place(i - 1 + shift) : undefined}
              onPointerEnter={() => approach(door.id)}
              onPointerLeave={() => approach(null)}
              onFocus={() => approach(door.id)}
              onBlur={() => approach(null)}
              onClick={() => open(door.id)}
            >
              <span className="arch" aria-hidden="true">
                <View
                  place={door.place}
                  live={!i || near === door.id || passing === door.id}
                  flat
                />
              </span>
              <strong>{door.name}</strong>
              <span>{door.role}</span>
              {door.calendar}
              <span className="enter" aria-hidden="true">
                Apri la campagna
              </span>
            </button>
          ))}
        </div>
      )}
      <form
        className={"door slab" + (refused ? " refused" : "")}
        style={place(small + shift)}
        onAnimationEnd={(event) => {
          if (event.animationName === "refuse") refuse(false);
        }}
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
        <Runes lit={letters} />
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
      </form>
    </div>
  );
}
