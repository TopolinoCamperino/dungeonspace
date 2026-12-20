import { Fog } from "./fog";
import { Maps } from "./maps";
import { Chat } from "./chat";
import { Pieces } from "./pieces";
import { Sheets } from "./sheets";
import { Journal } from "./journal";
import { Sessions } from "./sessions";
import { Compendium } from "./compendium";
import { useState, useEffect, type FormEvent } from "react";
import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import "./access.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client =
  url && key?.startsWith("sb_publishable_") ? createClient(url, key) : null;

type Campaign = { id: string; name: string; owner_id: string };
type Member = { user_id: string; campaign_id: string; role: string };

import { lazy, Suspense } from "react";
const Table = lazy(async () => ({ default: (await import("./table")).Table }));
export function Access() {
  const [cid, selectCampaign] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null | undefined>();
  function open(id: string | null) {
    selectCampaign(id);
    if (session)
      try {
        const key = "table:" + session.user.id;
        if (id) sessionStorage.setItem(key, id);
        else sessionStorage.removeItem(key);
      } catch {
        /* session only */
      }
  }
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, current) => {
      if (!current) selectCampaign(null);
      else if (_event === "INITIAL_SESSION" || _event === "SIGNED_IN") {
        try {
          selectCampaign(sessionStorage.getItem("table:" + current.user.id));
        } catch {
          selectCampaign(null);
        }
      }
      setSession(current);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (cid && client && session)
    return (
      <Suspense fallback={<p>Caricamento…</p>}>
        <Table
          key={session.user.id + cid}
          remote={{
            db: client,
            cid,
            uid: session.user.id,
            back: () => open(null),
          }}
        />
      </Suspense>
    );
  return (
    <main className={session ? "portal" : "portal entrance"}>
      <article>
        <div className="brand">
          <svg
            width="35"
            height="38"
            viewBox="0 0 36 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M18 2 34 11V29L18 38 2 29V11Z M2 11l6 4m26-4-6 4M8 32V19a10 10 0 0 1 20 0v13M13 30V19a5 5 0 0 1 10 0v11M10 30h16m-12 4h8" />
            <path fill="currentColor" stroke="none" d="m18 18 2 5-2 4-2-4z" />
          </svg>
          DungeonSpace
        </div>
        {!client ? (
          <p>Accesso non configurato. Contatta il master.</p>
        ) : session === undefined ? (
          <p>Verifica della sessione…</p>
        ) : session ? (
          <Lobby
            open={open}
            key={session.user.id}
            db={client}
            session={session}
          />
        ) : (
          <Login db={client} />
        )}
      </article>
    </main>
  );
}

function Login({ db }: { db: SupabaseClient }) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const { error } = await db.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: location.origin + "/access",
        },
      });
      const unavailable =
        !!error &&
        (error.status === 429 || !error.status || error.status >= 500);
      setFailed(unavailable);
      setMessage(
        unavailable
          ? "Invio temporaneamente non disponibile. Riprova tra poco."
          : "Se hai già un account, controlla la posta e apri il link di accesso.",
      );
    } catch {
      setFailed(true);
      setMessage("Connessione interrotta. Riprova.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Torna al tavolo</h1>
      <p id="access-hint">
        Hai già accettato l’invito? Ricevi via email un link per accedere senza
        password.
      </p>
      <form onSubmit={send}>
        <label>
          Email dell’invito
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="nome@esempio.it"
            aria-describedby="access-hint"
            readOnly={busy}
            onChange={() => setMessage("")}
            required
          />
        </label>
        <button disabled={busy} aria-busy={busy}>
          {busy ? "Invio in corso…" : "Invia link di accesso"}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </button>
      </form>
      <p role={failed ? "alert" : "status"}>{message}</p>
      <div className="first-visit">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="2" y="5" width="20" height="15" rx="2" />
          <path d="m3 7 9 7 9-7" />
        </svg>
        <div>
          <h2>È la tua prima partita?</h2>
          <p>
            Apri l’invito ricevuto via email. Una volta entrato, inserisci il
            codice del master in “Le tue campagne”.
          </p>
        </div>
      </div>
    </>
  );
}

function Lobby({
  db,
  session,
  open,
}: {
  open: (id: string) => void;
  db: SupabaseClient;
  session: Session;
}) {
  const [list, setList] = useState<Campaign[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [refresh, update] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<{
    code: string;
    invite_id: string;
    cid: string;
  }>();
  const user = session.user;
  useEffect(() => {
    let active = true;
    async function load() {
      const [campaigns, roles] = await Promise.all([
        db.from("campaigns").select("id,name,owner_id").order("name"),
        db.from("memberships").select("campaign_id,role,user_id"),
      ]);
      if (!active) return;
      setList(campaigns.data ?? []);
      setMembers(roles.data ?? []);
      setLoaded(!campaigns.error && !roles.error);
      if (campaigns.error || roles.error)
        setMessage("Impossibile aggiornare le campagne. Riprova.");
    }
    void load();
    return () => {
      active = false;
    };
  }, [db, user.id, refresh]);
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(
        "Operazione non riuscita. Controlla la connessione e riprova.",
      );
    } finally {
      setBusy(false);
    }
  }
  function manage(method: string, c: Campaign, member?: string) {
    if (
      method === "delete_campaign"
        ? prompt(
            "Eliminare definitivamente scena, cronologia e inviti? Scrivi il nome della campagna.",
          ) !== c.name
        : !confirm(
            (method === "remove_member"
              ? "Rimuovere il membro "
              : "Trasferire la proprietà e diventare master? Nuovo proprietario ") +
              member,
          )
    )
      return;
    void perform(async () => {
      const { error } = await db.rpc(method, {
        cid: c.id,
        ...(member ? { member } : { title: c.name }),
      });
      if (error) throw error;
      setInvite(undefined);
      update((n) => n + 1);
      setMessage("Campagna aggiornata.");
    });
  }
  return (
    <>
      <div className="identity">
        {user.email}
        <button
          onClick={() =>
            perform(async () => {
              const { error } = await db.auth.signOut({ scope: "local" });
              if (error) throw error;
            })
          }
        >
          Esci
        </button>
      </div>
      <h1>Le tue campagne</h1>
      {loaded && !list.length && (
        <p>
          Non hai ancora campagne. Inserisci il codice di invito qui sotto per
          unirti alla prima. Se ti manca il codice, chiedilo al master.
        </p>
      )}
      <button
        disabled={busy}
        onClick={() => {
          setInvite(undefined);
          update((n) => n + 1);
        }}
      >
        Aggiorna elenco
      </button>
      <p role="status">{message}</p>
      {list.map((c) => {
        const role =
          c.owner_id === user.id
            ? "owner"
            : members.find(
                (m) => m.campaign_id === c.id && m.user_id === user.id,
              )?.role;
        return (
          <div key={c.id} className="campaign">
            <small>
              {role === "owner"
                ? "Proprietario"
                : role === "dm"
                  ? "Master"
                  : "Giocatore"}
            </small>
            <h2>{c.name}</h2>
            <button onClick={() => open(c.id)}>Apri tavolo</button>
            <Sheets
              db={db}
              cid={c.id}
              uid={user.id}
              players={members
                .filter((m) => m.campaign_id === c.id && m.role === "player")
                .map((m) => m.user_id)}
            />
            <Chat db={db} cid={c.id} />
            <Journal
              db={db}
              cid={c.id}
              dm={role === "owner" || role === "dm"}
              players={members
                .filter((m) => m.campaign_id === c.id && m.role === "player")
                .map((m) => m.user_id)}
            />
            <Fog
              db={db}
              cid={c.id}
              dm={role === "owner" || role === "dm"}
              players={members
                .filter((m) => m.campaign_id === c.id && m.role === "player")
                .map((m) => m.user_id)}
            />
            <Pieces db={db} cid={c.id} dm={role === "owner" || role === "dm"} />
            {(role === "owner" || role === "dm") && <Maps db={db} cid={c.id} />}
            <Sessions
              db={db}
              cid={c.id}
              dm={role === "owner" || role === "dm"}
            />
            <Compendium db={db} cid={c.id} />
            {role === "owner" && (
              <details>
                <summary>Gestisci campagna</summary>
                {members
                  .filter((m) => m.campaign_id === c.id)
                  .map((m) => (
                    <div key={m.user_id}>
                      <p>
                        {m.role === "dm" ? "Master" : "Giocatore"} · {m.user_id}
                      </p>
                      <button
                        disabled={busy}
                        onClick={() => manage("remove_member", c, m.user_id)}
                      >
                        Rimuovi
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          manage("transfer_campaign", c, m.user_id)
                        }
                      >
                        Trasferisci proprietà
                      </button>
                    </div>
                  ))}
                <button
                  disabled={busy}
                  onClick={() => manage("delete_campaign", c)}
                >
                  Elimina campagna
                </button>
              </details>
            )}
            {(role === "owner" || role === "dm") && (
              <details>
                <summary>Invita un partecipante</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    void perform(async () => {
                      setInvite(undefined);
                      const { data, error } = await db.rpc("invite_member", {
                        cid: c.id,
                        email_address: fields.get("recipient"),
                        member_role: fields.get("role") ?? "player",
                      });
                      if (error || !data?.[0]) throw error;
                      setInvite({ ...data[0], cid: c.id });
                    });
                  }}
                >
                  <label>
                    Email del destinatario
                    <input type="email" name="recipient" required />
                  </label>
                  {role === "owner" && (
                    <label>
                      Ruolo
                      <select name="role">
                        <option value="player">Giocatore</option>
                        <option value="dm">Master</option>
                      </select>
                    </label>
                  )}
                  <button disabled={busy}>Genera codice</button>
                </form>
                {invite?.cid === c.id && (
                  <>
                    <p>
                      Condividi il codice in privato. Scade dopo 24 ore. Per un
                      nuovo account serve anche l’invito di Supabase Auth.
                    </p>
                    <label>
                      Codice monouso
                      <input
                        readOnly
                        value={invite.code}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button
                      disabled={busy}
                      onClick={() =>
                        perform(async () => {
                          const { error } = await db.rpc("revoke_invite", {
                            cid: c.id,
                            invitation: invite.invite_id,
                          });
                          if (error) throw error;
                          setInvite(undefined);
                          setMessage("Invito revocato.");
                        })
                      }
                    >
                      Revoca invito
                    </button>
                  </>
                )}
              </details>
            )}
          </div>
        );
      })}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const code = String(new FormData(form).get("code")).trim();
          if (!code) return;
          void perform(async () => {
            const { error } = await db.rpc("redeem_invite", { code });
            if (error) {
              setMessage(
                "Invito non valido per questo account, scaduto o già usato.",
              );
              return;
            }
            form.reset();
            setMessage("Invito accettato.");
            update((n) => n + 1);
          });
        }}
      >
        <label>
          Codice di invito
          <input autoComplete="off" name="code" required />
        </label>
        <button disabled={busy}>Accetta invito</button>
      </form>
    </>
  );
}
