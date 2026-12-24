import { Relic } from "./relics";
import { reveal } from "./reveal";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
type Message = {
  sender: string;
  request: string;
  sent: string;
  content: string;
  whispered: boolean;
  mode: "normal" | "advantage" | "disadvantage";
  result: { dice: number[]; bonus: number; total: number } | null;
};
const styles = {
  normal: "Normale",
  advantage: "Vantaggio",
  disadvantage: "Svantaggio",
};
export function Chat({
  db,
  cid,
  embedded,
  uid,
}: {
  db: SupabaseClient;
  cid: string;
  embedded?: boolean;
  uid?: string;
}) {
  const [active, toggle] = useState(false),
    [items, set] = useState<Message[]>(),
    [version, reload] = useState(0),
    [busy, wait] = useState(false),
    [readError, fail] = useState(false),
    [error, warn] = useState("");
  const attempt = useRef({ key: "", id: "" });
  useEffect(() => {
    if (!active) return;
    let current = true;
    const timer = setTimeout(
      () => reload((n) => n + 1),
      embedded ? 3500 : 10000,
    );
    void db.rpc("messages", { cid }).then(({ data, error }) => {
      if (current) {
        set(Array.isArray(data) ? data : []);
        fail(!!error);
      }
    });
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [db, cid, active, version, embedded]);
  return (
    <details
      open={embedded}
      id="chat"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        fail(false);
        set(undefined);
      }}
    >
      <summary>
        <Relic name="chat" />
        Chat e dadi
      </summary>
      {embedded === undefined && (
        <button type="button" onClick={() => reveal("schede")}>
          Torna alle schede
        </button>
      )}
      <form
        className="chat-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget,
            d = new FormData(form),
            body = String(d.get("body")).trim(),
            style = d.get("style"),
            hidden = d.has("hidden"),
            key = JSON.stringify([body, style, hidden]);
          if (!body) return;
          if (attempt.current.key !== key)
            attempt.current = { key, id: crypto.randomUUID() };
          wait(true);
          warn("");
          try {
            const { error, status } = await db.rpc("post_message", {
              cid,
              rid: attempt.current.id,
              body,
              style,
              hidden,
            });
            if (error) {
              warn(
                status === 0 || status >= 500
                  ? "Conferma assente. Reinvia senza cambiare il testo."
                  : "Controlla sintassi e autorizzazioni.",
              );
              return;
            }
            attempt.current = { key: "", id: "" };
            form.reset();
            reload((n) => n + 1);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Messaggio o tiro
          <input
            required
            name="body"
            placeholder="/r 1d20+3"
            maxLength={500}
            disabled={busy}
          />
        </label>
        <details className="roll-options" open={embedded ? undefined : true}>
          <summary>Opzioni di tiro e visibilità</summary>
          <label>
            Modalità · vantaggio solo su 1d20
            <select name="style" disabled={busy}>
              {Object.entries(styles).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="hidden" disabled={busy} />
            Solo io e i master
          </label>
        </details>
        <button disabled={busy}>Invia</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {readError ? (
        <p role="alert">Chat non disponibile. Riprova tra poco.</p>
      ) : !items ? (
        <p>Caricamento dei messaggi…</p>
      ) : (
        items.length === 0 && <p>Ancora nessun messaggio.</p>
      )}
      <div className="chat-log" aria-label="Messaggi della campagna" role="log">
        {items?.map((m) => (
          <section key={m.sender + m.request}>
            <small>
              {new Date(m.sent).toLocaleTimeString("it-IT", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              · {m.sender === uid ? "Tu" : m.sender.slice(0, 8)} ·{" "}
              {m.whispered ? "Riservato" : "Campagna"}
            </small>
            <p>{m.content}</p>
            {m.result && (
              <p>
                {styles[m.mode]} · [{m.result.dice.join(", ")}]{" "}
                {m.result.bonus >= 0 ? "+" : ""}
                {m.result.bonus} = <strong>{m.result.total}</strong>
              </p>
            )}
          </section>
        ))}
      </div>
    </details>
  );
}
