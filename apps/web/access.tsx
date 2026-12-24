import { ProjectCredits } from "./project-credits";
import { reveal } from "./reveal";
import { Fog } from "./fog";
import { Maps } from "./maps";
import { Chat } from "./chat";
import { Pieces } from "./pieces";
import { Sheets } from "./sheets";
import { Journal } from "./journal";
import { Sessions } from "./sessions";
import { Compendium } from "./compendium";
import { configureBooks } from "./static-catalog";
import {
  useCallback,
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type FormEvent,
  type RefObject,
} from "react";
import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { quiet, Threshold, type Mood } from "./threshold";
import "./access.css";
import "./campaigns.css";
import { Invitations } from "./invitations";
import { Schedule } from "./schedule";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client =
  url && key?.startsWith("sb_publishable_") ? createClient(url, key) : null;
if (client)
  configureBooks(
    async () => (await client.auth.getSession()).data.session?.access_token,
  );

// The three doors of the entrance, from left to right.
const ways = ["register", "login", "link"] as const;
type Way = (typeof ways)[number];

type Campaign = { id: string; name: string; owner_id: string };
type Member = { user_id: string; campaign_id: string; role: string };

import { lazy, Suspense } from "react";
const Table = lazy(async () => ({ default: (await import("./table")).Table }));
const Board = lazy(async () => ({ default: (await import("./board")).Board }));
export function Access() {
  const [cid, selectCampaign] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null | undefined>();
  const [mood, feel] = useState(quiet);
  const [way, face] = useState<Way>("login");
  // True while the camera walks through the door, after a login made here.
  const [entering, enter] = useState(false);
  const waiting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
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
      if (current && waiting.current) enter(true);
      if (!current) {
        enter(false);
        feel(quiet);
        face("login");
      }
      waiting.current = !current;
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
  return (
    <div className="gate">
      {(!session || entering) && (
        <Threshold
          mood={mood}
          leaving={entering}
          onKnock={() => {
            const fields = form.current;
            const missing =
              fields?.querySelector<HTMLInputElement>("input:invalid");
            if (missing) missing.focus();
            else fields?.requestSubmit();
          }}
          onTurn={(by) => {
            const next = ways[ways.indexOf(way) + by];
            if (next && waiting.current && !mood.busy) face(next);
          }}
          onGone={() => enter(false)}
        />
      )}
      {client && session ? (
        <main className="portal atlas">
          <Lobby
            open={open}
            key={session.user.id}
            db={client}
            session={session}
          />
          <ProjectCredits />
        </main>
      ) : (
        <main className="portal entrance">
          <article>
            <div className="brand">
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
            {!client ? (
              <p>Accesso non configurato. Contatta il master.</p>
            ) : session === undefined ? (
              <p>Verifica della sessione…</p>
            ) : (
              <Login
                db={client}
                form={form}
                feel={feel}
                mode={way}
                change={face}
              />
            )}
          </article>
        </main>
      )}
    </div>
  );
}

function Login({
  db,
  form: fields,
  feel,
  mode,
  change,
}: {
  mode: Way;
  change: (mode: Way) => void;
  db: SupabaseClient;
  form: RefObject<HTMLFormElement | null>;
  feel: (mood: Mood) => void;
}) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revealed, show] = useState(false);
  const [focus, setFocus] = useState("");
  const [valid, setValid] = useState({ first: false, second: false });
  const [refused, refuse] = useState(0);
  const registering = mode === "register";
  const measure = useCallback(() => {
    const [email, password] = fields.current?.querySelectorAll("input") ?? [];
    const first = !!email?.validity.valid;
    setValid({ first, second: password ? password.validity.valid : first });
  }, [fields]);
  // Turning to another door changes the fields and forgets the last answer.
  useEffect(() => {
    measure();
    show(false);
    setMessage("");
    setFailed(false);
  }, [measure, mode]);
  useEffect(() => {
    const watch =
      focus === "email"
        ? "email"
        : focus === "password"
          ? revealed
            ? "peek"
            : "secret"
          : "none";
    const door = ways.indexOf(mode) as 0 | 1 | 2;
    feel({ door, watch, ...valid, busy, refused });
  }, [feel, mode, focus, revealed, valid, busy, refused]);
  function refusal(text: string) {
    setFailed(true);
    refuse((count) => count + 1);
    setMessage(text);
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setMessage("");
    setFailed(false);
    show(false);
    try {
      const emailRedirectTo = location.origin + "/access";
      const result =
        mode === "link"
          ? await db.auth.signInWithOtp({
              email,
              options: { shouldCreateUser: false, emailRedirectTo },
            })
          : registering
            ? await db.auth.signUp({
                email,
                password,
                options: { emailRedirectTo },
              })
            : await db.auth.signInWithPassword({ email, password });
      const { error } = result;
      if (error?.status === 429) {
        refusal(
          "Limite di invio raggiunto. Controlla l’ultima email o riprova più tardi.",
        );
      } else if (
        mode === "link" &&
        (!error ||
          error.code === "otp_disabled" ||
          error.code === "signup_disabled")
      ) {
        setMessage(
          "Se hai già un account, controlla la posta e lo spam. Apri il link e imposta la password dalla home.",
        );
      } else if (error) {
        refusal(
          mode === "link"
            ? "Invio non riuscito. Riprova più tardi o contatta il master."
            : registering
              ? "Registrazione non riuscita. Controlla l’email e la password o prova ad accedere."
              : "Accesso non riuscito. Controlla email e password o richiedi un link.",
        );
      } else if (registering && !result.data.session) {
        setMessage("Controlla la posta per confermare il tuo indirizzo.");
      }
    } catch {
      refusal("Connessione interrotta. Riprova.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1 key={mode}>
        {registering
          ? "Crea il tuo account"
          : mode === "link"
            ? "Accesso via email"
            : "Torna al tavolo"}
      </h1>
      <form
        ref={fields}
        data-ready={valid.first && valid.second}
        onSubmit={send}
        onChange={() => {
          setMessage("");
          measure();
        }}
        onFocus={(e) =>
          setFocus((e.target as Element as HTMLInputElement).name)
        }
        onBlur={() => setFocus("")}
      >
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="nome@esempio.it"
            readOnly={busy}
            required
          />
        </label>
        {mode !== "link" && (
          <div className="secret">
            <label>
              Password
              <input
                key={mode}
                type={revealed ? "text" : "password"}
                name="password"
                minLength={registering ? 8 : undefined}
                placeholder={registering ? "Almeno 8 caratteri" : undefined}
                autoComplete={registering ? "new-password" : "current-password"}
                readOnly={busy}
                required
              />
            </label>
            <button
              type="button"
              name="password"
              aria-pressed={revealed}
              onClick={() => show(!revealed)}
            >
              Mostra password
            </button>
          </div>
        )}
        <button disabled={busy} aria-busy={busy}>
          {busy
            ? "Invio in corso…"
            : registering
              ? "Registrati"
              : mode === "link"
                ? "Invia link di accesso"
                : "Accedi"}
        </button>
      </form>
      <p role={failed ? "alert" : "status"}>{message}</p>
      <div className="account-actions">
        {ways
          .filter((m) => m !== mode)
          .map((m) => (
            <button
              key={m}
              disabled={busy}
              className={
                ways.indexOf(m) < ways.indexOf(mode) ? "leftward" : "rightward"
              }
              onClick={() => change(m)}
            >
              {m === "login"
                ? "Torna all’accesso"
                : m === "register"
                  ? "Crea account"
                  : "Accedi con un link"}
            </button>
          ))}
      </div>
      {mode === "link" && (
        <p>
          Hai già un account senza password? Usa il link e scegli “Imposta
          password” nella home.
        </p>
      )}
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
  const user = session.user;
  const selectionKey = "campaign:" + user.id;
  const [chosen, select] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(selectionKey);
    } catch {
      return null;
    }
  });
  const [last, remember] = useState(() => {
    try {
      return localStorage.getItem("last-" + selectionKey);
    } catch {
      return null;
    }
  });
  const [creating, create] = useState(false);
  function choose(id: string | null) {
    select(id);
    create(false);
    setMessage("");
    if (id) remember(id);
    try {
      if (id) localStorage.setItem("last-" + selectionKey, id);
      if (id) sessionStorage.setItem(selectionKey, id);
      else sessionStorage.removeItem(selectionKey);
    } catch {
      /* Storage is optional. */
    }
  }
  const [loading, pending] = useState(true);
  const [failed, fail] = useState(false);
  const [calendar, changed] = useState(0);
  const current = list.find((c) => c.id === chosen);
  // The last campaign opened on this device is the lit door.
  const doors = [...list].sort(
    (a, b) => Number(b.id === last) - Number(a.id === last),
  );
  useEffect(() => {
    if (loading) return;
    document
      .getElementById(current ? "scelta" : "campagne")
      ?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [current?.id, loading]);
  function roleOf(c: Campaign) {
    return c.owner_id === user.id
      ? "owner"
      : (members.find((m) => m.campaign_id === c.id && m.user_id === user.id)
          ?.role ?? "player");
  }
  function roleLabel(c: Campaign) {
    return roleOf(c) === "player" ? "Giocatore" : "Master";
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
      if (method === "delete_campaign") choose(null);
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
        {current && (
          <nav aria-label="Campagna selezionata">
            <button
              onClick={() => {
                choose(null);
              }}
            >
              Le mie campagne
            </button>
            <button onClick={() => reveal("catalogo")}>Compendio</button>
            <button onClick={() => reveal("diario")}>Diario</button>
          </nav>
        )}
        <span className="account">{user.email}</span>
        <button
          onClick={() =>
            perform(async () => {
              const { error } = await db.auth.signOut({ scope: "local" });
              if (error) throw error;
              choose(null);
            })
          }
        >
          Esci
        </button>
      </div>
      {!current && !loading && (
        <>
          {creating && (
            <form
              className="redeem"
              onSubmit={(e) => {
                e.preventDefault();
                const title = String(
                  new FormData(e.currentTarget).get("title"),
                ).trim();
                if (!title) {
                  setMessage("Inserisci il nome della campagna.");
                  return;
                }
                void perform(async () => {
                  const { data, error } = await db.rpc("create_campaign", {
                    title,
                  });
                  if (error || typeof data !== "string") throw error;
                  choose(data);
                  update((n) => n + 1);
                });
              }}
            >
              <div>
                <h2>Crea una campagna</h2>
                <p>Sarai il master e potrai invitare i giocatori.</p>
              </div>
              <label>
                Nome della campagna
                <input name="title" id="nuova" required maxLength={120} />
              </label>
              <button disabled={busy}>Crea campagna</button>
            </form>
          )}
          {!failed && !list.length && (
            <p>
              Non hai ancora campagne. Creane una come master o usa il codice di
              un invito.
            </p>
          )}
        </>
      )}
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
            <span>{roleLabel(current)}</span>
            <h1 tabIndex={-1} id="scelta">
              {current.name}
            </h1>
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
            {roleOf(current) !== "player" && (
              <button className="invite-link" onClick={() => reveal("inviti")}>
                Invita al tavolo
              </button>
            )}
            <button
              className="resume"
              onClick={() => {
                open("board:" + current.id);
              }}
            >
              Mappa di campagna <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}
      {!current && !loading && (
        <div className="doors">
          {list.length > 0 && (
            <div className="adventures">
              {doors.map((c, i) => (
                <button
                  key={c.id}
                  style={{ "--col": 2 + ((i - 1) % 3) } as CSSProperties}
                  onClick={() => {
                    choose(c.id);
                  }}
                >
                  <span
                    className={"arch " + ["abbey", "forest", "tower"][i % 3]}
                    aria-hidden="true"
                  />
                  <strong>{c.name}</strong>
                  <span>{roleLabel(c)}</span>
                  <Schedule db={db} cid={c.id} version={refresh + calendar} />
                  <span className="enter" aria-hidden="true">
                    Apri la campagna
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="doors-title">
            <h1 id="campagne" tabIndex={-1}>
              Quale porta apri stanotte?
            </h1>
            <div>
              <button
                className="resume"
                aria-expanded={creating}
                onClick={() => {
                  create(!creating);
                  if (!creating) requestAnimationFrame(() => reveal("nuova"));
                }}
              >
                Nuova campagna
              </button>
              <button onClick={() => reveal("codice")}>
                Unisciti con codice
              </button>
            </div>
          </div>
          <form
            className="redeem"
            style={
              { "--col": 2 + (((doors.length || 1) - 1) % 3) } as CSSProperties
            }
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
            <span className="arch" aria-hidden="true" />
            <div>
              <h2>Hai un codice?</h2>
              <p>È monouso e vale per questo account.</p>
            </div>
            <label>
              Codice di invito
              <input id="codice" autoComplete="off" name="code" required />
            </label>
            <button disabled={busy}>Accetta invito</button>
          </form>
        </div>
      )}
      <div className="atlas-title">
        <h2>{current ? "Strumenti della campagna" : "Il tuo account"}</h2>
        <button
          disabled={busy || loading}
          onClick={() => {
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
              <h3>Personaggi e regole</h3>
              <Sheets
                db={db}
                cid={c.id}
                uid={user.id}
                canAssign={role === "owner" || role === "dm"}
                players={members
                  .filter((m) => m.campaign_id === c.id && m.role === "player")
                  .map((m) => m.user_id)}
              />
              <Compendium db={db} cid={c.id} />
              <h3>Gruppo e sessioni</h3>
              <Chat db={db} cid={c.id} />
              <Journal
                db={db}
                cid={c.id}
                dm={role === "owner" || role === "dm"}
                players={members
                  .filter((m) => m.campaign_id === c.id && m.role === "player")
                  .map((m) => m.user_id)}
              />
              <Sessions
                onChange={() => changed((n) => n + 1)}
                db={db}
                cid={c.id}
                dm={role === "owner" || role === "dm"}
              />

              <h3>Tavolo e mappe</h3>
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
              <div className="demo-link">
                Demo 2D/3D con turni separati{" "}
                <button onClick={() => open(c.id)}>Apri tavolo</button>
              </div>
              {role !== "player" && <h3>Gestione e inviti</h3>}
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
                <Invitations
                  key={role + refresh}
                  db={db}
                  cid={c.id}
                  owner={role === "owner"}
                />
              )}
            </div>
          );
        })}
      {!current && !loading && (
        <>
          <details>
            <summary>Imposta password</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const password = String(new FormData(form).get("password"));
                void perform(async () => {
                  const { error } = await db.auth.updateUser({ password });
                  if (error) {
                    setMessage(
                      "Password non aggiornata. Prova con una password diversa.",
                    );
                    return;
                  }
                  form.reset();
                  setMessage("Password aggiornata.");
                });
              }}
            >
              <label>
                Nuova password
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                  placeholder="Almeno 8 caratteri"
                />
              </label>
              <button disabled={busy}>Salva password</button>
            </form>
          </details>
        </>
      )}
    </>
  );
}
