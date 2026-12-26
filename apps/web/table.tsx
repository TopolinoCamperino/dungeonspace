import { useEffectEvent } from "react";
import { useEffect, useRef, useState } from "react";
import {
  names,
  cols,
  rows,
  gate,
  wall,
  type Action,
  type Game,
  type Role,
} from "../../packages/domain/game";
import { draw } from "../../packages/renderer/scene";
import "./style.css";

const localHeaders = () => ({
  Authorization: "Bearer " + location.hash.slice(1),
  "Content-Type": "application/json",
});
/** The local demo: the campaigns play on the board. */
export function Table() {
  const [game, setGame] = useState<Game & { online?: number }>();
  const [role, setRole] = useState<Role>("player");
  const [live, setLive] = useState(false);
  const [flat, setFlat] = useState(!!location.hash);
  const [zoom, setZoom] = useState(1);
  const [angle, rotate] = useState(-0.33);
  const [error, warn] = useState("");
  const [gpu, setGpu] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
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
  async function send(action: Action) {
    if (!game || !live) return;
    warn("");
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
      </header>
    );
  const t = game.tokens[game.turn];
  return (
    <>
      <header>
        <span className="sigil">◇</span>
        <h1>DungeonSpace</h1>
        <span className="status">
          {live ? "●  " + game.online + " online" : "Riconnessione…"}
        </span>
        <b>{dm ? "Master" : "Giocatore"}</b>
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
                  disabled={!live || (!dm && game.turn !== 0)}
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
                <a href="/" target="_blank" rel="noopener">
                  Apri vista giocatore ↗
                </a>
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
