import { useCallback, useEffect, useState } from "react";
import type { Fields } from "../../packages/domain/creation";
import {
  d20,
  harm,
  hitDice,
  longRest,
  shortRest,
  spend,
  spendSlot,
} from "../../packages/domain/play";
import { Icon, IconButton } from "./board-icons";
import type { Table } from "./board-table";
import { DiceBar, type Dice } from "./board-dice";
import type { Play } from "./sheet-parts";
import type { Sheet } from "./sheets";
import { readSheets, type Seated } from "./sheet-window";
import "./sheets.css";

/** The sheets of the campaign, read again when the table changes. */
export function useSheets({ db, cid, pulse }: Table) {
  const [sheets, set] = useState<Sheet[]>();
  const [failed, fail] = useState(false);
  const [version, again] = useState(0);
  useEffect(() => {
    let active = true;
    const read = () =>
      void readSheets(db, cid).then((rows) => {
        if (!active) return;
        fail(!rows);
        // A passing failure does not close the sheet in use.
        if (rows) set(rows);
      });
    read();
    const timer = window.setInterval(read, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db, cid, pulse, version]);
  const reload = useCallback(() => again((n) => n + 1), []);
  return { sheets, failed, reload };
}

/** The picture of a character, when its sheet has one. */
export const portraitOf = ({ data }: Sheet) =>
  data.fields.Ritratto?.startsWith("data:image/webp;base64,")
    ? data.fields.Ritratto
    : undefined;

/** Every character one may read, one's own first. */
export function Roster({
  table,
  sheets,
  failed,
  open,
}: {
  table: Table;
  sheets?: Sheet[];
  failed: boolean;
  open: (sheet: Sheet) => void;
}) {
  if (!sheets)
    return failed ? (
      <p role="alert">Schede non disponibili. Riprovo tra poco.</p>
    ) : (
      <p>Caricamento schede…</p>
    );
  if (!sheets.length)
    return (
      <p>
        {table.dm
          ? "In questa campagna non ci sono ancora schede."
          : "Non hai ancora un personaggio in questa campagna. Portane uno dalla sala dei Personaggi."}
      </p>
    );
  return (
    <ul className="roster" aria-label="Personaggi">
      {sheets.map((sheet) => {
        const { fields, origins } = sheet.data;
        const token = table.board?.tokens.find(
          (t) => t.sheet === sheet.sheet_id,
        );
        const hp = sheet.readOnly ? undefined : (token?.hp ?? fields.PF);
        const portrait = portraitOf(sheet);
        return (
          <li key={sheet.sheet_id}>
            <button
              type="button"
              data-tip={"Apri la scheda di " + fields.Nome}
              onClick={() => open(sheet)}
            >
              <span className="counter" aria-hidden="true">
                {portrait ? (
                  <img src={portrait} alt="" />
                ) : (
                  String(fields.Nome ?? "").slice(0, 1)
                )}
              </span>
              <span>
                <b>{fields.Nome}</b>{" "}
                <small>
                  {[
                    [origins?.class?.label ?? fields.Classe, fields.Livello]
                      .filter(Boolean)
                      .join(" "),
                    hp && hp + " PF",
                    sheet.readOnly && "in lettura",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <Icon name="detach" size={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What the table lends to a sheet open in its window: the commands, which reach
 * everyone, and the bar above the pages.
 */
export function tableSheet({
  table,
  dice: shared,
  message,
  sheet,
  last,
  tell,
}: {
  table: Table;
  dice: Dice;
  /** What the table has to say about the last command. */
  message: string;
  sheet: Sheet;
  /** The last roll: the chat may be under this window, or on another screen. */
  last: string;
  tell: (roll: string) => void;
}): Seated {
  const { board, busy, call } = table;
  const dice: Dice = {
    ...shared,
    async roll(spec) {
      const result = await shared.roll(spec);
      if (result) tell(spec.label + " · " + result.total);
      return result;
    },
    async attack(attack) {
      const results = await shared.attack(attack);
      const totals = results.map((result) => result.total);
      if (totals.length) tell(attack.label + " · " + totals.join(", "));
      return results;
    },
  };
  const fields = sheet.data.fields;
  const token = board?.tokens.find((t) => t.sheet === sheet.sheet_id);
  const piece = token?.position ? token.id : undefined;
  const fight = board?.combat;
  const className = sheet.data.origins?.class?.label ?? fields.Classe;
  const name = (label: string) => (piece ? label : fields.Nome + " · " + label);

  const write = (next: Fields, motive: string) =>
    call(
      "save_sheet",
      {
        sid: sheet.sheet_id,
        expected: sheet.revision,
        assignee: sheet.player,
        payload: { ...sheet.data, fields: next },
        motive,
      },
      { refused: "Scheda non salvata. Riprova tra poco." },
    );
  const own: Play = {
    busy,
    check: (label, bonus) =>
      void dice.roll({
        label: name(label),
        formula: d20(bonus),
        kind: label.startsWith("TS ") ? "save" : "check",
        piece,
      }),
    attack: (label, bonus, damage) => {
      const read = harm(damage);
      void dice.attack({
        label: name(label),
        bonus,
        harm: read?.formula,
        type: read?.type,
        piece,
      });
    },
    damage: (label, damage) => {
      const read = harm(damage);
      if (read)
        void dice.roll({
          label: name(label),
          formula: read.formula,
          kind: "damage",
          type: read.type,
          piece,
        });
    },
    points(kind, amount) {
      if (token && fight && !fight.paused)
        return void call("table_points", {
          sid: fight.sid,
          piece: token.id,
          rid: crypto.randomUUID(),
          kind,
          points: amount,
        });
      // Outside a session the sheet alone keeps the count.
      const hp = Number(fields.PF) || 0,
        most = Number(fields["PF massimi"]) || Infinity,
        extra = Math.max(0, Number(fields["PF temporanei"]) || 0);
      void write(
        {
          ...fields,
          ...(kind === "temp"
            ? { "PF temporanei": String(Math.max(extra, amount)) }
            : kind === "heal"
              ? { PF: String(Math.max(hp, Math.min(most, hp + amount))) }
              : {
                  PF: String(Math.max(0, hp - Math.max(0, amount - extra))),
                  "PF temporanei": String(Math.max(0, extra - amount)),
                }),
        },
        { damage: "Danno", heal: "Cura", temp: "PF temporanei" }[kind],
      );
    },
    resource: (index, by) =>
      void write(
        { ...fields, Risorse: spend(fields.Risorse, index, by) },
        by < 0 ? "Risorsa usata" : "Risorsa recuperata",
      ),
    slot: (level, by) =>
      void write(
        spendSlot(fields, level, by),
        (by < 0 ? "Slot usato" : "Slot recuperato") + " · livello " + level,
      ),
    async recover() {
      const { left, formula } = hitDice(fields);
      if (!left || !formula)
        return table.warn("Scrivi il dado vita sulla scheda, ad esempio d8.");
      const result = await dice.roll({
        label: name("Dado vita"),
        formula,
        kind: "roll",
        piece,
      });
      if (!result) return;
      const hp = Number(fields.PF) || 0;
      await write(
        {
          ...fields,
          PF: String(
            Math.max(
              hp,
              Math.min(
                Number(fields["PF massimi"]) || Infinity,
                hp + Math.max(1, result.total),
              ),
            ),
          ),
          "Dadi vita spesi": String(
            (Number(fields["Dadi vita spesi"]) || 0) + 1,
          ),
        },
        "Dado vita speso",
      );
    },
  };
  return {
    sheet,
    play: sheet.readOnly ? undefined : own,
    head: sheet.readOnly ? (
      <p>Scheda di un compagno: la puoi solo leggere.</p>
    ) : (
      <div className="board sheet-table">
        <DiceBar table={table} dice={dice} />
        {!fight?.round && (
          <div className="piece-actions">
            <IconButton
              icon="camp"
              label="Riposo breve"
              disabled={busy}
              onClick={() =>
                write(shortRest(fields, className), "Riposo breve al tavolo")
              }
            />
            <IconButton
              icon="moon"
              label="Riposo lungo"
              disabled={busy}
              onClick={(event) => {
                // The question belongs to the window of the sheet.
                const { defaultView } = event.currentTarget.ownerDocument;
                if (
                  defaultView?.confirm("Riposo lungo per " + fields.Nome + "?")
                )
                  void write(longRest(fields), "Riposo lungo al tavolo");
              }}
            />
          </div>
        )}
        <output>{last}</output>
        {message && <p role="alert">{message}</p>}
      </div>
    ),
  };
}
