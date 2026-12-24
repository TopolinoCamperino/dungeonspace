import { Relic } from "./relics";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Props = { cid: string; db: SupabaseClient; owner: boolean };
type Pending = {
  id: string;
  recipient: string;
  role: "player" | "dm";
  expires_at: string;
};
type Ticket = { id: string; recipient: string; code: string };
const expiry = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});

export function Invitations(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <details
      id="inviti"
      tabIndex={-1}
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        <Relic name="inviti" />
        Invita un partecipante
      </summary>
      {open && <InviteForm {...props} />}
    </details>
  );
}

function InviteForm({ cid, db, owner }: Props) {
  const [pending, setPending] = useState<Pending[]>();
  const [ticket, setTicket] = useState<Ticket>();
  const [busy, wait] = useState(false);
  const [message, tell] = useState("");
  const [error, warn] = useState("");
  const [failed, fail] = useState(false);
  const [revision, refresh] = useState(0);
  const [confirming, confirmId] = useState<string>();
  const code = useRef<HTMLInputElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const reload = () => refresh((n) => n + 1);
  useEffect(() => {
    const abort = new AbortController();
    setPending(undefined);
    fail(false);
    void db
      .rpc("pending_invites", { cid })
      .abortSignal(abort.signal)
      .then(({ data, error }) => {
        if (abort.signal.aborted) return;
        if (error || !Array.isArray(data)) {
          fail(true);
          return;
        }
        setPending(data);
        setTicket((current) =>
          current && data.some((row) => row.id === current.id)
            ? current
            : undefined,
        );
      });
    return () => abort.abort();
  }, [cid, db, revision]);
  async function issue(form: HTMLFormElement) {
    if (busy || !pending) return;
    const values = new FormData(form);
    const recipient = String(values.get("recipient")).trim().toLowerCase();
    if (pending?.some((row) => row.recipient === recipient)) {
      warn(
        "C’è già un invito per questo indirizzo. Revocalo prima di generarne un altro.",
      );
      return;
    }
    wait(true);
    warn("");
    tell("");
    confirmId(undefined);
    try {
      const { data, error } = await db.rpc("invite_member", {
        cid,
        email_address: recipient,
        member_role: values.get("role") ?? "player",
      });
      if (error?.code === "PT409") {
        warn("Invito già generato. Revocalo prima di generarne un altro.");
        reload();
        return;
      }
      if (error || !data?.[0]?.code) throw Error();
      setTicket({ id: data[0].invite_id, code: data[0].code, recipient });
      form.reset();
      reload();
      requestAnimationFrame(() => code.current?.focus());
    } catch {
      warn(
        "Creazione non confermata. Controlla gli inviti in attesa prima di riprovare.",
      );
      reload();
    } finally {
      wait(false);
    }
  }
  async function revoke(row: Pending) {
    if (busy) return;
    wait(true);
    warn("");
    tell("");
    try {
      const { error } = await db.rpc("revoke_invite", {
        cid,
        invitation: row.id,
      });
      if (error) throw error;
      setTicket((t) => (t?.id === row.id ? undefined : t));
      tell("Invito revocato.");
    } catch {
      warn(
        "Revoca non confermata. Controlla gli inviti e i membri della campagna.",
      );
    } finally {
      confirmId(undefined);
      wait(false);
      reload();
    }
  }
  return (
    <div className="invitation-desk">
      <div>
        <h3>Codice monouso</h3>
        <p>
          Usa l’email dell’account del destinatario. Condividi il codice in
          privato. Vale 24 ore e si inserisce nella home, in “Unisciti con
          codice”.
        </p>
        {ticket ? (
          <div className="issued-code">
            <label>
              Codice per {ticket.recipient}
              <input
                ref={code}
                readOnly
                value={ticket.code}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <p>
              Condividilo in privato. Quando chiudi questo pannello o passi al
              prossimo invito non potrai più leggerlo.
            </p>
            <button
              type="button"
              className="resume"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(ticket.code);
                  tell("Codice copiato.");
                  warn("");
                } catch {
                  code.current?.select();
                  warn(
                    "Copia il codice selezionato con il comando Copia del dispositivo.",
                  );
                }
              }}
            >
              Copia codice
            </button>
            <button
              type="button"
              onClick={() => {
                setTicket(undefined);
                tell("");
                warn("");
                requestAnimationFrame(() => email.current?.focus());
              }}
            >
              Nuovo invito
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void issue(e.currentTarget);
            }}
          >
            <label>
              Email del destinatario
              <input
                type="email"
                name="recipient"
                ref={email}
                required
                maxLength={320}
                disabled={busy}
                onChange={() => warn("")}
              />
            </label>
            {owner && (
              <label>
                Ruolo
                <select name="role" disabled={busy}>
                  <option value="player">Giocatore</option>
                  <option value="dm">Master</option>
                </select>
              </label>
            )}
            <button disabled={busy || !pending}>Genera codice</button>
          </form>
        )}
        <p role="status">{message}</p>
        {error && <p role="alert">{error}</p>}
      </div>
      <div>
        <div className="invite-heading">
          <h3>{owner ? "Inviti in attesa" : "I tuoi inviti in attesa"}</h3>
          <button
            disabled={busy || (!pending && !failed)}
            onClick={() => {
              confirmId(undefined);
              tell("");
              warn("");
              reload();
            }}
          >
            Aggiorna inviti
          </button>
        </div>
        {failed ? (
          <p role="alert">
            Non posso verificare gli inviti. Riprova con “Aggiorna inviti”.
          </p>
        ) : !pending ? (
          <p>Caricamento…</p>
        ) : !pending.length ? (
          <p>Nessun invito in attesa.</p>
        ) : (
          <ul>
            {pending.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.recipient}</strong>
                  <small>
                    {row.role === "dm" ? "Master" : "Giocatore"} · Scade il{" "}
                    <time dateTime={row.expires_at}>
                      {expiry.format(new Date(row.expires_at))}
                    </time>
                  </small>
                </div>
                {confirming === row.id ? (
                  <div>
                    <button
                      className="revoke"
                      disabled={busy}
                      onClick={() => void revoke(row)}
                    >
                      Conferma revoca
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => confirmId(undefined)}
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    aria-label={"Revoca invito per " + row.recipient}
                    disabled={busy}
                    onClick={() => confirmId(row.id)}
                  >
                    Revoca
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
