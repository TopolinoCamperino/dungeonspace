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
import "./campaigns.css";
import { Schedule } from "./schedule";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client =
  url && key?.startsWith("sb_publishable_") ? createClient(url, key) : null;

type Campaign = { id: string; name: string; owner_id: string };
type Member = { user_id: string; campaign_id: string; role: string };

import { lazy, Suspense } from "react";
const Table = lazy(async () => ({ default: (await import("./table")).Table }));
const Board = lazy(async () => ({ default: (await import("./board")).Board }));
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
        {cid.startsWith("board:") ? (
          <Board
            uid={session.user.id}
            key={session.user.id + cid}
            db={client}
            cid={cid.slice(6)}
            back={() => open(null)}
          />
        ) : (
          <Table
            key={session.user.id + cid}
            remote={{
              db: client,
              cid,
              uid: session.user.id,
              back: () => open(null),
            }}
          />
        )}
      </Suspense>
    );
  if (client && session)
    return (
      <main className="portal atlas">
        <Lobby
          open={open}
          key={session.user.id}
          db={client}
          session={session}
        />
      </main>
    );
  return (
    <main className="portal">
      <article>
        <div className="brand">◇ DungeonSpace</div>
        {!client ? (
          <p>Accesso non configurato. Contatta il master.</p>
        ) : session === undefined ? (
          <p>Verifica della sessione…</p>
        ) : (
          <Login db={client} />
        )}
      </article>
    </main>
  );
}

function Login({ db }: { db: SupabaseClient }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    try {
      const { error } = await db.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: location.origin + "/access",
        },
      });
      setMessage(
        error && (error.status === 429 || !error.status || error.status >= 500)
          ? "Invio temporaneamente non disponibile. Riprova tra poco."
          : "Se hai già un account, controlla la posta e apri il link di accesso.",
      );
    } catch {
      setMessage("Connessione interrotta. Riprova.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Entra nella campagna</h1>
      <p>
        Al primo accesso apri l’invito ricevuto via email. Se hai già accettato,
        richiedi un link per tornare al tavolo.
      </p>
      <form onSubmit={send}>
        <label>
          Email dell’invito
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <button disabled={busy}>Invia link di accesso</button>
      </form>
      <p role="status">{message}</p>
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
  const recentKey = "recent-board:" + user.id;
  const [recent] = useState(() => {
    try {
      return localStorage.getItem(recentKey);
    } catch {
      return null;
    }
  });
  const [chosen, choose] = useState<string | null>(null);
  const [loading, pending] = useState(true);
  const [failed, fail] = useState(false);
  const [calendar, changed] = useState(0);
  const current =
    list.find((c) => c.id === chosen) ??
    list.find((c) => c.id === recent) ??
    list[0];
  const others = list.filter((c) => c !== current);
  function roleOf(c: Campaign) {
    return c.owner_id === user.id
      ? "owner"
      : (members.find((m) => m.campaign_id === c.id && m.user_id === user.id)
          ?.role ?? "player");
  }
  function roleLabel(c: Campaign) {
    return roleOf(c) === "owner"
      ? "Proprietario"
      : roleOf(c) === "dm"
        ? "Master"
        : "Giocatore";
  }
  function reveal(id: string) {
    const target = document.getElementById(id);
    if (target instanceof HTMLDetailsElement) target.open = true;
    target?.focus();
    target?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    let active = true;
    async function load() {
      pending(true);
      const [campaigns, roles] = await Promise.all([
        db.from("campaigns").select("id,name,owner_id").order("name"),
        db.from("memberships").select("campaign_id,role,user_id"),
      ]);
      if (!active) return;
      const error = Boolean(campaigns.error || roles.error);
      fail(error);
      setList(error ? [] : (campaigns.data ?? []));
      setMembers(error ? [] : (roles.data ?? []));
      pending(false);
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
        <div className="wordmark">
          <svg
            width="37"
            height="39"
            viewBox="0 0 36 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M3 36V19a15 15 0 1 1 30 0v17M8 36V19a10 10 0 1 1 20 0v17M13 12v19l-1-2m6-19v21l-1-2m6-17v19l-1-2M8 18h20M8 24h20M1 22h7m20 0h7M1 29h7m20 0h7M18 2v7M6 7l5 5m19-5-5 5" />
          </svg>
          DungeonSpace
        </div>
        <nav aria-label="Campagna selezionata">
          <a href="#campagne" aria-current="page">
            Campagne
          </a>
          {current && (
            <>
              <button onClick={() => reveal("catalogo")}>Compendio</button>
              <button onClick={() => reveal("diario")}>Diario</button>
            </>
          )}
        </nav>
        <span className="account">{user.email}</span>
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
      <div className="atlas-title" id="campagne">
        <h1>Le tue campagne</h1>
        {current && (
          <button onClick={() => reveal("codice")}>
            ＋ Unisciti con codice
          </button>
        )}
      </div>
      <p role="status">{message}</p>
      {failed && (
        <p role="alert">
          Impossibile caricare le campagne. Controlla la connessione e aggiorna
          l’elenco.
        </p>
      )}
      {loading && <p>Caricamento campagne…</p>}
      {current && (
        <div className="folio">
          <div className="cover" aria-hidden="true" />
          <div className="caption">
            <span>
              {recent === current.id
                ? "Ultima partita"
                : "Campagna selezionata"}{" "}
              · {roleLabel(current)}
            </span>
            <h2 tabIndex={-1} id="scelta">
              {current.name}
            </h2>
            <Schedule
              key={current.id}
              db={db}
              cid={current.id}
              version={refresh + calendar}
            />
            {roleOf(current) !== "player" && (
              <p>
                Giocatori ·{" "}
                {
                  members.filter(
                    (m) => m.campaign_id === current.id && m.role === "player",
                  ).length
                }
              </p>
            )}
            <button
              className="resume"
              onClick={() => {
                try {
                  localStorage.setItem(recentKey, current.id);
                } catch {
                  /* Storage is optional. */
                }
                open("board:" + current.id);
              }}
            >
              Mappa di campagna <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}
      {others.length > 0 && (
        <>
          <h2 className="atlas-title">Altre campagne</h2>
          <div className="adventures">
            {others.map((c, i) => (
              <button
                key={c.id}
                onClick={() => {
                  choose(c.id);
                  setInvite(undefined);
                  setMessage("");
                  requestAnimationFrame(() => reveal("scelta"));
                }}
              >
                <span
                  className={i % 2 ? "tower" : "forest"}
                  aria-hidden="true"
                />
                <strong>{c.name}</strong>
                <span>{roleLabel(c)}</span>
                <Schedule db={db} cid={c.id} version={refresh + calendar} />
                <span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="atlas-title">
        <h2>{current ? "Strumenti della campagna" : "Inviti"}</h2>
        <button
          disabled={busy || loading}
          onClick={() => {
            setInvite(undefined);
            update((n) => n + 1);
          }}
        >
          Aggiorna elenco
        </button>
      </div>
      {list
        .filter((c) => c === current)
        .map((c) => {
          const role = roleOf(c);
          return (
            <div key={c.id} className="campaign">
              <small>{roleLabel(c)}</small>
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
              <Pieces
                db={db}
                cid={c.id}
                dm={role === "owner" || role === "dm"}
              />
              {(role === "owner" || role === "dm") && (
                <Maps db={db} cid={c.id} />
              )}
              <Sessions
                onChange={() => changed((n) => n + 1)}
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
                          {m.role === "dm" ? "Master" : "Giocatore"} ·{" "}
                          {m.user_id}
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
                        Condividi il codice in privato. Scade dopo 24 ore. Per
                        un nuovo account serve anche l’invito di Supabase Auth.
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
              <div className="demo-link">
                Demo 2D/3D con turni separati{" "}
                <button onClick={() => open(c.id)}>Apri tavolo</button>
              </div>
            </div>
          );
        })}
      <form
        className="redeem"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const code = String(new FormData(form).get("code")).trim();
          if (!code) return;
          void perform(async () => {
            const { data, error } = await db.rpc("redeem_invite", { code });
            if (error) {
              setMessage(
                "Invito non valido per questo account, scaduto o già usato.",
              );
              return;
            }
            form.reset();
            if (typeof data === "string") choose(data);
            setMessage("Invito accettato.");
            update((n) => n + 1);
          });
        }}
      >
        <div>
          <h2>Unisciti con codice</h2>
          <p>
            Inserisci il codice monouso ricevuto dal master per questo account.
          </p>
        </div>
        <label>
          Codice di invito
          <input id="codice" autoComplete="off" name="code" required />
        </label>
        <button disabled={busy}>Accetta invito</button>
      </form>
    </>
  );
}
