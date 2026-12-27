import { IconButton } from "./board-icons";
import type { Snapshot, Step, Token } from "./board-table";

const names: Record<string, string> = {
  start: "inizio dello scontro",
  end: "fine dello scontro",
  order: "ordine dei turni",
  turn: "cambio di turno",
  initiative: "iniziativa azzerata",
  door: "porta",
  roll: "danni assegnati",
  points: "punti ferita di",
  condition: "condizioni di",
  creature: "scheda di",
  put: "arrivo di",
  take: "ritiro di",
  move: "spostamento di",
  sight: "visibilità di",
};

/** What an action was, such as "spostamento di Lira". */
export function stepName({ what, pieces }: Step, tokens: Token[]) {
  const name = names[what] ?? "ultima azione";
  if (!name.endsWith(" di")) return name;
  const one = pieces.length === 1 && tokens.find((t) => t.id === pieces[0]);
  return name + " " + (one ? one.label : pieces.length + " pedine");
}

/** The last action of the table, taken back or repeated by a master. */
export function Steps({
  board,
  disabled,
  back,
}: {
  board: Snapshot;
  disabled: boolean;
  back: (again: boolean) => void;
}) {
  const { undo, redo, tokens } = board;
  return (
    <div className="board-steps" role="group" aria-label="Ultime azioni">
      <IconButton
        icon="undo"
        label="Annulla l’ultima azione"
        tip={
          undo ? "Annulla: " + stepName(undo, tokens) : "Niente da annullare"
        }
        shortcut="Ctrl+Z"
        disabled={disabled || !undo}
        onClick={() => back(false)}
      />
      {redo && (
        <IconButton
          icon="redo"
          label="Ripeti l’azione annullata"
          tip={"Ripeti: " + stepName(redo, tokens)}
          shortcut="Ctrl+Y"
          disabled={disabled}
          onClick={() => back(true)}
        />
      )}
    </div>
  );
}
