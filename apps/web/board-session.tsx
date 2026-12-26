import { useCallback, useEffect, useState } from "react";
import { longRest, shortRest } from "../../packages/domain/play";
import { IconButton } from "./board-icons";
import { nameOf, type Table } from "./board-table";
import { readSheets } from "./sheet-window";

type Sitting = {
  id: string;
  starts: string;
  link: string | null;
  notes: string | null;
  status: "planned" | "active" | "paused" | "closed";
  summary: string | null;
};
export type Sittings = {
  rows: Sitting[];
  live?: Sitting;
  paused?: Sitting;
  start: () => void;
  change: (sitting: Sitting, to: string, recap?: string) => Promise<boolean>;
};
const labels = {
  planned: "Pianificata",
  active: "In corso",
  paused: "Sospesa",
  closed: "Conclusa",
};
const when = (row: Sitting) =>
  new Date(row.starts).toLocaleString("it-IT", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function useSittings(table: Table): Sittings {
  const { db, cid, call, pulse } = table;
  const [rows, set] = useState<Sitting[]>([]);
  useEffect(() => {
    let active = true;
    void db.rpc("session_list", { cid }).then(({ data, error }) => {
      if (active && !error && Array.isArray(data)) set(data);
    });
    return () => {
      active = false;
    };
  }, [db, cid, pulse]);
  const change = useCallback(
    async (sitting: Sitting, to: string, recap?: string) =>
      (
        await call("change_session", {
          sid: sitting.id,
          previous: sitting.status,
          destination: to,
          recap: recap ?? null,
        })
      ).ok,
    [call],
  );
  const live = rows.find((row) => row.status === "active"),
    paused = rows.find((row) => row.status === "paused");
  return {
    rows,
    live,
    paused,
    change,
    async start() {
      // The one in the calendar for today comes before a new one.
      const due = rows.find(
        (row) =>
          row.status === "planned" &&
          Math.abs(Date.parse(row.starts) - Date.now()) < 12 * 3600e3,
      );
      const next = paused ?? due;
      if (next) return void (await change(next, "active"));
      const { ok, data } = await call("schedule_session", {
        starts_at: new Date().toISOString(),
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        meeting: "",
        memo: "",
      });
      if (ok)
        await call("change_session", {
          sid: data,
          previous: "planned",
          destination: "active",
          recap: null,
        });
    },
  };
}

const deeds: Record<string, string> = {
  initiative: "Iniziativa",
  attack: "Attacco",
  damage: "Danno",
  heal: "Cura",
  temp: "PF temporanei",
  correction: "PF impostati",
  concentration: "Concentrazione",
  mastery: "Maestria",
  reaction: "Reazione",
  resource: "Risorsa",
};

function Log({ table, sid }: { table: Table; sid: string }) {
  const { db, cid, pulse, board } = table;
  const [rows, set] = useState<
    {
      piece: string | null;
      kind: string;
      points: number;
      reason: string;
      seq: number;
    }[]
  >([]);
  useEffect(() => {
    let active = true;
    void db.rpc("combat_log", { cid, sid }).then(({ data, error }) => {
      if (active && !error && Array.isArray(data)) set(data);
    });
    return () => {
      active = false;
    };
  }, [db, cid, sid, pulse]);
  if (!rows.length) return <p>Il registro è vuoto.</p>;
  return (
    <ol className="session-log">
      {rows.slice(0, 200).map((row) => (
        <li key={row.seq}>
          {board?.tokens.find((t) => t.id === row.piece)?.label ??
            "Pedina ritirata"}{" "}
          · {deeds[row.kind] ?? row.kind} {row.points}
          {!["Tavolo", "Mappa di campagna", "Iniziativa tirata"].includes(
            row.reason,
          ) && " · " + row.reason}
        </li>
      ))}
    </ol>
  );
}

export function SessionPanel({
  table,
  sittings,
}: {
  table: Table;
  sittings: Sittings;
}) {
  const { db, cid, dm, busy, call, people, board } = table;
  const { rows, live, paused } = sittings;
  const [open, read] = useState(false);
  const [resting, rest] = useState("");
  const now = live ?? paused;
  const planned = rows.filter((row) => row.status === "planned");
  const fighting = !!board?.combat?.round;

  async function restAll(long: boolean) {
    const name = long ? "Riposo lungo" : "Riposo breve";
    if (!confirm(name + " per tutti i personaggi del gruppo?")) return;
    rest("Riposo in corso…");
    const players = new Set(
      people.filter((p) => p.role === "player").map((p) => p.id),
    );
    const sheets = await readSheets(db, cid);
    const failed: string[] = [];
    for (const sheet of sheets ?? []) {
      if (!players.has(sheet.player)) continue;
      const fields = long
        ? longRest(sheet.data.fields)
        : shortRest(sheet.data.fields, sheet.data.origins?.class?.label);
      const { ok } = await call("save_sheet", {
        sid: sheet.sheet_id,
        expected: sheet.revision,
        assignee: sheet.player,
        payload: { ...sheet.data, fields },
        motive: name + " del gruppo",
      });
      if (!ok) failed.push(sheet.data.fields.Nome);
      await new Promise((next) => setTimeout(next));
    }
    if (sheets && !failed.length)
      await call(
        "post_message",
        {
          rid: crypto.randomUUID(),
          body:
            name +
            " per tutto il gruppo." +
            (long ? "" : " Ognuno può spendere i dadi vita dalla scheda."),
          style: "normal",
          hidden: false,
        },
        { quiet: true },
      );
    rest(
      !sheets
        ? "Schede non disponibili. Riprova."
        : failed.length
          ? "Da ripetere per " + failed.join(", ") + "."
          : name + " completato.",
    );
  }

  return (
    <div className="session-panel">
      <h3>
        {now ? "Sessione " + labels[now.status].toLowerCase() : "Sessione"}
      </h3>
      {now ? (
        <>
          <p>{when(now)}</p>
          {now.link?.startsWith("https://") && (
            <p>
              <a href={now.link} target="_blank" rel="noopener noreferrer">
                Apri la chiamata
              </a>
            </p>
          )}
          {dm && now.notes && <p className="notes">{now.notes}</p>}
        </>
      ) : (
        <p>Nessuna sessione in corso.</p>
      )}
      {dm && (
        <div className="piece-actions">
          {live ? (
            <IconButton
              icon="pause"
              label="Sospendi"
              disabled={busy}
              onClick={() => sittings.change(live, "paused")}
            />
          ) : (
            <IconButton
              className="turn-primary"
              icon="play"
              label={paused ? "Riprendi la sessione" : "Inizia la sessione"}
              disabled={busy}
              onClick={sittings.start}
            />
          )}
        </div>
      )}
      {dm && live && (
        <details>
          <summary>Concludi la sessione</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const recap = String(
                new FormData(e.currentTarget).get("recap"),
              ).trim();
              if (recap) void sittings.change(live, "closed", recap);
            }}
          >
            <label>
              Riepilogo per tutto il gruppo
              <textarea name="recap" required maxLength={4000} rows={6} />
            </label>
            {fighting && (
              <p>Lo scontro aperto finisce insieme alla sessione.</p>
            )}
            <button disabled={busy}>Concludi</button>
          </form>
        </details>
      )}
      {dm && (
        <>
          <h3>Riposi del gruppo</h3>
          <div className="piece-actions">
            <IconButton
              icon="camp"
              label="Riposo breve"
              disabled={busy || fighting}
              onClick={() => void restAll(false)}
            />
            <IconButton
              icon="moon"
              label="Riposo lungo"
              disabled={busy || fighting}
              onClick={() => void restAll(true)}
            />
          </div>
          {resting && <p role="status">{resting}</p>}
        </>
      )}
      <h3>Al tavolo</h3>
      <ul className="people">
        {people.map((person) => (
          <li key={person.id} data-online={person.online}>
            {nameOf(person)}
            <small>
              {[
                person.role === "player" ? "Giocatore" : "Master",
                person.online ? "collegato" : "assente",
              ].join(" · ")}
            </small>
          </li>
        ))}
      </ul>
      {dm && now && (
        <details onToggle={(e) => read(e.currentTarget.open)}>
          <summary>Registro della sessione</summary>
          {open && <Log table={table} sid={now.id} />}
        </details>
      )}
      {planned.length > 0 && (
        <>
          <h3>In calendario</h3>
          {planned.map((row) => (
            <p key={row.id}>
              {when(row)}{" "}
              {dm && !live && (
                <IconButton
                  icon="play"
                  label="Avvia"
                  disabled={busy}
                  onClick={() => sittings.change(row, "active")}
                />
              )}
            </p>
          ))}
        </>
      )}
      {rows
        .filter((row) => row.status === "closed" && row.summary)
        .slice(-1)
        .map((row) => (
          <details key={row.id}>
            <summary>Nella sessione precedente</summary>
            <p>{when(row)}</p>
            <p className="notes">{row.summary}</p>
          </details>
        ))}
    </div>
  );
}
