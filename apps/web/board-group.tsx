import type { Dice } from "./board-dice";
import { IconButton } from "./board-icons";
import { forPieces, layerItem, layerOf } from "./board-layers";
import { BarActions, lines, type Item, type Popup } from "./board-menu";
import { Conditions, Points } from "./board-piece";
import { sessionOf, type Table, type Token } from "./board-table";
import { packs } from "./board-turns";

export type Group = {
  table: Table;
  dice: Dice;
  pieces: Token[];
  forget: () => void;
};

const wounds =
  ({ table: { board, call }, pieces }: Group) =>
  (kind: string, points: number) =>
    call(
      "group_points",
      {
        sid: sessionOf(board),
        rid: crypto.randomUUID(),
        pieces: pieces.map((t) => t.id),
        kind,
        points,
      },
      { refused: "Controlla il valore e i PF delle pedine scelte." },
    );

/** Everything that can be done with more than one piece. */
export function groupItems(group: Group): Item[] {
  const { table, dice, pieces, forget } = group;
  const { board, busy, call } = table;
  if (!board) return [];
  const ids = pieces.map((t) => t.id);
  const fight = board.combat;
  const ranked = new Set(fight?.order.map((row) => row.id));
  const fresh = ids.filter((id) => !ranked.has(id));
  const aimed = ids.every((id) => dice.targets.includes(id));
  const hidden = pieces.some((t) => !t.position?.shared);
  const engaged = !!fight?.round && fresh.length < ids.length;
  const act = (action: string) =>
    void call("group_pieces", {
      scene: board.generation,
      pieces: ids,
      action,
    });
  // A condition is on the group when everyone has it.
  const shared = (pieces[0]?.conditions ?? []).filter((c) =>
    pieces.every((t) => t.conditions?.some((one) => one.name === c.name)),
  );
  return lines(
    {
      label: aimed ? "Togli dai bersagli" : "Prendi di mira",
      icon: "target",
      menu: true,
      part: "fight",
      checked: aimed,
      run: () =>
        dice.aimAt(
          aimed
            ? dice.targets.filter((id) => !ids.includes(id))
            : [...new Set([...dice.targets, ...ids])],
        ),
    },
    !!sessionOf(board) &&
      fresh.length > 0 && {
        label: fight?.round ? "Entrano nello scontro" : "Tira iniziativa",
        icon: "d20",
        part: "turn",
        hint: String(fresh.length),
        disabled: busy,
        run: () =>
          void call("roll_initiative", {
            sid: sessionOf(board),
            rid: crypto.randomUUID(),
            pieces: fresh,
            style: dice.take(),
          }),
      },
    {
      label: "Punti ferita",
      icon: "hurt",
      menu: true,
      apart: true,
      panel: () => <Points dm busy={busy} write={wounds(group)} />,
    },
    {
      label: "Condizioni",
      icon: "condition",
      part: "state",
      panel: () => (
        <Conditions
          busy={busy}
          present={shared}
          mark={(marking) =>
            call("group_condition", { pieces: ids, ...marking })
          }
        />
      ),
    },
    {
      label: hidden ? "Mostra agli altri" : "Nascondi agli altri",
      icon: hidden ? "eye" : "unseen",
      menu: true,
      part: "sight",
      disabled: busy,
      run: () => act(hidden ? "show" : "hide"),
    },
    layerItem(
      pieces.every((t) => layerOf(t) === layerOf(pieces[0]))
        ? layerOf(pieces[0])
        : undefined,
      forPieces,
      busy,
      (name) => act(name === "pieces" ? "show" : "hide"),
    ),
    {
      label: "Ritira dalla mappa",
      icon: "leave",
      part: "remove",
      disabled: busy || engaged,
      run: () => {
        act("remove");
        forget();
      },
    },
    {
      label: "Elimina le pedine",
      icon: "trash",
      part: "remove",
      danger: true,
      disabled: busy || engaged,
      run: async () => {
        if (
          !confirm(
            `Eliminare ${ids.length} pedine dalla campagna? Le schede dei personaggi restano.`,
          )
        )
          return;
        for (const piece of ids) {
          if (!(await call("remove_piece", { piece })).ok) return;
          // The next piece waits for the lock of the page to be free.
          await new Promise((next) => setTimeout(next));
        }
        forget();
      },
    },
  );
}

/** The chosen pieces, under the map. */
export function GroupBar({
  group,
  open,
}: {
  group: Group;
  open: (popup: Popup) => void;
}) {
  const { pieces, table, forget } = group;
  const items = groupItems(group);
  return (
    <section className="piece-card" aria-label={pieces.length + " pedine"}>
      <div className="who">
        <h3>{pieces.length} pedine</h3>
        <small className="names">
          {packs(pieces)
            .map((one) =>
              one.pieces.length > 1
                ? one.name + " ×" + one.pieces.length
                : one.name,
            )
            .join(", ")}
        </small>
      </div>
      <Points dm busy={table.busy} write={wounds(group)} />
      <BarActions items={items} about={{ list: "group" }} open={open} />
      <IconButton
        className="dismiss"
        icon="close"
        label="Lascia le pedine"
        shortcut="Esc"
        onClick={forget}
      />
    </section>
  );
}
