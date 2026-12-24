import { Relic } from "./relics";
import { Combat } from "./combat";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Row = {
  id: string;
  starts: string;
  zone: string;
  link: string | null;
  notes: string | null;
  status: "planned" | "active" | "paused" | "closed";
  summary: string | null;
  rules: string;
  sources: { source: string; version: string }[];
};
const labels = {
  planned: "Pianificata",
  active: "In corso",
  paused: "Sospesa",
  closed: "Conclusa",
};
export function Sessions({
  onChange,
  db,
  cid,
  dm,
}: {
  onChange?: () => void;
  db: SupabaseClient;
  cid: string;
  dm: boolean;
}) {
  const [sources, options] = useState<Row["sources"]>([]);
  const [rows, set] = useState<Row[]>([]),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [version, reload] = useState(0);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  useEffect(() => {
    let active = true;
    const refresh = () => reload((n) => n + 1);
    if (dm)
      void db.rpc("session_options", { cid }).then(({ data }) => {
        if (active) options(Array.isArray(data) ? data : []);
      });
    void db.rpc("session_list", { cid }).then(({ data, error }) => {
      if (active) {
        set(Array.isArray(data) ? data : []);
        if (error) warn("Calendario non disponibile.");
      }
    });
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [db, cid, version, dm]);
  async function save(method: string, args: object, form?: HTMLFormElement) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc(method, { cid, ...args });
      if (error)
        warn("Modifica non riuscita. Controlla i dati e la sessione attiva.");
      else {
        form?.reset();
        onChange?.();
      }
    } finally {
      wait(false);
      reload((n) => n + 1);
    }
  }
  const next = rows.find(
    (r) => r.status === "planned" && Date.parse(r.starts) >= Date.now(),
  );
  return (
    <details>
      <summary>
        <Relic name="sessioni" />
        Sessioni
        {next ? " · " + new Date(next.starts).toLocaleString("it-IT") : ""}
      </summary>
      <button onClick={() => reload((n) => n + 1)}>Aggiorna calendario</button>
      {error && <p role="alert">{error}</p>}
      {dm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            const starts = new Date(String(d.get("starts")));
            if (!Number.isFinite(+starts)) {
              warn("Data non valida.");
              return;
            }
            void save(
              "schedule_with_sources",
              {
                starts_at: starts.toISOString(),
                tz,
                meeting: d.get("meeting"),
                memo: d.get("memo"),
                choices: d.getAll("sources").map((i) => sources[Number(i)]),
              },
              form,
            );
          }}
        >
          <fieldset>
            <legend>Regole dnd-2024 · fonti abilitate</legend>
            {sources.length === 0 && (
              <p>Sessione manuale senza fonti aggiuntive.</p>
            )}
            {sources.map((s, i) => (
              <label key={JSON.stringify(s)}>
                <input type="checkbox" name="sources" value={i} />
                {s.source} · v{s.version}
              </label>
            ))}
          </fieldset>
          <label>
            Inizio · {tz}
            <input required type="datetime-local" name="starts" />
          </label>
          <label>
            Chiamata HTTPS
            <input
              type="url"
              pattern="https://.+"
              name="meeting"
              maxLength={500}
            />
          </label>
          <label>
            Note riservate al master
            <textarea name="memo" maxLength={4000} />
          </label>
          <button disabled={busy}>Pianifica sessione</button>
        </form>
      )}
      {rows.map((r) => {
        const change = (destination: string, recap?: string) =>
          save("change_session", {
            sid: r.id,
            previous: r.status,
            destination,
            recap: recap ?? null,
          });
        return (
          <section key={r.id}>
            <h3>
              {labels[r.status]} · {new Date(r.starts).toLocaleString("it-IT")}{" "}
              ({tz})
            </h3>
            <small>
              {r.rules} · {r.zone}{" "}
              {r.sources.map((s) => s.source + " v" + s.version).join(", ")}
            </small>
            {r.link && r.link.startsWith("https://") && (
              <p>
                <a href={r.link} target="_blank" rel="noopener noreferrer">
                  Apri chiamata
                </a>
              </p>
            )}
            {dm && r.notes && <p>Note master · {r.notes}</p>}
            {dm && r.status !== "planned" && (
              <Combat
                db={db}
                cid={cid}
                sid={r.id}
                active={r.status === "active"}
              />
            )}
            {r.summary && <p>{r.summary}</p>}
            {dm &&
              r.status !== "closed" &&
              (r.status === "active" ? (
                <>
                  <button disabled={busy} onClick={() => change("paused")}>
                    Sospendi
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      const s = prompt(
                        "Riepilogo da condividere con la campagna",
                      );
                      if (s?.trim()) void change("closed", s.trim());
                    }}
                  >
                    Concludi
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => change("active")}>
                  {r.status === "planned" ? "Avvia" : "Riprendi"}
                </button>
              ))}
          </section>
        );
      })}
    </details>
  );
}
