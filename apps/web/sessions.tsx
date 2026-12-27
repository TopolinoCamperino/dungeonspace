import { Relic } from "./relics";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { when } from "./schedule";
type Row = {
  id: string;
  starts: string;
  link: string | null;
  notes: string | null;
  status: "planned" | "active" | "paused" | "closed";
  summary: string | null;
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
      if (error) warn("Modifica non riuscita. Controlla i dati e riprova.");
      else {
        form?.reset();
        onChange?.();
      }
    } finally {
      wait(false);
      reload((n) => n + 1);
    }
  }
  return (
    <details>
      <summary>
        <Relic name="sessioni" />
        Sessioni
      </summary>
      {error && <p role="alert">{error}</p>}
      {dm && <p>Al tavolo la avvii, la metti in pausa e la concludi.</p>}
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
          {sources.length > 0 && (
            <fieldset>
              <legend>Fonti della sessione</legend>
              {sources.map((s, i) => (
                <label key={JSON.stringify(s)}>
                  <input type="checkbox" name="sources" value={i} />
                  {s.source} · v{s.version}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            Inizio
            <input required type="datetime-local" name="starts" />
          </label>
          <label>
            Link della chiamata
            <input
              type="url"
              pattern="https://.+"
              name="meeting"
              placeholder="https://"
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
        return (
          <section key={r.id}>
            <h3>
              {labels[r.status]} · {when(r.starts)}
            </h3>
            {r.sources.length > 0 && (
              <small>
                {r.sources.map((s) => s.source + " v" + s.version).join(", ")}
              </small>
            )}
            {r.link && r.link.startsWith("https://") && (
              <p>
                <a href={r.link} target="_blank" rel="noopener noreferrer">
                  Apri chiamata
                </a>
              </p>
            )}
            {dm && r.notes && <p>Note master · {r.notes}</p>}
            {r.summary && <p>{r.summary}</p>}
          </section>
        );
      })}
    </details>
  );
}
