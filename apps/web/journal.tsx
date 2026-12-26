import { Relic } from "./relics";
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
type Props = {
  embedded?: boolean;
  cid: string;
  db: SupabaseClient;
  players: string[];
  /** How the players are called, when known. */
  names?: Record<string, string>;
  dm: boolean;
};
const empty = { kind: "diary", title: "", body: "", target: "" };

export function Journal(props: Props) {
  return (
    <CampaignJournal key={JSON.stringify([props.cid, props.dm])} {...props} />
  );
}

function CampaignJournal({
  embedded,
  cid,
  db,
  players,
  names = {},
  dm,
}: Props) {
  const [draft, edit] = useState(empty);
  const [writeError, report] = useState("");
  const missing =
    draft.target !== "" &&
    draft.target !== "all" &&
    !players.includes(draft.target);
  const [viewer, select] = useState(""),
    [entries, set] = useState<Doc[]>(),
    [version, reload] = useState(0),
    [active, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(false);
  useEffect(() => {
    if (!active) return;
    let current = true;
    const refresh = () => reload((n) => n + 1);
    void db
      .rpc("read_journal", { cid, preview: viewer || null })
      .then(({ data, error }) => {
        if (current) {
          warn(!!error);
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
  async function save(method: string, args: object) {
    if (busy) return;
    report("");
    wait(true);
    try {
      const { error } = await db.rpc(method, { cid, ...args });
      if (error) {
        report(
          method === "write_journal"
            ? "Salvataggio non confermato. Controlla il diario prima di riprovare."
            : "Revoca non confermata. Controlla la visibilità della voce.",
        );
      } else {
        if (method === "write_journal") edit(empty);
        reload((n) => n + 1);
      }
    } finally {
      wait(false);
    }
  }
  const options = players.map((p) => (
    <option key={p} value={p}>
      {names[p] ?? p}
    </option>
  ));
  return (
    <details
      open={embedded}
      id="diario"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        warn(false);
        set(undefined);
      }}
    >
      <summary>
        <Relic name="diario" />
        Diario e documenti
      </summary>
      {embedded === undefined && (
        <button type="button" onClick={() => reveal("chat")}>
          Vai alla chat
        </button>
      )}
      {dm && (
        <label>
          Anteprima
          <select
            value={viewer}
            disabled={busy}
            onChange={(e) => {
              warn(false);
              set(undefined);
              select(e.target.value);
            }}
          >
            <option value="">Master</option>
            {viewer && !players.includes(viewer) && (
              <option value={viewer} disabled>
                Anteprima non disponibile
              </option>
            )}
            {options}
          </select>
        </label>
      )}
      {dm && !viewer && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (missing) return;
            const { kind, title, body, target } = draft;
            void save("write_journal", {
              category: kind,
              heading: title,
              content: body,
              everyone: target === "all",
              viewer: target === "all" || !target ? null : target,
            });
          }}
        >
          <label>
            Tipo
            <select
              name="kind"
              disabled={busy}
              value={draft.kind}
              onChange={(e) => edit({ ...draft, kind: e.target.value })}
            >
              {Object.entries(labels).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Titolo
            <input
              name="title"
              maxLength={150}
              required
              readOnly={busy}
              value={draft.title}
              onChange={(e) => edit({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Testo
            <textarea
              name="body"
              maxLength={16000}
              required
              readOnly={busy}
              value={draft.body}
              onChange={(e) => edit({ ...draft, body: e.target.value })}
            />
          </label>
          <label>
            Visibilità
            <select
              name="viewer"
              disabled={busy}
              value={draft.target}
              onChange={(e) => edit({ ...draft, target: e.target.value })}
            >
              {missing && (
                <option value={draft.target} disabled>
                  Seleziona la visibilità
                </option>
              )}
              <option value="">Solo master</option>
              <option value="all">Tutta la campagna</option>
              {options}
            </select>
          </label>
          {missing && (
            <p role="alert">
              Destinatario non disponibile. Scegli chi può leggere la voce prima
              di salvarla.
            </p>
          )}
          <button disabled={busy || missing}>Registra voce</button>
        </form>
      )}
      {writeError && !viewer && <p role="alert">{writeError}</p>}
      {error ? (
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
            {d.shared
              ? "Campagna"
              : d.recipient
                ? (names[d.recipient] ?? d.recipient)
                : "Solo master"}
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
