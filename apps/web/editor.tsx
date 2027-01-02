import type { SupabaseClient } from "@supabase/supabase-js";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  adopt,
  chain,
  closed,
  cut,
  dressed,
  inks,
  isLight,
  lamp,
  lookOf,
  mend,
  middle,
  most,
  mostMarks,
  near,
  opened,
  radius,
  regrid,
  shift,
  simpler,
  straightened,
  strokes,
  turned,
  unit,
  united,
  unseen,
  weld,
  type Draft,
  type Edge,
  type Line,
  type Look,
  type Point,
} from "../../packages/domain/plan-edit";
import { Ink } from "../../packages/domain/plan-magnet";
import { Icon, IconButton, type IconName } from "./board-icons";
import { Flyout, lines, Tips, type Item } from "./board-menu";
import { useDraft, type Saving } from "./editor-draft";
import {
  gapsOf,
  type Offered,
  type Pawn,
  type Shown,
  type Trial,
} from "./editor-paint";
import { Check, Guide, Measures, Past, Solid, Squares } from "./editor-panels";
import {
  Stage,
  type Chosen,
  type Magnets,
  type Options,
  type StageApi,
  type Tool,
} from "./editor-stage";
import { searchWalls, type Proposal } from "./find-walls";
import "./board.css";
import "./editor.css";

const looks: Record<Look, [string, string]> = {
  wall: ["Muro", "ferma passo e vista"],
  window: ["Finestra", "ferma il passo, non la vista"],
  obstacle: ["Muretto", "ferma il passo, non la vista"],
  door: ["Porta", "si apre al tavolo"],
  secret: ["Porta segreta", "i giocatori vedono un muro"],
};
const allLooks = Object.keys(looks) as Look[];
const tools: ([Tool, string, string, IconName] | null)[] = [
  ["select", "Scegli e sposta", "V", "select"],
  null,
  ["pen", "Muro a punti", "M", "pen"],
  ["free", "Muro a mano libera", "F", "free"],
  ["trace", "Segui il disegno", "S", "trace"],
  ["room", "Stanza", "R", "room"],
  ["door", "Porta o finestra", "P", "door"],
  ["light", "Luce", "L", "sun"],
  ["erase", "Gomma", "E", "erase"],
  null,
  ["mark", "Pennarello", "D", "write"],
  ["note", "Nota", "T", "text"],
  null,
  ["wand", "Automatismi", "A", "wand"],
];
const panels = {
  check: ["Controllo", "safe"],
  grid: ["Griglia", "grid"],
  measures: ["Misure e materiale", "manage"],
  past: ["Versioni e importazione", "past"],
  solid: ["Vista in 3D", "solid"],
  guide: ["Guida", "help"],
} as const;
type Panel = keyof typeof panels;
const states: Record<Saving, string> = {
  loading: "Caricamento…",
  failed: "Bozza non disponibile",
  saved: "Bozza salvata",
  waiting: "Modifiche al sicuro su questo dispositivo",
  saving: "Salvo…",
  offline: "Non salvata: resta su questo dispositivo",
  clash: "Un altro master ha cambiato la mappa",
};
const atTable: Partial<Record<Saving, string>> = {
  saved: "Aggiornata al tavolo",
  waiting: "Aggiorno il tavolo…",
  saving: "Aggiorno il tavolo…",
};
const said = (n: number) => (n === 1 ? "un tratto" : n + " tratti");

/** Only what the database keeps. */
const plain = ({ off: _off, was: _was, ...edge }: Offered): Edge => edge;

/** The largest side of the picture that the magnet looks at. */
const sharp = 2400;

const reaches = (squares: number) =>
  `Luce intensa fino a ${squares * 5} ft, fioca fino a ${squares * 10} ft`;

/** Where a master draws what a map means: walls, doors, lights and signs. */
export function Editor({
  cid,
  mid,
  title,
  db,
  src,
  live,
  bring,
  used,
  onAlign,
  onClose,
}: {
  /** The campaign at play, or nothing for the maps of the account. */
  cid: string | null;
  mid: string;
  title: string;
  db: SupabaseClient;
  src: string;
  /** At the table: part of its page, with the pieces where they are. */
  live?: { pieces: Pawn[] };
  /** At the table, before the players see the map: what puts it there. */
  bring?: () => Promise<string | undefined>;
  /** Some campaign already has pieces on this map. */
  used?: boolean;
  /** Opens the form that also moves the lines of the grid. */
  onAlign?: () => void;
  onClose: () => void;
}) {
  // Part of the page of the table, and not a window of its own.
  const inline = !!live || !!bring;
  const root = useRef<HTMLElement>(null),
    stage = useRef<StageApi>(null);
  const [picture, load] = useState<HTMLImageElement | null>();
  const measure = (step: number): Point | undefined =>
    picture
      ? {
          x: (picture.naturalWidth * unit) / step,
          y: (picture.naturalHeight * unit) / step,
        }
      : undefined;
  const desk = useDraft({ db, cid, mid, live: !!live, measure });
  const { draft, saving, revision } = desk;
  const size = measure(draft.step);
  const [ink, feel] = useState<Ink>();
  const [tool, hold] = useState<Tool>("select");
  const [options, adjust] = useState<Options>({
    look: "wall",
    shape: "square",
    door: "door",
    light: 6,
    rubber: 22,
    precision: 7,
    mark: "pen",
    ink: 0,
    all: false,
  });
  const set = (next: Partial<Options>) =>
    adjust((now) => ({ ...now, ...next }));
  const [magnets, attract] = useState<Magnets>({
    ink: true,
    walls: true,
    grid: false,
  });
  const [shown, reveal] = useState<Shown>({
    all: true,
    master: true,
    lights: true,
    walls: true,
    map: true,
    grid: false,
  });
  const [chosen, choose] = useState<Chosen>({ edges: [] });
  const [pen, draw] = useState<Point[]>();
  const [handed, keep] = useState<{ raw: Point[]; draft: Draft }>();
  const [panel, turn] = useState<Panel>();
  const [popup, pop] = useState<{
    x: number;
    y: number;
    list?: "layers" | "magnet";
    index?: number;
    at?: Point;
  }>();
  const [trial, play] = useState<Trial>();
  const [message, tell] = useState("");
  const [offer, propose] = useState<Offered[]>();
  const [clicks, press] = useState<Point[]>([]);
  const search = useRef<() => void>(undefined);
  const [since, began] = useState<number>();
  const found = useRef<Proposal>(undefined);

  useEffect(() => {
    const dialog = root.current;
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
    return () => search.current?.();
  }, []);
  useEffect(() => {
    const image = new Image();
    let active = true;
    image.src = src;
    image.decode().then(
      () => active && load(image),
      () => active && load(null),
    );
    return () => {
      active = false;
    };
  }, [src]);
  // The magnet needs the pixels at a known size: one square, sixty of them.
  useEffect(() => {
    if (!picture || saving === "loading") return;
    const timer = setTimeout(() => {
      const { x, y } = measure(draft.step)!;
      const scale = Math.min(1, sharp / Math.max(x, y));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(8, Math.round(x * scale));
      canvas.height = Math.max(8, Math.round(y * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      try {
        ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
        feel(
          new Ink(ctx.getImageData(0, 0, canvas.width, canvas.height), scale),
        );
      } catch {
        // Everything else works without the magnet of the drawing.
        feel(undefined);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [picture, draft.step, saving === "loading"]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => tell(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (desk.recovered)
      tell("Riprese le modifiche rimaste su questo dispositivo");
  }, [desk.recovered]);
  // A proposal belongs to the squares it was made with.
  useEffect(() => {
    found.current = undefined;
  }, [draft.step]);

  const ready = !!size && saving !== "loading" && saving !== "failed";
  const gaps = gapsOf(draft.edges);
  const { edges: picked, mark } = chosen;
  const sign = mark === undefined ? undefined : draft.marks[mark];

  function change(next: Partial<Draft>) {
    if (
      next.marks &&
      next.marks.length > Math.max(mostMarks, draft.marks.length)
    ) {
      tell("Una mappa porta al massimo " + mostMarks + " segni e note");
      return false;
    }
    if (!desk.change(next)) {
      tell(
        "Una mappa ha al massimo " +
          most.toLocaleString("it") +
          " tratti. Cancella quelli che non servono",
      );
      return false;
    }
    keep(undefined);
    return true;
  }
  const edit = (edges: Edge[], keepChosen = false) => {
    const done = change({ edges });
    if (done && !keepChosen) choose({ edges: [] });
    return done;
  };
  function stop() {
    search.current?.();
    search.current = undefined;
    began(undefined);
  }
  function use(next: Tool) {
    hold(next);
    draw(undefined);
    keep(undefined);
    propose(undefined);
    press([]);
    play(undefined);
    pop(undefined);
    set({ wand: undefined });
    if (next !== "select") choose({ edges: [] });
    if (next !== "wand") stop();
    // On a phone the panel lies over the map that is needed now.
    if (matchMedia("(max-width: 780px)").matches) turn(undefined);
    tell("");
  }
  function travel(step?: () => void) {
    if (!step) return;
    choose({ edges: [] });
    keep(undefined);
    step();
    if (!pen) return;
    const left = pen.slice(0, -1);
    draw(left.length ? left : undefined);
    if (tool === "trace" && left.length) ink?.start(left[left.length - 1]);
  }
  function remove() {
    if (mark !== undefined) {
      change({ marks: draft.marks.filter((_, i) => i !== mark) });
      choose({ edges: [] });
    } else if (picked.length)
      edit(draft.edges.filter((_, i) => !picked.includes(i)));
  }
  const become = (look: Look, list = picked) =>
    edit(
      draft.edges.map((e, i) =>
        list.includes(i) && !isLight(e) ? turned(e, look) : e,
      ),
      true,
    );
  function level(list: number[]) {
    const { edges, count } = straightened(draft.edges, list);
    if (count && !edit(edges, true)) return;
    tell(count ? "Raddrizzati " + said(count) : "Erano già dritti");
  }
  function closeAll() {
    if (!gaps.length) return tell("Nessuna fessura: i muri sono chiusi");
    if (edit(gaps.reduce((list, gap) => mend(list, gap), draft.edges)))
      tell(
        gaps.length === 1
          ? "Chiusa una fessura"
          : "Chiuse " + gaps.length + " fessure",
      );
  }

  // Automatic search.
  function look(area?: Line, colors: Point[] = []) {
    const answer = (proposal: Proposal) => {
      const k = unit / proposal.step;
      const inside = (p: Point) =>
        !area ||
        (p.x >= Math.min(area.a.x, area.b.x) &&
          p.x <= Math.max(area.a.x, area.b.x) &&
          p.y >= Math.min(area.a.y, area.b.y) &&
          p.y <= Math.max(area.a.y, area.b.y));
      const list = proposal.edges
        .map((e) => ({
          ...e,
          a: { x: e.a.x * k, y: e.a.y * k },
          b: { x: e.b.x * k, y: e.b.y * k },
        }))
        .filter((e) => inside(e.a) && inside(e.b));
      const fresh = unseen(draft.edges, list);
      set({ wand: undefined });
      press([]);
      if (fresh.length) return propose(fresh);
      tell(
        list.length
          ? "Qui non c’è altro da aggiungere"
          : "Nessun muro riconosciuto. Se i muri sono colorati, indicane uno",
      );
    };
    const before = found.current;
    if (before && !colors.length && !before.clicks.length)
      return answer(before);
    if (!picture) return;
    stop();
    began(Date.now());
    search.current = searchWalls(picture, draft.step, colors, (proposal) => {
      search.current = undefined;
      began(undefined);
      if (!proposal)
        return tell(
          "Ricerca non riuscita. Riprova da un computer con più memoria",
        );
      found.current = proposal;
      answer(proposal);
    });
  }
  function accept() {
    const list = offer!.filter((e) => !e.off);
    propose(undefined);
    if (!list.length || !edit(adopt(draft.edges, list.map(plain)))) return;
    if (found.current) desk.propose(found.current);
    use("select");
    tell("Aggiunti " + said(list.length) + ". Ora correggi dove serve");
  }
  /** A door found by mistake is often a wall: one press more takes it away. */
  const toggle = (index: number) =>
    propose((list) =>
      list?.map((e, i): Offered => {
        if (i !== index) return e;
        if (e.off) return e.was ? dressed(e, e.was) : { ...e, off: false };
        return e.kind === "door"
          ? { ...dressed(e, "wall"), was: "door" }
          : { ...e, off: true };
      }),
    );

  function attempt() {
    if (trial) return play(undefined);
    use("select");
    const half = (v: number) => (Math.floor(v / unit / 2) + 0.5) * unit;
    play({ x: half(size!.x), y: half(size!.y), open: new Set() });
    stage.current?.focus();
  }
  async function leave() {
    if (desk.dirty && saving !== "clash") await desk.save();
    onClose();
  }

  /** From now on the campaigns can use it, walls or not. */
  async function finish() {
    if (
      bring &&
      !draft.edges.length &&
      !confirm(
        "Non hai disegnato muri né luci. Portare la mappa al tavolo così?",
      )
    )
      return;
    if (desk.dirty && !(await desk.save()))
      return tell("Modifiche non salvate: la mappa resta aperta");
    const { error } = await db.rpc("approve_map", { mid });
    if (error) return tell("Non riuscito. Controlla la connessione e riprova");
    const problem = await bring?.();
    if (problem) return tell(problem);
    onClose();
  }

  function key(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented) return;
    // At the table the chat, the sheets and the menus keep their own keys.
    if (
      inline &&
      ((target !== document.body && !root.current?.contains(target)) ||
        document.querySelector("dialog[open], .user-menu.open"))
    )
      return;
    if (popup) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      return pop(undefined);
    }
    if (
      target.matches(
        "input:not([type=range], [type=checkbox]), select, textarea",
      )
    ) {
      // Escape would close the whole editor.
      if (event.key === "Escape") event.preventDefault();
      return;
    }
    const pressed = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (pressed === "z") travel(event.shiftKey ? desk.redo : desk.undo);
      else if (pressed === "y") travel(desk.redo);
      else if (pressed === "s") void desk.save();
      else if (pressed === "a" && !trial && !offer) {
        if (tool !== "select") use("select");
        choose({ edges: draft.edges.map((_, i) => i) });
      } else return;
      return event.preventDefault();
    }
    if (!ready) return;
    const way = {
      arrowup: [0, -1],
      arrowdown: [0, 1],
      arrowleft: [-1, 0],
      arrowright: [1, 0],
    }[pressed];
    if (way && !target.matches("input")) {
      const by = trial ? unit : event.shiftKey ? 3 : unit / 4;
      const d = { x: way[0] * by, y: way[1] * by };
      if (trial) nudge(d);
      else if (picked.length) edit(shift(draft.edges, picked, d), true);
      else if (sign)
        change({
          marks: draft.marks.map((m, i) =>
            i === mark
              ? {
                  ...m,
                  pts: m.pts.map((p) => ({ x: p.x + d.x, y: p.y + d.y })),
                }
              : m,
          ),
        });
      else return;
      return event.preventDefault();
    }
    if (pressed === "escape") {
      event.preventDefault();
      if (pen) draw(undefined);
      else if (trial) play(undefined);
      else if (since) stop();
      else if (offer) propose(undefined);
      else if (picked.length || sign) choose({ edges: [] });
      else if (tool !== "select") use("select");
      else if (panel) turn(undefined);
      return;
    }
    if (pressed === "enter") {
      if (target.closest("button")) return;
      if (offer) accept();
      else draw(undefined);
      return event.preventDefault();
    }
    if (trial) return;
    if (pressed === "delete" || pressed === "backspace") remove();
    else if (pressed === "0") stage.current?.fit();
    else if (pressed === "+" || pressed === "-")
      stage.current?.zoom(pressed === "+" ? 1.3 : 1 / 1.3);
    else if (pressed === "n" || pressed === "b") {
      const n = draft.edges.length;
      if (!n) return;
      if (tool !== "select") use("select");
      const i = picked.length
        ? (picked[0] + (pressed === "n" ? 1 : n - 1)) % n
        : 0;
      choose({ edges: [i] });
      stage.current?.look(middle(draft.edges[i]));
    } else {
      const next = tools.find((t) => t?.[2].toLowerCase() === pressed);
      if (!next) return;
      use(next[0]);
    }
    event.preventDefault();
  }
  // At the table the button that opened the editor would keep the keyboard.
  useEffect(() => {
    if (inline && ready) stage.current?.focus();
  }, [inline, ready]);
  // On the page and not on the dialog: a button that goes away with its focus
  // must not take the keyboard with it.
  const keyed = useRef(key);
  keyed.current = key;
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keyed.current(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);
  const steps = useRef<(d: Point) => void>(undefined);
  const nudge = (d: Point) => steps.current?.(d);

  const lookButtons = (
    <span className="choices" role="group" aria-label="Che cosa disegni">
      {(["wall", "window", "obstacle"] as const).map((look) => (
        <IconButton
          key={look}
          icon={look}
          label={looks[look][0]}
          tip={looks[look].join(": ")}
          aria-pressed={options.look === look}
          onClick={() => set({ look })}
        />
      ))}
    </span>
  );
  const colors = (now: number, paint: (c: number) => void) => (
    <span className="choices" role="group" aria-label="Colore">
      {["Rosso", "Giallo", "Azzurro", "Verde"].map((name, c) => (
        <button
          key={name}
          type="button"
          className="icon-button"
          aria-label={name}
          data-tip={name}
          aria-pressed={now === c}
          onClick={() => paint(c)}
        >
          <i style={{ background: inks[c] }} />
        </button>
      ))}
    </span>
  );
  const slide = (
    name: string,
    value: number,
    [min, max]: [number, number],
    put: (n: number) => void,
  ) => (
    <label>
      {name}
      <input
        type="range"
        {...{ min, max, value }}
        onChange={(event) => put(Number(event.target.value))}
      />
    </label>
  );
  const hint = (text: string) => (
    <p className="hint" role="status">
      {message || text}
    </p>
  );
  const selected = picked.map((i) => draft.edges[i]).filter(Boolean);

  function bar(): ReactNode {
    if (!ready) return hint("");
    if (trial)
      return (
        <>
          <p>Come vede un giocatore</p>
          <IconButton
            icon="refresh"
            label="Chiudi tutte le porte"
            onClick={() => play({ ...trial, open: new Set() })}
          />
          <IconButton
            icon="close"
            label="Torna all’editor"
            onClick={() => play(undefined)}
          />
          {hint(
            "Trascina la pedina, usa le frecce o clicca dove metterla. Un clic apre una porta",
          )}
        </>
      );
    if (offer) {
      const left = offer.filter((e) => !e.off).length;
      return (
        <>
          <IconButton
            icon="check"
            label="Usa la proposta"
            className="lit"
            disabled={!left}
            onClick={accept}
          />
          <IconButton
            icon="close"
            label="Scarta la proposta"
            onClick={() => propose(undefined)}
          />
          <p>{left === 1 ? "Un tratto proposto" : left + " tratti proposti"}</p>
          {hint(
            "Clicca un tratto per escluderlo. Una porta diventa prima muro. I tuoi muri restano com’erano",
          )}
        </>
      );
    }
    switch (tool) {
      case "select": {
        if (sign && mark !== undefined) {
          const put = (next: Partial<typeof sign>) =>
            change({
              marks: draft.marks.map((m, i) =>
                i === mark ? { ...m, ...next } : m,
              ),
            });
          return (
            <>
              <p>{sign.t === "note" ? "Nota" : "Segno"}</p>
              {colors(sign.c, (c) => put({ c }))}
              <hr />
              <IconButton
                icon={sign.all ? "eye" : "unseen"}
                label={sign.all ? "Lo vedranno tutti" : "Lo vedi solo tu"}
                aria-pressed={sign.all}
                onClick={() => put({ all: !sign.all })}
              />
              <IconButton
                icon="trash"
                label="Elimina"
                shortcut="Canc"
                className="danger"
                onClick={remove}
              />
              {hint("Trascinalo per spostarlo")}
            </>
          );
        }
        if (!selected.length)
          return hint(
            "Clicca un muro, una luce o un segno. Trascina un angolo per spostarlo, il vuoto per scegliere più cose",
          );
        const only = selected.length === 1 ? selected[0] : undefined;
        if (only && isLight(only))
          return (
            <>
              <p>Luce</p>
              {slide("Raggio", Math.round(radius(only)), [1, 20], (n) => {
                const next = lamp(only.a, n, size!);
                edit(
                  draft.edges.map((e, i) => (i === picked[0] ? next : e)),
                  true,
                );
              })}
              <IconButton
                icon="trash"
                label="Elimina"
                shortcut="Canc"
                className="danger"
                onClick={remove}
              />
              {hint(reaches(Math.round(radius(only))))}
            </>
          );
        const walls = selected.filter((e) => !isLight(e));
        const alike = walls.every((e) => lookOf(e) === lookOf(walls[0]));
        return (
          <>
            <p>{only ? looks[lookOf(only)][0] : selected.length + " tratti"}</p>
            <span className="choices" role="group" aria-label="Che cosa è">
              {allLooks.map((look) => (
                <IconButton
                  key={look}
                  icon={look}
                  label={looks[look][0]}
                  tip={looks[look].join(": ")}
                  aria-pressed={
                    !!walls.length && alike && lookOf(walls[0]) === look
                  }
                  onClick={() => become(look)}
                />
              ))}
            </span>
            <hr />
            {only ? (
              <>
                <IconButton
                  icon="split"
                  label="Dividi a metà"
                  onClick={() =>
                    edit(cut(draft.edges, picked[0], middle(only)))
                  }
                />
                <IconButton
                  icon="chain"
                  label="Scegli tutto il muro"
                  onClick={() =>
                    choose({ edges: chain(draft.edges, picked[0]) })
                  }
                />
              </>
            ) : (
              <IconButton
                icon="unite"
                label="Unisci i tratti in fila"
                onClick={() => {
                  const { edges, count } = united(draft.edges, picked);
                  if (!count)
                    return tell("Non ci sono tratti in fila da unire");
                  if (edit(edges)) tell("Uniti in un muro solo");
                }}
              />
            )}
            <IconButton
              icon="level"
              label="Raddrizza"
              onClick={() => level(picked)}
            />
            <IconButton
              icon="manage"
              label="Misure e materiale"
              aria-pressed={panel === "measures"}
              onClick={() =>
                turn(panel === "measures" ? undefined : "measures")
              }
            />
            <IconButton
              icon="trash"
              label="Elimina"
              shortcut="Canc"
              className="danger"
              onClick={remove}
            />
            {hint(only ? "Trascina il punto al centro per piegarlo" : "")}
          </>
        );
      }
      case "pen":
      case "trace":
        return (
          <>
            {lookButtons}
            {pen && (
              <IconButton
                icon="check"
                label="Finisci il muro"
                shortcut="Invio"
                onClick={() => draw(undefined)}
              />
            )}
            <hr />
            {hint(
              tool === "trace"
                ? pen
                  ? "Clicca più avanti lungo il muro: la linea lo segue"
                  : "Clicca un punto del muro disegnato"
                : pen
                  ? "Invio per finire. Torna al primo punto per chiudere"
                  : "Un clic per ogni angolo. Alt: senza aggancio. Maiusc: 45°",
            )}
          </>
        );
      case "free":
        return (
          <>
            {lookButtons}
            <hr />
            {slide("Precisione", options.precision, [1, 10], (precision) =>
              set({ precision }),
            )}
            {handed && (
              <IconButton
                icon="free"
                label="Rimetti il mio tratto"
                onClick={() => {
                  const line = simpler(handed.raw, 1.2);
                  if (
                    edit(weld(handed.draft.edges, strokes(line, options.look)))
                  )
                    tell("Rimesso come l’hai disegnato");
                }}
              />
            )}
            {hint(
              "Disegna come viene: si raddrizza, si aggancia e si chiude da solo",
            )}
          </>
        );
      case "room":
        return (
          <>
            <span className="choices" role="group" aria-label="Forma">
              {(["square", "round"] as const).map((shape) => (
                <IconButton
                  key={shape}
                  icon={shape}
                  label={
                    shape === "square"
                      ? "Stanza rettangolare"
                      : "Stanza rotonda"
                  }
                  aria-pressed={options.shape === shape}
                  onClick={() => set({ shape })}
                />
              ))}
            </span>
            <hr />
            {lookButtons}
            {hint(
              "Trascina da un angolo all’altro. Le stanze vicine condividono il muro",
            )}
          </>
        );
      case "door":
        return (
          <>
            <span className="choices" role="group" aria-label="Quale apertura">
              {(
                [
                  ["door", "Porta"],
                  ["double", "Porta doppia"],
                  ["secret", "Porta segreta"],
                  ["window", "Finestra"],
                ] as const
              ).map(([door, name]) => (
                <IconButton
                  key={door}
                  icon={door}
                  label={name}
                  aria-pressed={options.door === door}
                  onClick={() => set({ door })}
                />
              ))}
            </span>
            <hr />
            {hint(
              "Passa su un muro o su un’apertura e clicca. Oppure trascina da uno stipite all’altro",
            )}
          </>
        );
      case "light":
        return (
          <>
            {slide("Raggio", options.light, [1, 20], (light) => set({ light }))}
            {hint(
              reaches(options.light) +
                ". Al tavolo conta se la mappa è buia: lo scegli in Nebbia",
            )}
          </>
        );
      case "erase":
        return (
          <>
            {slide("Grandezza", options.rubber, [8, 90], (rubber) =>
              set({ rubber }),
            )}
            {hint("Passa sui muri: toglie solo il pezzo toccato")}
          </>
        );
      case "mark":
      case "note":
        return (
          <>
            {tool === "mark" && (
              <>
                <span className="choices" role="group" aria-label="Segno">
                  {(
                    [
                      ["pen", "write", "A mano"],
                      ["arrow", "arrow", "Freccia"],
                      ["area", "square", "Zona"],
                    ] as const
                  ).map(([kind, icon, name]) => (
                    <IconButton
                      key={kind}
                      icon={icon}
                      label={name}
                      aria-pressed={options.mark === kind}
                      onClick={() => set({ mark: kind })}
                    />
                  ))}
                </span>
                <hr />
              </>
            )}
            {colors(options.ink, (ink) => set({ ink }))}
            <hr />
            <IconButton
              icon={options.all ? "eye" : "unseen"}
              label={options.all ? "Lo vedranno tutti" : "Lo vedrai solo tu"}
              aria-pressed={options.all}
              onClick={() => set({ all: !options.all })}
            />
            {hint(
              options.all
                ? "Al tavolo i giocatori lo vedranno nelle zone scoperte"
                : "Al tavolo lo vedranno solo i master",
            )}
          </>
        );
      case "wand":
        if (since) return hint("Cerco muri e porte in questa mappa");
        return (
          <>
            <IconButton
              icon="wand"
              label="Trova i muri di tutta la mappa"
              className="lit"
              onClick={() => look()}
            />
            <IconButton
              icon="zone"
              label="Trova i muri in una zona"
              aria-pressed={options.wand === "zone"}
              onClick={() =>
                set({ wand: options.wand === "zone" ? undefined : "zone" })
              }
            />
            <IconButton
              icon="drop"
              label="I muri sono colorati"
              aria-pressed={options.wand === "color"}
              onClick={() => {
                press([]);
                set({ wand: options.wand === "color" ? undefined : "color" });
              }}
            />
            {options.wand === "color" && (
              <IconButton
                icon="check"
                label="Cerca questo colore"
                disabled={!clicks.length}
                onClick={() => look(undefined, clicks)}
              />
            )}
            <hr />
            <IconButton
              icon="gap"
              label="Chiudi le fessure"
              badge={gaps.length}
              onClick={closeAll}
            />
            <IconButton
              icon="level"
              label="Raddrizza tutto"
              onClick={() => level(draft.edges.map((_, i) => i))}
            />
            {hint(
              options.wand === "zone"
                ? "Trascina un rettangolo sulla zona"
                : options.wand === "color"
                  ? "Clicca uno o più muri, al massimo cinque. Scelti: " +
                    clicks.length
                  : "Fanno una proposta: decidi tu cosa tenere",
            )}
          </>
        );
    }
  }

  function menu(): Item[] {
    const i = popup!.index!;
    const e = draft.edges[i];
    if (!e) return [];
    const gone: Item = {
      label: "Elimina",
      icon: "trash",
      danger: true,
      apart: true,
      run: () => edit(draft.edges.filter((_, n) => n !== i)),
    };
    if (isLight(e)) return [gone];
    return lines(
      ...allLooks.map((look): Item => ({
        label: looks[look][0],
        icon: look,
        checked: lookOf(e) === look,
        run: () => become(look, [i]),
      })),
      {
        label: "Dividi qui",
        icon: "split",
        apart: true,
        run: () => edit(cut(draft.edges, i, near(popup!.at!, e))),
      },
      {
        label: "Scegli tutto il muro",
        icon: "chain",
        run: () => choose({ edges: chain(draft.edges, i) }),
      },
      gone,
    );
  }
  const flip = <T extends string>(
    rows: [T, IconName, string, string][],
    now: Record<T, boolean>,
    put: (next: Record<T, boolean>) => void,
  ) =>
    rows.map(([name, icon, label, text]) => (
      <label className="editor-layer" key={name}>
        <Icon name={icon} />
        <span>
          {label}
          <small>{text}</small>
        </span>
        <input
          type="checkbox"
          checked={now[name]}
          onChange={() => put({ ...now, [name]: !now[name] })}
        />
      </label>
    ));
  // The same object while it is open: a new one would take the focus back.
  const place = useMemo(() => popup && { x: popup.x, y: popup.y }, [popup]);
  const open = (list: "layers" | "magnet") => (event: React.MouseEvent) => {
    const { right, top } = event.currentTarget.getBoundingClientRect();
    pop({ x: right + 4, y: top, list });
  };

  const sides = (Object.keys(panels) as Panel[])
    // The squares are not changed under the pieces.
    .filter((name) => name !== "measures" && !(live && name === "grid"))
    .map((name) => (
      <IconButton
        key={name}
        icon={panels[name][1]}
        label={panels[name][0]}
        badge={name === "check" ? gaps.length : undefined}
        aria-pressed={panel === name}
        onClick={() => turn(panel === name ? undefined : name)}
      />
    ));
  const inside = (
    <>
      <div className="editor-top">
        <IconButton
          icon={live ? "check" : "back"}
          label={
            live
              ? "Torna alle pedine"
              : bring
                ? "Annulla: resta la mappa di prima"
                : "Chiudi l’editor"
          }
          className={live && "lit"}
          onClick={() => void leave()}
        />
        <div className="editor-name">
          <h2>{live ? "Editor" : bring ? "Prepara " + title : title}</h2>
          <p role="status" data-saving={saving}>
            {(live && atTable[saving]) || states[saving]}
            {!live && saving === "saved" && !!revision && " · v" + revision}
          </p>
        </div>
        <IconButton
          icon="undo"
          label="Annulla"
          shortcut="Ctrl+Z"
          disabled={!desk.undo}
          onClick={() => travel(desk.undo)}
        />
        <IconButton
          icon="redo"
          label="Ripeti"
          shortcut="Ctrl+Maiusc+Z"
          disabled={!desk.redo}
          onClick={() => travel(desk.redo)}
        />
        <span className="editor-gap" />
        <IconButton
          icon="save"
          label={
            saving === "clash" ? "Salva comunque la mia versione" : "Salva ora"
          }
          shortcut="Ctrl+S"
          disabled={!ready || !desk.dirty || saving === "saving"}
          onClick={() => void desk.save()}
        />
        <IconButton
          icon="pawn"
          label="Prova come giocatore"
          aria-pressed={!!trial}
          disabled={!ready}
          onClick={attempt}
        />
        {inline && sides}
        {bring && (
          <button
            type="button"
            className="bring"
            disabled={!ready || saving === "saving"}
            onClick={() => void finish()}
          >
            Salva e porta al tavolo
          </button>
        )}
        {!inline && (
          <IconButton
            icon="check"
            label="Fatto: usala nelle campagne"
            className="lit"
            disabled={!ready || saving === "saving"}
            onClick={() => void finish()}
          />
        )}
      </div>
      <div
        className="editor-tools"
        role="toolbar"
        aria-label="Strumenti"
        data-tips="right"
      >
        {tools.map((entry, i) =>
          entry ? (
            <IconButton
              key={entry[0]}
              icon={entry[3]}
              label={entry[1]}
              shortcut={entry[2]}
              aria-pressed={tool === entry[0] && !trial}
              disabled={!ready}
              onClick={() => use(entry[0])}
            />
          ) : (
            <hr key={i} />
          ),
        )}
        <hr />
        <IconButton
          icon="layers"
          label="Layer"
          aria-expanded={popup?.list === "layers"}
          onClick={open("layers")}
        />
        <IconButton
          icon="magnet"
          label="Aggancio"
          aria-expanded={popup?.list === "magnet"}
          onClick={open("magnet")}
        />
        <span className="editor-gap" />
        <IconButton
          icon="minus"
          label="Riduci"
          shortcut="-"
          onClick={() => stage.current?.zoom(1 / 1.3)}
        />
        <IconButton
          icon="plus"
          label="Ingrandisci"
          shortcut="+"
          onClick={() => stage.current?.zoom(1.3)}
        />
        <IconButton
          icon="fit"
          label="Tutta la mappa"
          shortcut="0"
          onClick={() => stage.current?.fit()}
        />
      </div>
      <div
        className="editor-map"
        data-walls={draft.edges.filter((e) => !isLight(e)).length}
        data-offer={offer?.filter((e) => !e.off).length}
        data-magnet={ink ? (ink.painted ? "painted" : "ink") : undefined}
      >
        {picture === null || saving === "failed" ? (
          <p role="alert">
            Mappa non disponibile. Chiudi l’editor e riaprila per riprovare.
          </p>
        ) : !ready ? (
          <p role="status">Caricamento della mappa…</p>
        ) : (
          <Stage
            api={stage}
            label={"Mappa di " + title}
            picture={picture!}
            {...{ size, ink, draft, change, tool, options, magnets, shown }}
            pieces={live?.pieces}
            {...{ chosen, choose, pen, draw, offer, toggle, trial, play }}
            nudge={steps}
            grid={shown.grid || magnets.grid || panel === "grid"}
            clicks={clicks}
            press={(at) =>
              press((list) => (list.length < 5 ? [...list, at] : list))
            }
            zone={(area) => look(area)}
            handed={(raw) => keep({ raw, draft })}
            menu={(index, at, x, y) => {
              if (tool !== "select") use("select");
              choose({ edges: [index] });
              pop({ x, y, index, at });
            }}
            chain={(i) => choose({ edges: chain(draft.edges, i) })}
            say={tell}
          />
        )}
        {since && <Waiting since={since} stop={stop} />}
      </div>
      <div
        className="context-bar"
        role="toolbar"
        aria-label="Comandi del momento"
      >
        {bar()}
      </div>
      {panel && (
        <aside className="editor-panel" aria-label={panels[panel][0]}>
          <h3>{panels[panel][0]}</h3>
          {ready && size && (
            <>
              {panel === "check" && (
                <Check
                  draft={draft}
                  look={(gap) => stage.current?.look(middle(gap))}
                  mend={(gap, how) => edit(mend(draft.edges, gap, how))}
                />
              )}
              {panel === "grid" && (
                <Squares
                  step={draft.step}
                  width={picture!.naturalWidth}
                  used={used}
                  regrid={(step) => change(regrid(draft, step))}
                  align={
                    draft.edges.length || draft.marks.length
                      ? undefined
                      : onAlign &&
                        (() => {
                          void desk.save().then(onAlign);
                        })
                  }
                />
              )}
              {panel === "measures" && (
                <Measures
                  edges={selected}
                  update={(part) =>
                    edit(
                      draft.edges.map((e, i) =>
                        picked.includes(i) && !isLight(e)
                          ? { ...e, ...part }
                          : e,
                      ),
                      true,
                    )
                  }
                />
              )}
              {panel === "past" && (
                <Past
                  {...{ db, cid, mid }}
                  step={draft.step}
                  revision={revision ?? 0}
                  say={tell}
                  take={(plan) => {
                    // Walls of another program know nothing of the signs.
                    let next = opened(plan);
                    if (!plan.signs)
                      next.marks = regrid(draft, plan.step).marks;
                    // At the table other squares would take the pieces away.
                    if (live) next = regrid(next, draft.step);
                    if (change(next)) choose({ edges: [] });
                  }}
                />
              )}
              {panel === "solid" && (
                <Solid src={src} plan={closed(draft, size)} key={revision} />
              )}
              {panel === "guide" && <Guide />}
            </>
          )}
        </aside>
      )}
      {!inline && (
        <div
          className="editor-side"
          role="toolbar"
          aria-label="Pannelli"
          data-tips="left"
        >
          {sides}
        </div>
      )}
      {popup && (
        <Flyout
          popup={place!}
          title={
            popup.list === "layers"
              ? "Layer"
              : popup.list === "magnet"
                ? "Aggancio"
                : draft.edges[popup.index!]
                  ? isLight(draft.edges[popup.index!])
                    ? "Luce"
                    : looks[lookOf(draft.edges[popup.index!])][0]
                  : ""
          }
          items={popup.list ? undefined : menu()}
          panel={
            popup.list &&
            (() =>
              popup.list === "layers"
                ? flip(
                    [
                      ["all", "eye", "Segni per tutti", "Anche i giocatori"],
                      [
                        "master",
                        "unseen",
                        "Segni del master",
                        "Li vedi solo tu",
                      ],
                      ["lights", "sun", "Luci", "Fermate dai muri"],
                      [
                        "walls",
                        "wall",
                        "Muri e porte",
                        "Fermano passo e vista",
                      ],
                      ["grid", "grid", "Griglia", "Le caselle del tavolo"],
                      ["map", "scene", "Mappa", "L’immagine"],
                    ],
                    shown,
                    reveal,
                  )
                : flip(
                    [
                      ["ink", "trace", "Al disegno", "Trova il muro disegnato"],
                      ["walls", "pen", "Ai muri", "Salda angoli e incroci"],
                      ["grid", "grid", "Alla griglia", "Angoli e metà casella"],
                    ],
                    magnets,
                    attract,
                  ))
          }
          close={() => pop(undefined)}
        />
      )}
    </>
  );
  if (inline)
    return (
      <section
        ref={root}
        className="board-area map-editor live-editor"
        aria-label={"Editor di " + title}
      >
        {inside}
      </section>
    );
  return createPortal(
    <dialog
      ref={root as RefObject<HTMLDialogElement>}
      className={"board map-editor" + (panel ? " with-panel" : "")}
      aria-label={"Editor di " + title}
      onCancel={(event) => event.preventDefault()}
      onClose={() => void leave()}
    >
      {inside}
      <Tips root={root} />
    </dialog>,
    document.body,
  );
}

function Waiting({ since, stop }: { since: number; stop: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="editor-wait" role="status">
      <i />
      <div>
        <strong>Cerco muri e porte</strong>
        <span aria-hidden="true">
          {Math.round((Date.now() - since) / 1000)} s, di solito meno di un
          minuto
        </span>
      </div>
      <button type="button" onClick={stop}>
        Interrompi
      </button>
    </div>
  );
}
