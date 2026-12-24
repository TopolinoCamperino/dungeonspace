import { useEffectEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import {
  names,
  cols,
  rows,
  gate,
  wall,
  type Action as GameAction,
  type Game,
  type Role,
} from "../../packages/domain/game";
import { draw } from "../../packages/renderer/scene";
import { UserMenu } from "./user-menu";
import "./style.css";

type Action = GameAction | { type: "assign"; member: string };
const localHeaders = () => ({
  Authorization: "Bearer " + location.hash.slice(1),
  "Content-Type": "application/json",
});
export type Remote = {
  db: SupabaseClient;
  cid: string;
  user: User;
  back: () => void;
};
export function Table({ remote }: { remote?: Remote }) {
  const [players, setPlayers] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const retry = useRef<null | {
    action: Action;
    revision: number;
    request: string;
  }>(null);
  const refresh = useRef(() => {});
  const [game, setGame] = useState<
    Game & { online?: number; controller?: string }
  >();
  const [role, setRole] = useState<Role>("player");
  const [live, setLive] = useState(false);
  const [flat, setFlat] = useState(!!location.hash);
  const [zoom, setZoom] = useState(1);
  const [angle, rotate] = useState(-0.33);
  const [error, warn] = useState("");
  const [gpu, setGpu] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (remote) {
      const { db, cid } = remote,
        uid = remote.user.id;
      let active = true,
        seq = 0,
        topic = "";
      let channel: ReturnType<typeof db.channel> | undefined;
      const sync = async () => {
        const id = ++seq;
        const { data: campaign, error } = await db
          .from("campaigns")
          .select("owner_id,channel_id")
          .eq("id", cid)
          .maybeSingle();
        if (!active || id !== seq) return;
        if (error) {
          setLive(false);
          warn("Connessione interrotta");
          return;
        }
        if (!campaign) {
          remote.back();
          return;
        }
        if (topic !== campaign.channel_id) {
          if (channel) void db.removeChannel(channel);
          topic = campaign.channel_id;
          channel = db
            .channel("campaign:" + topic, { config: { private: true } })
            .on("broadcast", { event: "changed" }, () => void sync())
            .subscribe((status) => {
              if (active && status === "SUBSCRIBED") void sync();
            });
        }
        const [{ data: state, error: failure }, { data: members }] =
          await Promise.all([
            db.rpc("read_table", { cid }),
            db
              .from("memberships")
              .select("user_id,role")
              .eq("campaign_id", cid),
          ]);
        if (!active || id !== seq) return;
        if (failure || !state || !members) {
          setLive(false);
          warn("Tavolo non disponibile");
          return;
        }
        setPlayers(
          members.filter((m) => m.role === "player").map((m) => m.user_id),
        );
        setRole(
          campaign.owner_id === uid ||
            members.some((m) => m.role === "dm" && m.user_id === uid)
            ? "dm"
            : "player",
        );
        setGame((old) => (old && old.revision >= state.revision ? old : state));
        setLive(true);
        warn((previous) =>
          previous === "Connessione interrotta" ||
          previous === "Tavolo non disponibile"
            ? ""
            : previous,
        );
      };
      refresh.current = sync;
      void sync();
      const timer = setInterval(sync, 15000);
      window.addEventListener("online", sync);
      window.addEventListener("focus", sync);
      return () => {
        active = false;
        clearInterval(timer);
        window.removeEventListener("online", sync);
        window.removeEventListener("focus", sync);
        if (channel) void db.removeChannel(channel);
      };
    }
    const events = new EventSource("/table/events");
    events.onmessage = (e) => {
      setGame(JSON.parse(e.data));
      warn("");
      setLive(true);
    };
    events.onopen = () =>
      fetch("/table/role", { headers: localHeaders() })
        .then((r) => r.json())
        .then(setRole)
        .catch(() => setRole("player"));
    events.onerror = () => setLive(false);
    return () => events.close();
  }, []);
  const dm = role === "dm";
  async function send(action: Action, again = false) {
    if (!game || !live) return;
    if (pending || (!again && retry.current)) return;
    warn("");
    if (remote) {
      const cmd = again
        ? retry.current
        : { action, revision: game.revision, request: crypto.randomUUID() };
      if (!cmd) return;
      setPending(true);
      retry.current = cmd;
      try {
        const { error, data, status } = await remote.db.rpc("table_command", {
          cid: remote.cid,
          request: cmd.request,
          expected: cmd.revision,
          payload: cmd.action,
        });
        if (status === 0 || status >= 500) throw Error();
        retry.current = null;
        if (error)
          warn(
            status === 409
              ? "Tavolo aggiornato. Riprova."
              : status === 422
                ? "Passaggio bloccato."
                : "Azione non consentita.",
          );
        else
          setGame((old) => (old && old.revision > data.revision ? old : data));
      } catch {
        warn("Conferma non ricevuta. Puoi riprovare.");
      } finally {
        setPending(false);
        refresh.current();
      }
      return;
    }
    try {
      const res = await fetch("/table/command", {
        method: "POST",
        headers: localHeaders(),
        body: JSON.stringify({ revision: game.revision, action }),
      });
      if (!res.ok) warn((await res.json()).error);
    } catch {
      warn("Connessione interrotta");
    }
  }
  const drawing = useRef<ReturnType<typeof draw> | null>(null);
  const choose = useEffectEvent(
    (x: number, y: number) => void send({ type: "move", x, y }),
  );
  const ready = !!game;
  useEffect(() => {
    if (!ready || !canvas.current || !gpu) return;
    if (
      !canvas.current.getContext("webgl2", { alpha: true, antialias: true })
    ) {
      setGpu(false);
      return;
    }
    const element = canvas.current;
    const lost = () => setGpu(false);
    element.addEventListener("webglcontextlost", lost);
    const view = draw(element, flat, angle, zoom, (x, y) => choose(x, y));
    drawing.current = view;
    return () => {
      element.removeEventListener("webglcontextlost", lost);
      drawing.current = null;
      view.dispose();
    };
  }, [ready, flat, angle, zoom, gpu]);
  useEffect(() => {
    if (game) drawing.current?.update(game);
  }, [game, flat, angle, zoom, gpu]);
  if (!game)
    return (
      <header>
        <p>{error || "Connessione al tavolo…"}</p>
        {remote && <button onClick={remote.back}>Campagne</button>}
        {remote && <UserMenu db={remote.db} user={remote.user} />}
      </header>
    );
  const t = game.tokens[game.turn];
  return (
    <>
      <header>
        <span className="sigil">◇</span>
        <h1>DungeonSpace</h1>
        {remote && <button onClick={remote.back}>Campagne</button>}
        <span className="status">
          {live
            ? remote
              ? "● Connesso"
              : "●  " + game.online + " online"
            : "Riconnessione…"}
        </span>
        <b>{dm ? "Master" : "Giocatore"}</b>
        {remote && <UserMenu db={remote.db} user={remote.user} />}
      </header>
      <main>
        <section>
          <nav>
            <div>
              <small>SCENA 01</small>
              <h2>La cripta delle braci</h2>
            </div>
            <div className="switch">
              <button aria-pressed={flat || !gpu} onClick={() => setFlat(true)}>
                2D
              </button>
              <button
                disabled={!gpu}
                aria-pressed={!flat && gpu}
                onClick={() => setFlat(false)}
              >
                3D
              </button>
            </div>
          </nav>
          <div className="stage">
            {gpu ? (
              <canvas aria-label="Mappa tattica" ref={canvas} />
            ) : (
              <div
                aria-label="Pianta semplificata"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(" + cols + ",1fr)",
                  marginTop: 30,
                }}
              >
                {Array.from({ length: cols * rows }, (_, i) => {
                  const x = i % cols,
                    y = Math.floor(i / cols);
                  const actor = game.tokens.findIndex(
                    (t) => t.x === x && t.y === y,
                  );
                  return (
                    <button
                      key={i}
                      aria-label={String.fromCharCode(65 + x) + (y + 1)}
                      style={{
                        aspectRatio: 1,
                        padding: 0,
                        borderRadius: 0,
                        borderLeft:
                          x === wall && (!game.open || y !== gate)
                            ? "4px solid #e8c484"
                            : undefined,
                      }}
                      onClick={() => send({ type: "move", x, y })}
                    >
                      {actor < 0 ? "" : names[actor][0]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <footer>
            <span>12 × 8 · 5 ft</span>
            {gpu && (
              <div>
                <button
                  aria-label="Allontana"
                  disabled={zoom <= 0.6}
                  onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
                >
                  −
                </button>
                <button
                  aria-label="Ripristina camera"
                  onClick={() => {
                    setZoom(1);
                    rotate(-0.33);
                  }}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  aria-label="Avvicina"
                  disabled={zoom >= 1.8}
                  onClick={() => setZoom((z) => Math.min(1.8, z + 0.2))}
                >
                  +
                </button>
              </div>
            )}
            {!flat && gpu && (
              <div>
                <button
                  aria-label="Ruota a sinistra"
                  onClick={() => rotate(angle - 0.4)}
                >
                  ↶
                </button>{" "}
                <button
                  aria-label="Ruota a destra"
                  onClick={() => rotate(angle + 0.4)}
                >
                  ↷
                </button>
              </div>
            )}
          </footer>
        </section>
        <aside>
          <small>INIZIATIVA</small>
          <h3>Round {game.round}</h3>
          {game.tokens.map((p, i) => (
            <div key={i} className={"row " + (game.turn === i ? "active" : "")}>
              <strong style={{ color: i ? "#ff926b" : "#68ddc9" }}>⬢</strong>
              {names[i]}
              <span data-testid={"pos" + i}>
                {String.fromCharCode(65 + p.x)}
                {p.y + 1}
              </span>
            </div>
          ))}
          <div className="line">
            <small>TURNO DI {names[game.turn].toUpperCase()}</small>
            <div className="pad">
              {["↑", "←", "↓", "→"].map((label, i) => (
                <button
                  disabled={
                    !live ||
                    pending ||
                    (!dm &&
                      (game.turn !== 0 ||
                        (!!remote && game.controller !== remote.user.id)))
                  }
                  key={label}
                  onClick={() =>
                    send({
                      type: "move",
                      x: t.x + [0, -1, 0, 1][i],
                      y: t.y + [-1, 0, 1, 0][i],
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            {retry.current && !pending && (
              <button
                onClick={() =>
                  retry.current && send(retry.current.action, true)
                }
              >
                Riprova comando
              </button>
            )}
            <p role="status">
              {error ||
                (!dm && game.turn === 1
                  ? "Attendi il turno di Lira."
                  : "Scegli una casella vicina o usa le frecce della mappa.")}
            </p>
          </div>
          <div className="line">
            <small>PASSAGGIO CENTRALE</small>
            <h4>{game.open ? "Porta aperta" : "Porta chiusa"}</h4>
            {dm && (
              <>
                <button className="full" onClick={() => send({ type: "door" })}>
                  {game.open ? "Chiudi" : "Apri"} porta
                </button>
                <button
                  className="full gold"
                  onClick={() => send({ type: "turn" })}
                >
                  Prossimo turno →
                </button>
                {remote ? (
                  <label>
                    Controllo di Lira
                    <select
                      disabled={pending}
                      value={game.controller ?? ""}
                      onChange={(e) =>
                        send({ type: "assign", member: e.target.value })
                      }
                    >
                      <option disabled value="">
                        Assegna giocatore
                      </option>
                      {players.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <a href="/" target="_blank" rel="noopener">
                    Apri vista giocatore ↗
                  </a>
                )}
                <button
                  className="reset"
                  onClick={() =>
                    confirm("Ripristinare la scena per tutti?") &&
                    send({ type: "reset" })
                  }
                >
                  Ripristina scena
                </button>
              </>
            )}
          </div>
        </aside>
      </main>
    </>
  );
}
