import { useEffect, useMemo, useRef, useState } from "react";
import { has, pack, place, unpack } from "../../packages/domain/tiles";
import { IconButton } from "./board-icons";
import { nameOf, type Fog, type Snapshot, type Table } from "./board-table";
import { picture } from "./library-picture";
import { campaignFile } from "./static-catalog";

const night = "#0e0b13";
const sights = [0, 6, 8, 12, 24];

const encoded = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((done, fail) =>
    canvas.toBlob(
      (blob) => (blob ? done(blob) : fail(Error("Immagine non disponibile"))),
      type,
      quality,
    ),
  );
function sized(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Memoria insufficiente");
  return { canvas, ctx };
}

/** Cuts the picture of the players, so that the bucket can give it in parts. */
async function slice(
  board: Snapshot,
  fog: Fog,
  tell: (share: number) => void,
  stopped: () => boolean,
) {
  const image = new Image();
  image.src = await picture(board.library!, "player");
  await image.decode();
  const count = fog.cols * fog.rows;
  const tiles: Uint8Array[] = [];
  let done = 0;
  // A few at a time: the page stays usable while it cuts.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const { canvas, ctx } = sized(1, 1);
      for (let i = done++; i < count && !stopped(); i = done++) {
        const { x, y, w, h } = place(
          fog,
          i,
          board.step,
          board.width,
          board.height,
        );
        if (w < 1 || h < 1) {
          tiles[i] = new Uint8Array();
          continue;
        }
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
        const blob = await encoded(canvas, "image/webp", 0.86);
        tiles[i] = new Uint8Array(await blob.arrayBuffer());
        if (i % 40 === 0) tell(i / count);
      }
    }),
  );
  return pack(fog.key, tiles);
}

/** On the page of a master: prepares the tiles the first time a map is played. */
export function useTiles(table: Table) {
  const { board, dm, cid, db, refresh } = table;
  const [share, tell] = useState<number>();
  const [failed, fail] = useState(false);
  const [attempt, again] = useState(0);
  const latest = useRef(board);
  latest.current = board;
  const key =
    dm && board?.library && board.fog && !board.fog.ready
      ? board.fog.key
      : undefined;
  useEffect(() => {
    const scene = latest.current;
    if (!key || !scene?.fog) return;
    const { map } = scene.fog;
    let active = true;
    fail(false);
    tell(0);
    void (async () => {
      try {
        const file = await slice(
          scene,
          scene.fog!,
          (n) => active && tell(n),
          () => !active,
        );
        if (!active) return;
        await campaignFile(cid + "/" + map + "/tiles", {
          method: "PUT",
          body: file,
        });
        const { error } = await db.rpc("tiles_ready", { cid, mid: map, key });
        if (error) throw error;
        refresh();
      } catch {
        if (active) fail(true);
      } finally {
        if (active) tell(undefined);
      }
    })();
    return () => {
      active = false;
      tell(undefined);
    };
  }, [key, cid, db, refresh, attempt]);
  return {
    /** From 0 to 1 while it cuts. */
    share,
    failed: failed && !!key,
    retry: () => again((n) => n + 1),
  };
}

/** On the page of a player: the picture made of the discovered tiles alone. */
export function useDiscovered(board: Snapshot | null | undefined, cid: string) {
  const [href, set] = useState("");
  const [behind, again] = useState(0);
  const canvas = useRef<
    ReturnType<typeof sized> & { key: string; have: string }
  >(null);
  const shown = useRef("");
  const latest = useRef(board);
  latest.current = board;
  const fog = board?.dm ? undefined : board?.fog;
  useEffect(() => {
    const now = latest.current;
    if (!fog?.seen || !now) {
      canvas.current = null;
      set("");
      return;
    }
    // What is remembered has its picture too: a grey veil covers it.
    const seen = fog.past ?? fog.seen;
    let active = true;
    let timer: number | undefined;
    const area = (i: number) => place(fog, i, now.step, now.width, now.height);
    async function draw() {
      if (canvas.current?.key !== fog!.key) {
        const made = sized(now!.width, now!.height);
        made.ctx.fillStyle = night;
        made.ctx.fillRect(0, 0, now!.width, now!.height);
        canvas.current = {
          ...made,
          key: fog!.key,
          have: "0".repeat(seen.length),
        };
      }
      const page = canvas.current;
      const { ctx } = page;
      const count = fog!.cols * fog!.rows;
      const all = Array.from({ length: count }, (_, i) => i);
      const lost = all.filter((i) => has(page.have, i) && !has(seen, i));
      const missing = all.some((i) => has(seen, i) && !has(page.have, i));
      if (missing) {
        const answer = await campaignFile(
          cid + "/" + fog!.map + "/tiles?have=" + page.have,
        );
        const tiles = unpack(await answer.arrayBuffer());
        const drawn = await Promise.all(
          tiles.map((tile) =>
            tile.length
              ? createImageBitmap(new Blob([tile], { type: "image/webp" }))
              : null,
          ),
        );
        if (!active) return;
        drawn.forEach((tile, i) => {
          if (!tile) return;
          const { x, y } = area(i);
          ctx.drawImage(tile, x, y);
          tile.close();
        });
      }
      ctx.fillStyle = night;
      for (const i of lost) {
        const { x, y, w, h } = area(i);
        ctx.fillRect(x, y, w, h);
      }
      page.have = seen;
      const url = URL.createObjectURL(
        await encoded(page.canvas, "image/jpeg", 0.92),
      );
      if (!active) return URL.revokeObjectURL(url);
      set(url);
    }
    void draw().catch(() => {
      // The master may still be cutting the map.
      if (active) timer = window.setTimeout(() => again((n) => n + 1), 4000);
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cid, fog?.key, fog?.past ?? fog?.seen, behind]);
  // The old picture is freed only when another one has taken its place.
  useEffect(() => {
    const old = shown.current;
    shown.current = href;
    if (old && old !== href) URL.revokeObjectURL(old);
  }, [href]);
  useEffect(() => () => URL.revokeObjectURL(shown.current), []);
  return href;
}

/** What the players do not see, dark on the map of the master. */
export function Shroud({
  board,
  who,
  solid,
}: {
  board: Snapshot;
  who: string;
  /** Night, as for the players. */
  solid?: boolean;
}) {
  return (
    <path
      className={solid ? "shroud solid" : "shroud"}
      d={useTilesPath(board, who, false)}
    />
  );
}

/** Seen before and not now, in a dark scene whose master lets it stay. */
export function Memory({ board, who }: { board: Snapshot; who: string }) {
  const { fog, step, width, height } = board;
  const past = fog?.pasts?.[who] ?? fog?.past;
  const seen = fog?.each?.[who] ?? fog?.seen ?? "";
  const d = useMemo(
    () =>
      fog && past
        ? outline(board, fog, (i) => !!has(past, i) && !has(seen, i))
        : "",
    [past, seen, fog?.key, step, width, height],
  );
  return d ? (
    <g className="memory">
      <path d={d} />
      <path d={d} />
    </g>
  ) : null;
}

/** Half light in a dark scene: seen, but badly. */
export function Dusk({ board }: { board: Snapshot }) {
  const { fog, step, width, height } = board;
  const d = useMemo(
    () => (fog?.dim ? outline(board, fog, (i) => !!has(fog.dim!, i)) : ""),
    [fog?.dim, fog?.key, step, width, height],
  );
  return d ? <path className="dusk" d={d} /> : null;
}

function outline(
  { step, width, height }: Snapshot,
  fog: Fog,
  among: (tile: number) => boolean,
) {
  let d = "";
  for (let i = 0; i < fog.cols * fog.rows; i++) {
    if (!among(i)) continue;
    const { x, y, w, h } = place(fog, i, step, width, height);
    d += `M${x} ${y}h${w}v${h}h${-w}Z`;
  }
  return d;
}

/** The outline of the discovered tiles, or of the others. */
export function useTilesPath(board: Snapshot, who: string, lit: boolean) {
  const { fog, step, width, height } = board;
  const mask =
    fog &&
    // What is remembered is not in the dark either: it has its own veil.
    ((lit ? undefined : (fog.pasts?.[who] ?? fog.past)) ??
      fog.each?.[who] ??
      fog.seen ??
      "");
  return useMemo(
    () => (fog ? outline(board, fog, (i) => !!has(mask!, i) === lit) : ""),
    [mask, fog?.key, step, width, height, lit],
  );
}

/** What a master may choose for a dark scene. */
export const visions = [
  {
    key: "own",
    icon: "torch",
    label: "Ognuno con la sua torcia",
    on: "Ogni giocatore vede con la propria torcia. Clicca per far valere le torce per tutti",
    off: "Le torce valgono per tutti. Clicca perché ogni giocatore veda solo con la propria",
  },
  {
    key: "recall",
    icon: "past",
    label: "Ricorda le zone viste",
    on: "Le zone già viste restano sulla mappa in grigio. Clicca per farle tornare nere",
    off: "Le zone già viste tornano nere. Clicca per lasciarle sulla mappa in grigio",
  },
] as const;

export type Brush = { who: string; shown: boolean };

/** The commands of the master over the map, while the fog is chosen. */
export function FogTools({
  table,
  brush,
  change,
  tiles,
}: {
  table: Table;
  brush: Brush;
  change: (brush: Brush) => void;
  tiles: ReturnType<typeof useTiles>;
}) {
  const { board, busy, call, people } = table;
  if (!board?.fog)
    return (
      <p>
        Questa mappa è stata caricata prima della nebbia. Caricala di nuovo per
        scoprirla al tavolo.
      </p>
    );
  const whole = (shown: boolean) =>
    call("reveal", {
      scene: board.generation,
      who: brush.who || null,
      spots: null,
      shown,
    });
  return (
    <>
      <div
        className="choices"
        role="group"
        aria-label="Che cosa fa il trascinamento"
      >
        {[true, false].map((shown) => (
          <IconButton
            key={String(shown)}
            icon={shown ? "eye" : "unseen"}
            label={shown ? "Scopri" : "Copri"}
            tip={shown ? "Trascina per scoprire" : "Trascina per coprire"}
            aria-pressed={brush.shown === shown}
            onClick={() => change({ ...brush, shown })}
          />
        ))}
      </div>
      <label>
        Per
        <select
          value={brush.who}
          onChange={(e) => change({ ...brush, who: e.target.value })}
        >
          <option value="">Tutto il gruppo</option>
          {people
            .filter((person) => person.role === "player")
            .map((person) => (
              <option key={person.id} value={person.id}>
                {nameOf(person)}
              </option>
            ))}
        </select>
      </label>
      <label>
        Vista dei personaggi
        <select
          value={board.fog.sight}
          disabled={busy}
          onChange={(e) =>
            call("set_sight", {
              scene: board.generation,
              squares: Number(e.target.value),
            })
          }
        >
          {sights.map((n) => (
            <option key={n} value={n}>
              {n ? n * 5 + " ft" : "Spenta"}
            </option>
          ))}
        </select>
      </label>
      {/* Missing on a table older than this page. */}
      {board.fog.dark !== undefined && (
        <IconButton
          icon="moon"
          label="Scena buia"
          tip={
            board.fog.dark
              ? "Scena buia: contano le luci e la scurovisione. Clicca per illuminarla"
              : "Rendi buia la scena: conteranno le luci e la scurovisione"
          }
          aria-pressed={board.fog.dark}
          disabled={busy}
          onClick={() =>
            call("set_dark", { sid: board.fog!.scene, dark: !board.fog!.dark })
          }
        />
      )}
      {board.fog.dark &&
        board.fog.own !== undefined &&
        visions.map(({ key, icon, label, on, off }) => (
          <IconButton
            key={key}
            icon={icon}
            label={label}
            tip={board.fog![key] ? on : off}
            aria-pressed={board.fog![key]}
            disabled={busy}
            onClick={() =>
              call("set_vision", {
                sid: board.fog!.scene,
                [key]: !board.fog![key],
              })
            }
          />
        ))}
      <IconButton
        icon="sun"
        label="Scopri tutto"
        disabled={busy}
        onClick={() => whole(true)}
      />
      <IconButton
        icon="dark"
        label="Copri tutto"
        disabled={busy}
        onClick={() => whole(false)}
      />
      {tiles.failed && (
        <span role="alert">
          I giocatori non ricevono ancora la mappa.{" "}
          <IconButton icon="refresh" label="Riprova" onClick={tiles.retry} />
        </span>
      )}
    </>
  );
}
