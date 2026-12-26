import { reveal } from "./reveal";
import { Fog } from "./fog";
import { Maps } from "./maps";
import { Chat } from "./chat";
import { Pieces } from "./pieces";
import { Sheets } from "./sheets";
import { SheetWindows, useSheetWindows } from "./sheet-window";
import { Journal } from "./journal";
import { Sessions } from "./sessions";
import { Compendium, Tome } from "./compendium";
import { configureBooks } from "./static-catalog";
import {
  useCallback,
  useState,
  useEffect,
  useRef,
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
import { Desk } from "./desk";
import { Hall } from "./hall";
import { Rooms, Selector, type Section } from "./home";
import { Join } from "./join";
import { CampaignManuals, NewCampaign } from "./manuals";
import { SceneChapter } from "./scenes";
import { clearDiscarded } from "./map-upload";
import { UserMenu } from "./user-menu";
import { Relic } from "./relics";
import { places, View } from "./view";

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
  return (
    <SheetWindows>
      <Pages />
    </SheetWindows>
  );
}

function Pages() {
  const windows = useSheetWindows();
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
        windows.clear();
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
  }, [windows]);
  if (cid && client && session)
    return (
      <Suspense fallback={<p>Caricamento…</p>}>
        {cid.startsWith("board:") ? (
          <Board
            user={session.user}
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
              user: session.user,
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
    const secret = focus === "password" && !revealed;
    const door = ways.indexOf(mode) as 0 | 1 | 2;
    feel({ door, secret, ...valid, busy, refused });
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
          "Se hai già un account, controlla la posta e lo spam. Apri il link e imposta la password dal menu del tuo account, in alto a destra.",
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
            : "Siedi al tavolo"}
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
          password” nel menu del tuo account, in alto a destra.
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
  // A new campaign waiting for its manuals.
  const [naming, name] = useState("");
  const [shelf, restock] = useState(0);
  const [stage, restage] = useState(0);
  const [section, turn] = useState<Section>("Campagne");
  const [moved, move] = useState(0);
  // An invitation waiting for its character.
  const [invitation, invite] = useState<{ code: string; campaign: string }>();
  function visit(to: Section) {
    turn(to);
    setMessage("");
    window.scrollTo(0, 0);
  }
  function choose(id: string | null) {
    select(id);
    create(false);
    setMessage("");
    if (id) remember(id);
    // Just created or joined: it opens as soon as the list knows it.
    if (id && !list.some((c) => c.id === id)) pending(true);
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
  // A campaign keeps its landscape whichever door is lit.
  function placeOf(c: Campaign) {
    return places[list.indexOf(c) % places.length];
  }
  function roleLabel(c: Campaign) {
    return roleOf(c) === "player" ? "Giocatore" : "Master";
  }
  // The list follows what others do: on return to the page and every minute.
  useEffect(() => {
    let active = true,
      known = "",
      reading = false,
      stale = false;
    async function load() {
      if (reading) {
        // The answer on its way may already be old: read once more after it.
        stale = true;
        return;
      }
      reading = true;
      stale = false;
      const [campaigns, roles] = await Promise.all([
        db.from("campaigns").select("id,name,owner_id").order("name"),
        db.from("memberships").select("campaign_id,role,user_id"),
      ]);
      reading = false;
      if (!active) return;
      if (stale) void load();
      pending(false);
      if (campaigns.error || roles.error) {
        // A passing failure does not empty a list already on screen.
        if (!known) fail(true);
        return;
      }
      fail(false);
      const now = JSON.stringify([campaigns.data, roles.data]);
      if (now === known) return;
      known = now;
      setList(campaigns.data ?? []);
      setMembers(roles.data ?? []);
    }
    function again() {
      if (!document.hidden) void load();
    }
    void load();
    const timer = setInterval(again, 60000);
    addEventListener("focus", again);
    addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      active = false;
      clearInterval(timer);
      removeEventListener("focus", again);
      removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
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
    void alter(method, c, member);
  }
  function alter(method: string, c: Campaign, member?: string) {
    return perform(async () => {
      const { error } = await db.rpc(method, {
        cid: c.id,
        ...(member ? { member } : { title: c.name }),
      });
      if (error) throw error;
      if (method === "delete_campaign") {
        clearDiscarded();
        choose(null);
        setList((all) => all.filter((other) => other !== c));
      }
      update((n) => n + 1);
      if (method === "delete_campaign") move((n) => n + 1);
      setMessage(
        method === "delete_campaign"
          ? "Campagna eliminata."
          : "Campagna aggiornata.",
      );
    });
  }
  function group(c: Campaign) {
    return members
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
            onClick={() => manage("transfer_campaign", c, m.user_id)}
          >
            Trasferisci proprietà
          </button>
        </div>
      ));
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
        {!current && !loading && <Selector at={section} go={visit} />}
        <UserMenu db={db} user={user} />
      </div>
      <p role="status">{message}</p>
      {failed && (
        <p role="alert">
          Impossibile caricare le campagne. Controlla la connessione: l’elenco
          riprova da solo.
        </p>
      )}
      {loading && <p>Caricamento campagne…</p>}
      {current && (
        <div className="folio">
          <div className="cover" aria-hidden="true">
            <View place={placeOf(current)} wide />
          </div>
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
        <Rooms
          at={section}
          rooms={{
            Personaggi: (
              <>
                <h1>Chi sarai stanotte?</h1>
                <Sheets
                  db={db}
                  uid={user.id}
                  home={{ open: section === "Personaggi", version: moved }}
                />
              </>
            ),
            Campagne: (
              <>
                {!failed && !list.length && (
                  <p>
                    Non hai ancora campagne. Creane una come master o usa il
                    codice di un invito.
                  </p>
                )}
                <Hall
                  doors={doors.map((c) => ({
                    id: c.id,
                    name: c.name,
                    role: roleLabel(c),
                    place: placeOf(c),
                    calendar: (
                      <Schedule
                        db={db}
                        cid={c.id}
                        version={refresh + calendar}
                      />
                    ),
                    settings: roleOf(c) === "owner" && group(c),
                  }))}
                  onDelete={(id) => {
                    const c = list.find((c) => c.id === id);
                    if (c) void alter("delete_campaign", c);
                  }}
                  busy={busy}
                  creating={creating}
                  onCreating={create}
                  onOpen={choose}
                  onCreate={(title) => {
                    if (!title) {
                      setMessage("Inserisci il nome della campagna.");
                      return;
                    }
                    setMessage("");
                    name(title);
                  }}
                  onRedeem={async (code) => {
                    let entered: boolean | null = false;
                    await perform(async () => {
                      const { data: found, error } = await db.rpc(
                        "invite_preview",
                        {
                          code,
                        },
                      );
                      if (error) throw error;
                      if (!found) {
                        setMessage(
                          "Invito non valido per questo account, scaduto o già usato.",
                        );
                        return;
                      }
                      // A player also needs a character: the invitation waits for it.
                      if (found.role === "player") {
                        entered = null;
                        invite({ code, campaign: found.campaign });
                        return;
                      }
                      const { data, error: refused } = await db.rpc(
                        "join_campaign",
                        {
                          code,
                        },
                      );
                      if (refused || typeof data !== "string") throw refused;
                      entered = true;
                      choose(data);
                      setMessage("Invito accettato.");
                      update((n) => n + 1);
                    });
                    return entered;
                  }}
                />
              </>
            ),
            Compendio: (
              <>
                <h1>Cosa cerchi stanotte?</h1>
                <Tome db={db} />
              </>
            ),
          }}
        />
      )}
      {naming && (
        <NewCampaign
          title={naming}
          close={() => name("")}
          create={async (books) => {
            try {
              const { data, error } = await db.rpc("create_campaign", {
                title: naming,
                books,
              });
              if (error || typeof data !== "string") return false;
              name("");
              choose(data);
              update((n) => n + 1);
              return true;
            } catch {
              return false;
            }
          }}
        />
      )}
      {invitation && (
        <Join
          db={db}
          uid={user.id}
          {...invitation}
          close={() => invite(undefined)}
          done={(cid, name) => {
            invite(undefined);
            choose(cid);
            setMessage("Invito accettato. Giochi con " + name + ".");
            update((n) => n + 1);
          }}
        />
      )}
      {current && (
        <div className="atlas-title">
          <h2>Strumenti della campagna</h2>
        </div>
      )}
      {list
        .filter((c) => c === current)
        .map((c) => {
          const role = roleOf(c);
          return (
            <Desk key={c.id}>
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
              <Compendium key={"compendio" + shelf} db={db} cid={c.id} />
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
                <>
                  <SceneChapter db={db} cid={c.id} version={stage} />
                  <Maps
                    db={db}
                    cid={c.id}
                    version={shelf}
                    onScene={() => restage((n) => n + 1)}
                  />
                </>
              )}
              <div className="demo-link">
                <button onClick={() => open(c.id)}>
                  <Relic name="prova" />
                  <span>Apri tavolo</span>
                  <small>Demo 2D/3D con turni separati</small>
                </button>
              </div>
              {role !== "player" && <h3>Gestione e inviti</h3>}
              {role !== "player" && (
                <CampaignManuals
                  db={db}
                  cid={c.id}
                  onChange={() => restock((n) => n + 1)}
                />
              )}
              {role === "owner" && (
                <details>
                  <summary>
                    <Relic name="chiavi" />
                    Gestisci campagna
                  </summary>
                  {group(c)}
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
            </Desk>
          );
        })}
    </>
  );
}
