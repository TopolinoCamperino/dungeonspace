import { reveal } from "./reveal";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
type Doc = {
  id: string;
  kind: "diary" | "document" | "scene";
  title: string;
  body: string;
  shared: boolean;
  recipient: string | null;
};
const labels = {
  diary: "Diario",
  document: "Documento",
  scene: "Cambio scena",
};
export function Journal({
  embedded,
  cid,
  db,
  players,
  dm,
}: {
  embedded?: boolean;
  cid: string;
  db: SupabaseClient;
  players: string[];
  dm: boolean;
}) {
  const [viewer, select] = useState(""),
    [entries, set] = useState<Doc[]>(),
    [version, reload] = useState(0),
    [active, toggle] = useState(false),
    [busy, wait] = useState(false),
    [readError, fail] = useState(false),
    [error, warn] = useState("");
  useEffect(() => {
    if (!active) return;
    let current = true;
    const refresh = () => reload((n) => n + 1);
    void db
      .rpc("read_journal", { cid, preview: viewer || null })
      .then(({ data, error }) => {
        if (current) {
          fail(!!error);
          set(Array.isArray(data) ? data : []);
        }
      });
    const timer = setInterval(refresh, 20000);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [db, cid, viewer, active, version]);
  async function save(method: string, args: object, form?: HTMLFormElement) {
    if (busy) return;
    warn("");
    wait(true);
    try {
      const { error } = await db.rpc(method, { cid, ...args });
      if (error) {
        warn(
          form
            ? "Salvataggio non confermato. Controlla il diario prima di riprovare."
            : "Revoca non confermata. Controlla la visibilità della voce.",
        );
      } else {
        form?.reset();
        reload((n) => n + 1);
      }
    } finally {
      wait(false);
    }
  }
  const options = players.map((p) => (
    <option key={p} value={p}>
      {p}
    </option>
  ));
  return (
    <details
      open={embedded}
      id="diario"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        fail(false);
        set(undefined);
      }}
    >
      <summary>Diario e documenti</summary>
      {embedded === undefined && (
        <button type="button" onClick={() => reveal("chat")}>
          Vai alla chat
        </button>
      )}
      {dm && (
        <label>
          Anteprima
          <select
            disabled={busy}
            value={viewer}
            onChange={(e) => {
              fail(false);
              set(undefined);
              select(e.target.value);
            }}
          >
            <option value="">Master</option>
            {options}
          </select>
        </label>
      )}
      {dm && (
        <form
          style={viewer ? { display: "none" } : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            if (viewer) return;
            const form = e.currentTarget,
              d = new FormData(form),
              target = d.get("viewer");
            void save(
              "write_journal",
              {
                category: d.get("kind"),
                heading: d.get("title"),
                content: d.get("body"),
                everyone: target === "all",
                viewer: target === "all" || !target ? null : target,
              },
              form,
            );
          }}
        >
          <label>
            Tipo
            <select disabled={busy} name="kind">
              {Object.entries(labels).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Titolo
            <input readOnly={busy} name="title" maxLength={150} required />
          </label>
          <label>
            Testo
            <textarea readOnly={busy} name="body" maxLength={16000} required />
          </label>
          <label>
            Visibilità
            <select disabled={busy} name="viewer">
              <option value="">Solo master</option>
              <option value="all">Tutta la campagna</option>
              {options}
            </select>
          </label>
          <button disabled={busy}>Registra voce</button>
        </form>
      )}
      {error && !viewer && <p role="alert">{error}</p>}
      {readError ? (
        <p role="alert">Diario non disponibile. Riprova tra poco.</p>
      ) : !entries ? (
        <p>Caricamento del diario…</p>
      ) : (
        entries.length === 0 && <p>Non ci sono voci da mostrare.</p>
      )}
      {entries?.map((d) => (
        <section key={d.id}>
          <small>
            {labels[d.kind]} ·{" "}
            {d.shared ? "Campagna" : (d.recipient ?? "Solo master")}
          </small>
          <h3>{d.title}</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{d.body}</p>
          {dm && !viewer && (d.shared || d.recipient) && (
            <button
              disabled={busy}
              onClick={() => save("hide_journal", { doc: d.id })}
            >
              Revoca condivisione
            </button>
          )}
        </section>
      ))}
    </details>
  );
}
