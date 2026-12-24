import { replay } from "./dice";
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
const tray = [4, 6, 8, 10, 12, 20, 100];
const styles = {
  normal: "Normale",
  advantage: "Vantaggio",
  disadvantage: "Svantaggio",
};
const outlines: Record<number, string> = {
  4: "M20 4L37 34H3ZM20 4V34",
  6: "M20 3L36 12V29L20 38L4 29V12ZM4 12L20 21L36 12M20 21V38",
  8: "M20 2L36 20L20 38L4 20ZM4 20L20 26L36 20M20 2V26",
  10: "M20 2L37 17V24L20 38L3 24V17ZM20 2L29 23L20 29L11 23ZM3 21L11 23M37 21L29 23M20 29V38",
  12: "M20 2L33 7L38 20L33 33L20 38L7 33L2 20L7 7ZM20 11L29 18L26 28H14L11 18ZM20 2V11M38 20L29 18M31 34L26 28M9 34L14 28M2 20L11 18",
  20: "M20 2L36 11V29L20 38L4 29V11ZM20 9L31 28H9ZM20 2V9M36 11L20 9L4 11L9 28L4 29M36 11L31 28L36 29M9 28L20 38L31 28",
};
function DieShape({ sides }: { sides: number }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d={outlines[sides] ?? outlines[10]} />
    </svg>
  );
}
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
  const form = useRef<HTMLFormElement>(null);
  // Rolls already on the table when the chat opens are not thrown again.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!items) {
      seen.current = null;
      return;
    }
    const key = (m: Message) => m.sender + m.request;
    const known = seen.current;
    seen.current = new Set([...(known ?? []), ...items.map(key)]);
    if (!known) return;
    const fresh = items
      .filter((m) => m.result && !known.has(key(m)))
      .sort((a, b) => a.sent.localeCompare(b.sent))
      .at(-1);
    if (!fresh?.result) return;
    const area = document
      .querySelector(".board-scroll")
      ?.getBoundingClientRect();
    replay(
      fresh.content,
      fresh.result,
      area && {
        x: area.left + area.width / 2,
        y: area.top + area.height * 0.42,
      },
    );
  }, [items]);
  async function send(body: string) {
    if (busy || !body || !form.current) return;
    const d = new FormData(form.current),
      style = d.get("style"),
      hidden = d.has("hidden"),
      key = JSON.stringify([body, style, hidden]);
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
      reload((n) => n + 1);
      return true;
    } finally {
      wait(false);
    }
  }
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
        ref={form}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (await send(String(new FormData(form).get("body")).trim()))
            form.reset();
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
      <div className="dice-tray" role="group" aria-label="Lancia un dado">
        {tray.map((sides) => (
          <button
            key={sides}
            type="button"
            disabled={busy}
            title={"Lancia 1d" + sides}
            onClick={async () => {
              // Advantage exists only on the d20.
              const style = form.current?.elements.namedItem("style");
              if (sides !== 20 && style instanceof HTMLSelectElement)
                style.value = "normal";
              await send("/r 1d" + sides);
            }}
          >
            <DieShape sides={sides} />d{sides}
          </button>
        ))}
      </div>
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
