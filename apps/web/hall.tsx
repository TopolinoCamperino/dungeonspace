import {
  useEffect,
  useLayoutEffect,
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
  /** What its owner can change. False for everyone else. */
  settings: ReactNode[] | false;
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
  doors: given,
  busy,
  creating,
  onCreating,
  onOpen,
  onDelete,
  onCreate,
  onRedeem,
}: {
  doors: Door[];
  busy: boolean;
  creating: boolean;
  onCreating: (open: boolean) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onCreate: (name: string) => void;
  /** Null when the invitation is good and something else must be chosen. */
  onRedeem: (code: string) => Promise<boolean | null>;
}) {
  // Trading places keeps every other door where it was.
  const [order, arrange] = useState<string[]>([]);
  const rank = (id: string) => order.indexOf(id) + 1 || order.length + 1;
  const doors = order.length
    ? [...given].sort((a, b) => rank(a.id) - rank(b.id))
    : given;
  const [panel, turn] = useState<"settings" | "delete" | null>(null);
  const [typed, type] = useState("");
  const places = useRef(new Map<string, HTMLElement>());
  const before = useRef<{ id: string; rects: Map<string, DOMRect> } | null>(
    null,
  );
  function bring(id: string) {
    if (passing) return;
    before.current = {
      id,
      rects: new Map(
        [...places.current].map(([id, place]) => [
          id,
          place.getBoundingClientRect(),
        ]),
      ),
    };
    const ids = doors.map((door) => door.id);
    ids[ids.indexOf(id)] = ids[0];
    ids[0] = id;
    arrange(ids);
    turn(null);
    type("");
  }
  // The chosen door grows on the left while the other takes its place.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was) return;
    const chosen = places.current.get(was.id);
    chosen?.querySelector<HTMLElement>(".enter")?.focus({
      preventScroll: true,
    });
    if (!calm())
      for (const [id, place] of places.current) {
        const from = was.rects.get(id),
          to = place.getBoundingClientRect();
        if (!from || (from.left === to.left && from.top === to.top)) continue;
        place.querySelector(".door")?.animate(
          [
            {
              left: from.left - to.left + "px",
              top: from.top - to.top + "px",
              width: from.width + "px",
              height: from.height + "px",
            },
            {
              left: 0,
              top: 0,
              width: to.width + "px",
              height: to.height + "px",
            },
          ],
          { duration: 620, easing: "cubic-bezier(.3,.75,.2,1)" },
        );
      }
    chosen?.scrollIntoView({ block: "nearest" });
  }, [order]);
  const main = doors[0]?.id;
  useEffect(() => {
    turn(null);
    type("");
  }, [main]);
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
  function close() {
    const from = panel;
    turn(null);
    type("");
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(`.hall [data-panel="${from}"]`)
        ?.focus(),
    );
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
          <button disabled={busy}>Scegli i manuali</button>
        </form>
      )}
      {doors.length > 0 && (
        <div className="adventures">
          {doors.map((door, i) => (
            <article
              key={door.id}
              ref={(place) => {
                if (!place) return;
                places.current.set(door.id, place);
                return () => void places.current.delete(door.id);
              }}
              className={i ? "place" : "place main"}
              style={i ? place(i - 1 + shift) : undefined}
              onPointerEnter={() => approach(door.id)}
              onPointerLeave={() => approach(null)}
            >
              <div
                className={
                  "door" +
                  (i ? "" : " main") +
                  (!i && panel && door.settings ? " turned" : "") +
                  (passing === door.id ? " leaving" : "")
                }
              >
                <span className="arch" aria-hidden="true">
                  <View
                    place={door.place}
                    live={!i || near === door.id || passing === door.id}
                    flat
                  />
                </span>
                {i ? (
                  <button
                    className="words choose"
                    onFocus={() => approach(door.id)}
                    onBlur={() => approach(null)}
                    onClick={() => bring(door.id)}
                  >
                    <strong>{door.name}</strong>
                    <span>{door.role}</span>
                    {door.calendar}
                    <span className="hint" aria-hidden="true">
                      Scegli
                    </span>
                  </button>
                ) : panel && door.settings ? (
                  <div
                    key={panel}
                    className="words"
                    onKeyDown={(event) => {
                      if (event.key === "Escape") close();
                    }}
                  >
                    {panel === "delete" ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (typed.trim() === door.name) onDelete(door.id);
                        }}
                      >
                        <h2>Elimina la campagna</h2>
                        <p>
                          Scena, cronologia e inviti spariscono per tutti e non
                          si possono recuperare.
                        </p>
                        <label>
                          Scrivi «{door.name}» per confermare
                          <input
                            autoFocus
                            autoComplete="off"
                            value={typed}
                            onChange={(e) => type(e.target.value)}
                          />
                        </label>
                        <div className="acts">
                          <button
                            className="danger"
                            disabled={busy || typed.trim() !== door.name}
                          >
                            Elimina per sempre
                          </button>
                          <button type="button" onClick={close}>
                            Annulla
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <h2>Impostazioni</h2>
                        <p>
                          {door.settings.length
                            ? "Chi siede al tavolo di questa campagna."
                            : "Nessun altro siede ancora a questo tavolo. Apri la campagna per invitare qualcuno."}
                        </p>
                        <div className="members">{door.settings}</div>
                        <div className="acts">
                          <button autoFocus onClick={close}>
                            Torna alla porta
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div key="face" className="words">
                    <strong>{door.name}</strong>
                    <span>{door.role}</span>
                    {door.calendar}
                    <div className="acts">
                      <button className="enter" onClick={() => open(door.id)}>
                        Apri la campagna
                      </button>
                      {door.settings && (
                        <>
                          <button
                            data-panel="settings"
                            onClick={() => turn("settings")}
                          >
                            Impostazioni
                          </button>
                          <button
                            data-panel="delete"
                            onClick={() => turn("delete")}
                          >
                            Elimina
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </article>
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
          } else refuse(entered === false);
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
