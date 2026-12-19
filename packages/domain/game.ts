import { crypt, route, type Cell } from "./geometry";
export type { Cell };
export const { cols, rows, wall, gate } = crypt;
export const names = ["Lira", "Varek"];
export type Role = "dm" | "player";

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
  route(
    crypt,
    from,
    [{ x, y }],
    g.tokens.filter((_, i) => i !== g.turn),
    g.open,
  );
  return {
    ...next,
    tokens: g.tokens.map((t, i) => (i === g.turn ? { x, y } : t)),
  };
}
export function command(g: Game, role: Role, revision: number, a: Action) {
  if (g.revision !== revision) throw Error("Partita aggiornata, riprova");
  return apply(g, role, a);
}
