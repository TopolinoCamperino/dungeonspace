import { useEffect, useState } from "react";
import { has } from "../../packages/domain/tiles";
import { box, inks, type Sign } from "../../packages/domain/plan-edit";
import { useTilesPath } from "./board-fog";
import { Icon, IconButton, type IconName } from "./board-icons";
import { BarActions, lines, type Item, type Popup } from "./board-menu";
import { extent } from "./board-map";
import { tip } from "./editor-paint";
import type { Layer, Mark, Prop, Snapshot, Table, Token } from "./board-table";

/** From the bottom to the top, with who sees them. */
export const layers = {
  over: ["Sopra", "roof", "Copre le pedine, lo vedono tutti"],
  master: ["Master", "unseen", "Lo vedi solo tu"],
  pieces: ["Pedine", "pawn", "Le vedono tutti"],
  map: ["Mappa", "scene", "Sotto le pedine, lo vedono tutti"],
} as const satisfies Record<Layer, readonly [string, IconName, string]>;
export const layerNames = Object.keys(layers) as Layer[];
/** Texts and pictures never lie among the pieces, where they would be in the way. */
const forProps = layerNames.filter((name) => name !== "pieces");

export const layerOf = (piece: Token): Layer =>
  piece.position?.shared ? "pieces" : "master";
/** The same command for everything that lies on the map. */
export const layerItem = (
  /** Missing when the chosen things are not all on one. */
  now: Layer | undefined,
  allowed: readonly Layer[],
  disabled: boolean,
  move: (layer: Layer) => void,
): Item => ({
  label: "Cambia layer",
  icon: "layers",
  part: "sight",
  items: allowed.map((name) => ({
    label: layers[name][0],
    icon: layers[name][1],
    hint: name === "master" ? "solo tu" : "tutti",
    checked: name === now,
    disabled,
    run: () => name !== now && move(name),
  })),
});
/** A piece is shown to the others, or it is not. */
export const forPieces = ["pieces", "master"] as const;
export const markName = (mark: Mark) => {
  const { shape, length, width, height } = mark;
  const size = (shape === "Misura" ? extent(mark) : length) * 5;
  const second =
    shape === "Cilindro" ? height : shape === "Linea" ? width : undefined;
  return `${shape} ${size}${second ? " × " + second * 5 : ""} ft`;
};
export const propName = ({ body }: Prop) => body.split("\n")[0];

/** True for a piece that the whole group sees where it is. */
export function inSight({ fog }: Snapshot, { position, size = 1 }: Token) {
  if (!position?.shared) return false;
  if (!fog) return true;
  for (let i = 0; i < size * size; i++) {
    const x = Math.floor((position.x + (i % size)) / fog.unit),
      y = Math.floor((position.y + Math.floor(i / size)) / fog.unit);
    if (x < fog.cols && y < fog.rows && has(fog.seen ?? "", y * fog.cols + x))
      return true;
  }
  return false;
}

/** The size in squares of a text whose letters are this tall. */
function measured(body: string, tall: number) {
  const rows = body.split("\n");
  const long = Math.max(...rows.map((row) => row.length));
  return {
    w: Math.min(60, (long * 0.46 + 0.7) * tall),
    h: Math.min(60, (rows.length * 1.15 + 0.35) * tall),
  };
}
const tallOf = ({ h, body }: Prop) =>
  h / (body.split("\n").length * 1.15 + 0.35);

const pictures = new Map<string, string>();
/** A picture never changes: it is asked once. */
function usePicture({ db, cid }: Pick<Table, "db" | "cid">, prop: Prop) {
  const [, again] = useState(0);
  const known = pictures.get(prop.id);
  useEffect(() => {
    if (!prop.image || known) return;
    let active = true;
    let timer: number | undefined;
    const ask = async (wait: number) => {
      const { data } = await db.rpc("prop_picture", { cid, prop: prop.id });
      if (typeof data === "string") pictures.set(prop.id, data);
      if (!active) return;
      if (typeof data === "string") again((n) => n + 1);
      else timer = window.setTimeout(() => ask(wait * 2), wait);
    };
    void ask(2000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [db, cid, prop.id, prop.image, known]);
  return known;
}

function Thing({
  table,
  prop,
  selected,
  opacity,
}: {
  table: Table;
  prop: Prop;
  selected: boolean;
  opacity: number;
}) {
  const picture = usePicture(table, prop);
  const { x, y, w, h, body, image, drawing } = prop;
  const tall = tallOf(prop);
  const ink = drawing && inks[drawing.c];
  return (
    <g
      data-prop={prop.id}
      className={
        "prop" + (image ? "" : " words") + (selected ? " selected" : "")
      }
      transform={`translate(${x} ${y})`}
      opacity={opacity}
    >
      {image ? (
        picture && (
          <image
            href={picture}
            width={w}
            height={h}
            preserveAspectRatio="none"
            aria-label={body}
          />
        )
      ) : drawing?.pts ? (
        <Drawn {...{ drawing, w, h, body }} />
      ) : (
        <>
          <rect className="plate" width={w} height={h} rx={0.2 * tall} />
          {body.split("\n").map((row, i) => (
            <text
              key={i}
              x={w / 2}
              y={(i * 1.15 + 1.05) * tall}
              textAnchor="middle"
              fontSize={tall}
              style={ink ? { fill: ink } : undefined}
            >
              {row}
            </text>
          ))}
        </>
      )}
      {selected && <rect className="frame" width={w} height={h} />}
    </g>
  );
}

/** A sign made in the editor of the map. */
function Drawn({
  drawing: { t, c, pts },
  w,
  h,
  body,
}: Pick<Prop, "w" | "h" | "body"> & { drawing: Sign["drawing"] }) {
  const points = pts!.map(([u, v]) => ({ x: u * w, y: v * h }));
  if (points.length < 2) return null;
  const [a, b] = points;
  const path = (list: { x: number; y: number }[]) =>
    "M" + list.map(({ x, y }) => x + " " + y).join("L");
  return (
    <path
      role="img"
      aria-label={body}
      d={
        t === "area"
          ? path(box({ a, b })) + "Z"
          : path(points) + (t === "arrow" ? path(tip(a, b, 0.4)) : "")
      }
      fill={t === "area" ? inks[c] + "44" : "none"}
      stroke={inks[c]}
      strokeWidth={0.1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** The texts and the pictures of one layer. */
export function Props({
  table,
  board,
  layer,
  selected,
  opacity,
  clip,
  moved,
}: {
  table: Table;
  board: Snapshot;
  layer: Layer;
  selected: string;
  opacity: (prop: Prop) => number;
  /** Only where the map is discovered. */
  clip: boolean;
  /** The one being pulled, and where. */
  moved?: { id: string; x: number; y: number } | null;
}) {
  const list = board.props?.filter((prop) => prop.layer === layer);
  if (!list?.length) return null;
  return (
    <g clipPath={clip ? "url(#lit)" : undefined} pointerEvents="none">
      <g transform={`scale(${board.step})`}>
        {list.map((prop) => (
          <Thing
            key={prop.id}
            table={table}
            prop={moved?.id === prop.id ? { ...prop, ...moved } : prop}
            selected={prop.id === selected}
            opacity={opacity(prop)}
          />
        ))}
      </g>
    </g>
  );
}

/** What the players know of the map, to cut what goes past it. */
export function Lit({ board }: { board: Snapshot }) {
  return (
    <clipPath id="lit">
      <path d={useTilesPath(board, "", true)} />
    </clipPath>
  );
}

/** The one on top under a point given in squares. */
export const propAt = (
  props: Prop[] | undefined,
  layer: Layer,
  at: { x: number; y: number },
) =>
  props?.findLast(
    ({ x, y, w, h, ...prop }) =>
      prop.layer === layer &&
      at.x >= x &&
      at.y >= y &&
      at.x < x + w &&
      at.y < y + h,
  );

/** Small enough for the database, whatever the browser can write. */
async function shrink(file: File) {
  const image = await createImageBitmap(file);
  const { width, height } = image;
  try {
    for (const most of [1024, 768, 512, 320]) {
      const scale = Math.min(1, most / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      // Where webp is unknown this is a png, which keeps what is transparent.
      for (const quality of [0.86, 0.7]) {
        const picture = canvas.toDataURL("image/webp", quality);
        if (picture.length <= 400000) return { picture, ratio: height / width };
      }
    }
  } finally {
    image.close();
  }
  throw Error("Immagine troppo grande");
}

/** Writes a text or lays a picture. With a prop it changes the text. */
export function PropForm({
  table,
  kind,
  prop,
  layer,
  at,
  done,
}: {
  table: Table;
  kind: "text" | "image";
  prop?: Prop;
  layer: Layer;
  /** The middle of what is added, in squares. */
  at: { x: number; y: number };
  done: (id?: string, layer?: Layer) => void;
}) {
  const { board, busy, call } = table;
  const [problem, tell] = useState("");
  // From the pieces a text starts hidden: showing it is a choice.
  const first = layer === "pieces" ? "master" : layer;
  async function send(data: FormData) {
    if (!board) return;
    tell("");
    const on = (data.get("layer") as Layer | null) ?? first;
    let body = String(data.get("body") ?? "").trim(),
      picture: string | null = null,
      size = measured(body, prop ? tallOf(prop) : 0.6);
    if (kind === "image") {
      const file = data.get("file") as File;
      try {
        const made = await shrink(file);
        picture = made.picture;
        // Four squares on the longest side, to be changed on the map.
        size = {
          w: Math.max(0.2, 4 / Math.max(1, made.ratio)),
          h: Math.max(0.2, 4 * Math.min(1, made.ratio)),
        };
      } catch {
        return tell("Immagine non leggibile o troppo grande.");
      }
      body = file.name.replace(/\.\w+$/, "").trim() || "Immagine";
    }
    if (prop) {
      const { ok } = await call("edit_prop", { prop: prop.id, body, ...size });
      if (ok) done();
      return;
    }
    const { ok, data: id } = await call(
      "add_prop",
      {
        scene: board.generation,
        layer: on,
        x: Math.max(0, Math.round((at.x - size.w / 2) * 2) / 2),
        y: Math.max(0, Math.round((at.y - size.h / 2) * 2) / 2),
        ...size,
        body,
        picture,
      },
      {
        refused:
          "Contenuto non aggiunto: sulla mappa o nella campagna ce ne sono già troppi.",
      },
    );
    if (ok) done(String(id), on);
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send(new FormData(event.currentTarget));
      }}
    >
      {kind === "text" ? (
        <label>
          Testo
          <textarea
            name="body"
            required
            rows={3}
            maxLength={500}
            defaultValue={prop?.body}
          />
        </label>
      ) : (
        <label>
          Immagine
          <input
            name="file"
            type="file"
            required
            accept="image/png,image/jpeg,image/webp"
          />
        </label>
      )}
      {problem && <p role="alert">{problem}</p>}
      {!prop && (
        <label>
          Layer
          <select name="layer" defaultValue={first}>
            {forProps.map((name) => (
              <option key={name} value={name}>
                {layers[name][0]} · {layers[name][2].toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      )}
      <IconButton
        type="submit"
        icon="check"
        label={prop ? "Salva testo" : "Aggiungi alla mappa"}
        disabled={busy}
      />
    </form>
  );
}

/** Everything that can be done with a text or a picture. */
export function propItems(
  table: Table,
  prop: Prop,
  /** After a change of layer, or when it is gone. */
  follow: (layer?: Layer) => void,
): Item[] {
  const { busy, call } = table;
  const { id, x, y, w, h, image } = prop;
  const edit = (change: object) => call("edit_prop", { prop: id, ...change });
  const size = (more: number) => {
    // A picture grows by a square, a text by a fifth. The middle stays still.
    const k = image
      ? Math.max(0.5, Math.max(w, h) + more) / Math.max(w, h)
      : more > 0
        ? 1.2
        : 1 / 1.2;
    void edit({
      w: w * k,
      h: h * k,
      x: x - (w * (k - 1)) / 2,
      y: y - (h * (k - 1)) / 2,
    });
  };
  return lines(
    layerItem(
      prop.layer,
      forProps,
      busy,
      (name) => void edit({ layer: name }).then(({ ok }) => ok && follow(name)),
    ),
    !image &&
      !prop.drawing?.pts && {
        label: "Modifica testo",
        icon: "write",
        part: "shape",
        panel: (close) => (
          <PropForm
            table={table}
            kind="text"
            prop={prop}
            layer={prop.layer}
            at={prop}
            done={close}
          />
        ),
      },
    {
      label: "Più piccolo",
      icon: "minus",
      part: "shape",
      disabled: busy || Math.min(w, h) < 0.4 || Math.max(w, h) <= 0.5,
      run: () => size(-1),
    },
    {
      label: "Più grande",
      icon: "plus",
      part: "shape",
      disabled: busy || Math.max(w, h) >= 50,
      run: () => size(1),
    },
    {
      label: "Elimina",
      icon: "trash",
      part: "remove",
      apart: true,
      danger: true,
      disabled: busy,
      run: () => {
        if (confirm("Eliminare «" + propName(prop) + "» dalla mappa?"))
          void call("drop_prop", { prop: id }).then(({ ok }) => ok && follow());
      },
    },
  );
}

/** Everything that can be done with one drawing fixed on the map. */
export function markItems(
  { busy, call }: Table,
  mark: Mark,
  follow: (layer?: Layer) => void,
): Item[] {
  const marks = [mark.id];
  return [
    layerItem(
      mark.layer ?? "pieces",
      layerNames,
      busy,
      (layer) =>
        void call("move_sketches", { marks, layer }).then(
          ({ ok }) => ok && follow(layer),
        ),
    ),
    {
      label: "Togli il disegno",
      icon: "trash",
      part: "remove",
      danger: true,
      disabled: busy,
      run: () =>
        void call("unpin_sketches", { marks }).then(({ ok }) => ok && follow()),
    },
  ];
}

/** The chosen text, picture or drawing, under the map. */
export function ThingBar({
  kind,
  name,
  layer,
  about,
  items,
  open,
  forget,
}: {
  kind: string;
  name: string;
  layer: Layer;
  /** What the menu regards. */
  about: Pick<Popup, "prop" | "mark">;
  items: Item[];
  open: (popup: Popup) => void;
  forget: () => void;
}) {
  return (
    <section className="piece-card" aria-label={kind + " " + name}>
      <div className="who">
        <h3>{name}</h3>
        <small>
          Layer {layers[layer][0]} · {layers[layer][2].toLowerCase()}
        </small>
      </div>
      <BarActions items={items} about={about} open={open} />
      <IconButton
        className="dismiss"
        icon="close"
        label="Lascia il contenuto"
        shortcut="Esc"
        onClick={forget}
      />
    </section>
  );
}

/** Chooses the layer to work on, and what the master keeps on screen. */
export function LayerPanel({
  board,
  layer,
  choose,
  veiled,
  veil,
  pick,
  walls,
  glance,
}: {
  board: Snapshot;
  layer: Layer;
  choose: (layer: Layer) => void;
  /** Layers taken off the screen of this master alone. */
  veiled: Layer[];
  veil: (layers: Layer[]) => void;
  pick: (id: string) => void;
  /** Opens walls, doors and lights, to change them while playing. */
  walls: () => void;
  /** Looks at the map as the group does. */
  glance: () => void;
}) {
  const count = (name: Layer) =>
    board.tokens.filter((t) => t.position && layerOf(t) === name).length +
    (board.props ?? []).filter((prop) => prop.layer === name).length +
    (board.marks ?? []).filter((mark) => (mark.layer ?? "pieces") === name)
      .length;
  const here = [
    ...(board.props ?? [])
      .filter((prop) => prop.layer === layer)
      .map((prop) => ({ id: prop.id, name: propName(prop) })),
    ...(board.marks ?? [])
      .filter((mark) => (mark.layer ?? "pieces") === layer)
      .map((mark) => ({ id: mark.id, name: markName(mark) })),
  ];
  return (
    <div className="layers">
      <ul>
        {layerNames.map((name) => {
          const [title, icon, who] = layers[name];
          const off = veiled.includes(name);
          return (
            <li key={name}>
              <button
                type="button"
                className="layer"
                aria-pressed={name === layer}
                onClick={() => choose(name)}
              >
                <Icon name={icon} size={20} />
                <span>
                  {title}
                  <small>{who}</small>
                </span>
                <small>{count(name) || ""}</small>
              </button>
              <IconButton
                icon={off ? "unseen" : "eye"}
                label={"Mostra il layer " + title + " sul tuo schermo"}
                aria-pressed={!off}
                onClick={() =>
                  veil(
                    off
                      ? veiled.filter((one) => one !== name)
                      : [...veiled, name],
                  )
                }
              />
            </li>
          );
        })}
        <li>
          <button type="button" className="layer" onClick={walls}>
            <Icon name="wall" size={20} />
            <span>
              Editor
              <small>Sposta muri, porte e luci mentre giocate</small>
            </span>
          </button>
        </li>
      </ul>
      <p>L’occhio vale solo per il tuo schermo.</p>
      {here.length > 0 && (
        <div className="chips" role="group" aria-label="Contenuti del layer">
          {here.map(({ id, name }) => (
            <button key={id} type="button" onClick={() => pick(id)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="strike" onClick={glance}>
        <Icon name="group" size={20} />
        <span>Guarda come il gruppo</span>
      </button>
    </div>
  );
}
