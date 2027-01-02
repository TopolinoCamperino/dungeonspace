import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Prepared } from "../../packages/domain/library-map";
import type { FogGrid } from "../../packages/domain/tiles";
import type { Plan, Sign } from "../../packages/domain/plan-edit";
import type { Area, Cell } from "./board-map";
import { inline, picture } from "./library-picture";

export type Condition = { name: string; note?: string; left?: number };
export type Token = {
  id: string;
  label: string;
  scene: string | null;
  hp: string | null;
  control: boolean;
  position: { x: number; y: number; shared: boolean } | null;
  /** The rest is missing on a table older than this page. */
  mine?: boolean;
  party?: boolean;
  /** Only for a character of the masters: whether it is of the group. */
  companion?: boolean;
  size?: number;
  /** Carries a light that counts in dark scenes. */
  torch?: boolean;
  conditions?: Condition[];
  art?: string | null;
  state?: "fine" | "bloodied" | "down" | null;
  maximum?: number | null;
  temp?: number | null;
  ac?: number | null;
  init?: number | null;
  speed?: number | null;
  sheet?: string | null;
  monster?: {
    entry?: string;
    ac?: number;
    init?: number;
    speed?: number;
    /** Shared by the copies of an invented creature. */
    kin?: string;
    block?: unknown;
    /** What has been used, by name. */
    used?: Record<string, number>;
  };
};
export type Fight = {
  sid: string;
  paused: boolean;
  round: number;
  current: string | null;
  moved?: number | null;
  order: { id: string; score: number }[];
};
/** What is discovered of the map. The rest is only for masters. */
export type Fog = FogGrid & {
  /** Names the cut of the picture. */
  key: string;
  map: string;
  /** For a player its own, for a master the one of the group. */
  seen: string | null;
  /** The tiles are already in the bucket. */
  ready?: boolean;
  /** How many squares a character sees around. */
  sight?: number;
  /** The scene in play, and whether only its lamps give light. */
  scene?: string;
  dark?: boolean;
  /** Among the tiles seen in the dark, those in half light. */
  dim?: string;
  /** In the dark: each player sees by its own torches, not by those of others. */
  own?: boolean;
  /** In the dark: what was already seen stays on the map, in grey. */
  recall?: boolean;
  /** With that choice, all that was seen, and what is seen now among it. */
  past?: string;
  pasts?: Record<string, string>;
  /** Players who know something different from the group. */
  each?: Record<string, string>;
};
/** A measure or an area, in squares. */
export type Sketch = Omit<Area, "shape"> & {
  shape: Area["shape"] | "Misura";
  /** Where a measure turns, between its first point and the last. */
  via?: Cell[];
};
/** What is under the pieces, the pieces, what only masters see, what covers them. */
export type Layer = "map" | "pieces" | "master" | "over";
/** Fixed on the scene by someone, until it is taken away. */
export type Mark = Sketch & { id: string; by: string; layer?: Layer };
/** A text or a picture laid on the scene by a master, in squares. */
export type Prop = {
  id: string;
  layer: Exclude<Layer, "pieces">;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The text, or the name of the picture. */
  body: string;
  image: boolean;
  /** Prepared in the editor of the map. The points are parts of its box. */
  drawing?: Sign["drawing"];
};
/** An action of the table that a master may take back, with its pieces. */
export type Step = { id: string; what: string; pieces: string[] };
export type Snapshot = Plan & {
  undo?: Step;
  redo?: Step;
  marks?: Mark[];
  /** Missing on a table older than this page. */
  props?: Prop[];
  combat?: Fight;
  version: string;
  generation: number;
  dm: boolean;
  image: string;
  /** Address of the map, ready for the page. */
  png: string;
  library?: Prepared;
  fog?: Fog;
  width: number;
  height: number;
  tokens: Token[];
  opened: number[];
};
export type Person = {
  id: string;
  name: string | null;
  role: "owner" | "dm" | "player";
  online: boolean;
};
export const nameOf = (person?: Person) =>
  person?.name ??
  (person ? (person.role === "player" ? "Giocatore" : "Master") : "Al tavolo");

/** The session in play. Without one a master still writes the hit points. */
export const sessionOf = (board?: Snapshot | null) =>
  board?.combat && !board.combat.paused ? board.combat.sid : null;

type Answer = { ok: boolean; data?: unknown };
type Options = {
  /** Does not lock the map while it waits, such as a roll. */
  quiet?: boolean;
  /** What to say when the database refuses. */
  refused?: string;
};
export type Call = (
  name: string,
  args?: Record<string, unknown>,
  options?: Options,
) => Promise<Answer>;
export type Table = {
  db: SupabaseClient;
  cid: string;
  uid: string;
  dm: boolean;
  board?: Snapshot | null;
  people: Person[];
  busy: boolean;
  /** Grows at every change signalled by the table. */
  pulse: number;
  refresh: () => void;
  call: Call;
  warn: (message: string) => void;
};

const reasons: Record<string, string> = {
  PT409: "Nel frattempo qualcosa è cambiato. Controlla lo stato e riprova.",
  PT422: "Passaggio chiuso, o nessuna casella libera qui vicino.",
  "42501": "Azione non permessa in questo momento.",
  "22023": "Valori non validi, oppure la sessione non è in corso.",
};

/** Keeps the page equal to the table, and sends what happens on the page. */
export function useTable(db: SupabaseClient, cid: string) {
  const [board, set] = useState<Snapshot | null>();
  const [failed, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  const [name, title] = useState("");
  const [people, seat] = useState<Person[]>([]);
  const [pulse, beat] = useState(0);
  const [ping, point] = useState<{ x: number; y: number; n: number }>();
  const [sketches, draw] = useState<(Sketch & { by: string })[]>([]);
  const [tick, again] = useState(0);
  const refresh = useCallback(() => again((n) => n + 1), []);
  const cached = useRef<{ image: string; png: string } | null>(null);
  const live = useRef(false);
  // The answer to an action is on screen only after the next reading.
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    let timer: number;
    const controller = new AbortController();
    // An image already here is not sent again.
    async function address(data: Snapshot) {
      if (data.png) return inline(data.png);
      if (data.image === cached.current?.image) return cached.current.png;
      return data.library ? picture(data.library, "dm") : "";
    }
    async function read() {
      try {
        const { data: answer, error } = await db
          .rpc("read_board", {
            cid,
            known_image: cached.current?.image ?? null,
          })
          .abortSignal(
            AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          );
        if (!active) return;
        // An empty list is what an unknown function answers in a test.
        const data = Array.isArray(answer) ? null : (answer as Snapshot | null);
        if (
          error ||
          (data &&
            !data.png &&
            !data.library &&
            !data.fog &&
            data.image !== cached.current?.image)
        )
          throw Error();
        const png = data ? await address(data) : "";
        if (!active) return;
        cached.current = data && png ? { image: data.image, png } : null;
        set(data ? { ...data, png } : null);
        fail(false);
        if (pending.current) {
          pending.current = false;
          wait(false);
        }
      } catch {
        if (!active) return;
        cached.current = null;
        set(null);
        fail(true);
        pending.current = false;
        wait(false);
      }
      timer = window.setTimeout(read, live.current ? 8000 : 2500);
    }
    function offline() {
      active = false;
      controller.abort();
      clearTimeout(timer);
      cached.current = null;
      set(null);
      fail(true);
    }
    if (navigator.onLine) void read();
    else offline();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, [cid, db, tick, refresh]);

  // A signal from the database shortens the wait. Without it the readings continue.
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const fading = new Map<string, number>();
    let channel: ReturnType<typeof db.channel> | undefined;
    void db
      .from("campaigns")
      .select("name,channel_id")
      .eq("id", cid)
      .then(({ data }) => {
        if (!active) return;
        title(data?.[0]?.name ?? "");
        const topic = data?.[0]?.channel_id;
        if (!topic) return;
        channel = db
          .channel("campaign:" + topic, { config: { private: true } })
          .on("broadcast", { event: "changed" }, () => {
            if (timer) return;
            timer = window.setTimeout(() => {
              timer = undefined;
              refresh();
              beat((n) => n + 1);
            }, 120);
          })
          .on("broadcast", { event: "ping" }, ({ payload }) => {
            const { x, y } = payload ?? {};
            if (Number.isInteger(x) && Number.isInteger(y))
              point((old) => ({ x, y, n: (old?.n ?? 0) + 1 }));
          })
          .on("broadcast", { event: "sketch" }, ({ payload }) => {
            const { by, sketch } = payload ?? {};
            if (typeof by !== "string") return;
            const without = () =>
              draw((all) => all.filter((one) => one.by !== by));
            clearTimeout(fading.get(by));
            if (!sketch) return without();
            draw((all) => [
              ...all.filter((one) => one.by !== by),
              { ...sketch, by },
            ]);
            // Who draws says it again now and then: silence means gone.
            fading.set(by, window.setTimeout(without, 25000));
          })
          .subscribe((status) => {
            live.current = active && status === "SUBSCRIBED";
          });
      });
    return () => {
      active = false;
      live.current = false;
      clearTimeout(timer);
      fading.forEach((one) => clearTimeout(one));
      draw([]);
      if (channel) void db.removeChannel(channel);
    };
  }, [db, cid, refresh]);

  useEffect(() => {
    let active = true;
    async function read() {
      const { data, error } = await db.rpc("table_people", { cid });
      if (active && !error && Array.isArray(data)) seat(data);
    }
    void read();
    const timer = setInterval(read, 20000);
    window.addEventListener("focus", read);
    return () => {
      active = false;
      window.removeEventListener("focus", read);
      clearInterval(timer);
    };
  }, [db, cid]);

  const locked = useRef(false);
  const call = useCallback<Call>(
    async (name, args = {}, { quiet, refused } = {}) => {
      if (!quiet) {
        if (locked.current) return { ok: false };
        locked.current = true;
        wait(true);
      }
      warn("");
      try {
        // With a request id the database counts a repeated delivery once.
        const attempts = "rid" in args ? 3 : 1;
        for (let i = 1; ; i++) {
          const { data, error, status } = await db
            .rpc(name, { cid, ...args })
            .abortSignal(AbortSignal.timeout(10000));
          const lost = error && (!status || status >= 500);
          if (lost && i < attempts) {
            await new Promise((done) => setTimeout(done, 400 * i));
            continue;
          }
          if (error)
            warn(
              lost
                ? "Conferma assente. Controlla lo stato prima di riprovare."
                : (((error.code === "PT409" ? "" : refused) ||
                    reasons[error.code]) ??
                    "Azione non confermata. Controlla lo stato e riprova."),
            );
          else beat((n) => n + 1);
          return { ok: !error, data };
        }
      } finally {
        if (!quiet) {
          locked.current = false;
          pending.current = true;
        }
        refresh();
      }
    },
    [db, cid, refresh],
  );
  return {
    board,
    failed,
    busy,
    message,
    warn,
    name,
    people,
    pulse,
    ping,
    sketches,
    refresh,
    call,
  };
}

/** Shows the others what is being measured, a few times a second at most. */
export function useSketch(
  { db, cid }: Pick<Table, "db" | "cid">,
  sketch: Sketch | null,
) {
  const text = JSON.stringify(sketch);
  const last = useRef({ text: "null", at: 0 });
  useEffect(() => {
    if (text === "null" && last.current.text === "null") return;
    const send = () => {
      last.current = { text, at: Date.now() };
      // One that does not arrive is replaced by the next.
      void db
        .rpc("board_sketch", { cid, sketch: JSON.parse(text) })
        .then(() => {});
    };
    const timer = window.setTimeout(
      send,
      Math.max(0, last.current.at + 300 - Date.now()),
    );
    const again = text === "null" ? undefined : window.setInterval(send, 10000);
    return () => {
      clearTimeout(timer);
      clearInterval(again);
    };
  }, [db, cid, text]);
  useEffect(
    () => () => {
      if (last.current.text === "null") return;
      last.current = { text: "null", at: 0 };
      void db.rpc("board_sketch", { cid, sketch: null }).then(() => {});
    },
    [db, cid],
  );
}
