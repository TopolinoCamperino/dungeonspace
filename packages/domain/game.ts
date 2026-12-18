export const cols = 12,
  rows = 8,
  wall = 6,
  gate = 4;
export const names = ["Lira", "Varek"];
export type Role = "dm" | "player";
export type Cell = { x: number; y: number };
export type Game = {
  revision: number;
  open: boolean;
  turn: number;
  round: number;
  tokens: Cell[];
};
export const initial = (): Game => ({
  revision: 0,
  open: false,
  turn: 0,
  round: 1,
  tokens: [
    { x: 5, y: 4 },
    { x: 9, y: 2 },
  ],
});
export type Action =
  { type: "door" | "turn" | "reset" } | { type: "move"; x: number; y: number };
export function apply(g: Game, role: Role, a: Action): Game {
  const next = { ...g, revision: g.revision + 1 };
  if (role === "dm") {
    if (a.type === "door") return { ...next, open: !g.open };
    if (a.type === "reset") return { ...initial(), revision: next.revision };
    if (a.type === "turn")
      return { ...next, turn: 1 - g.turn, round: g.round + g.turn };
  }
  if (a.type !== "move" || (role === "player" && g.turn !== 0))
    throw Error("Azione non consentita");
  const { x, y } = a,
    from = g.tokens[g.turn];
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    x >= cols ||
    y < 0 ||
    y >= rows ||
    Math.abs(x - from.x) + Math.abs(y - from.y) !== 1
  )
    throw Error("Scegli una casella adiacente in linea retta");
  if (from.x < wall !== x < wall && (y !== gate || !g.open))
    throw Error(
      y === gate ? "La porta è chiusa" : "Il muro blocca il passaggio",
    );
  if (g.tokens.some((t) => t.x === x && t.y === y))
    throw Error("Casella occupata");
  return {
    ...next,
    tokens: g.tokens.map((t, i) => (i === g.turn ? { x, y } : t)),
  };
}
export function command(g: Game, role: Role, revision: number, a: Action) {
  if (g.revision !== revision) throw Error("Partita aggiornata, riprova");
  return apply(g, role, a);
}
