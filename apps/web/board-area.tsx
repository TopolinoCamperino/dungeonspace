import { type AreaShape } from "../../packages/domain/area";
import { useState } from "react";
import {
  blastOf,
  blockOf,
  creature,
  harmOf,
  invented,
  type Blast,
} from "../../packages/domain/creature";
import {
  checkBonus,
  saveKey,
  type Fields,
} from "../../packages/domain/creation";
import { stats } from "../../packages/domain/sheet";
import { useCreature, type Tally } from "./board-creature-sheet";
import type { Dice } from "./board-dice";
import { Icon } from "./board-icons";
import { sessionOf, type Table, type Token } from "./board-table";
import type { Message } from "./rolls";
import { rows, signed } from "./sheet-details";
import type { Sheet } from "./sheets";
import { readDetail } from "./static-catalog";

/** Attacks and cantrips written with a DC: "CD 15 Destrezza". */
export const blastsOf = (fields: Fields): Blast[] =>
  rows(fields, "Arma o trucchetto").flatMap((row) => {
    const asked = fields[row + " · Bonus o CD"] ?? "";
    const dc = Number(/CD\s*(\d{1,2})/i.exec(asked)?.[1]);
    const word = /\b(for|des|cos|int|sag|car)[a-zà]*\b/i.exec(asked)?.[1];
    const ability = stats.find((name) =>
      name.toLowerCase().startsWith(word?.toLowerCase() ?? "destrezza"),
    );
    const roll = harmOf(fields[row + " · Danno e tipo"]);
    return dc && ability && roll
      ? [
          {
            label: fields[row + " · Nome"] || "Senza nome",
            ...roll,
            ability,
            dc,
            half: false,
          },
        ]
      : [];
  });

/** The bonus of a piece to a save, or null when it cannot be read. */
async function bonusOf(token: Token, ability: string, sheets?: Sheet[]) {
  const sheet =
    token.sheet && sheets?.find((one) => one.sheet_id === token.sheet);
  if (sheet)
    return checkBonus(sheet.data.fields, saveKey(ability), ability) || 0;
  const named = (saves: { name: string; bonus: number }[]) =>
    saves.find((save) => save.name === ability)?.bonus ?? 0;
  const { monster } = token;
  if (monster?.entry)
    try {
      return named(creature((await readDetail(monster.entry)).record).saves);
    } catch {
      return null;
    }
  const block = blockOf(monster);
  return block ? named(invented(block).saves) : token.sheet ? null : 0;
}

/** Rolls the saves of the given pieces against a roll already on the table. */
export async function rollSaves(
  table: Table,
  roll: { sender: string; request: string; ability: string },
  pieces: Token[],
  sheets?: Sheet[],
  style = "normal",
) {
  const all = await Promise.all(
    pieces.map(async (piece) => ({
      piece,
      bonus: await bonusOf(piece, roll.ability, sheets),
    })),
  );
  const saves = all.flatMap(({ piece, bonus }) =>
    bonus === null ? [] : [{ id: piece.id, bonus, style }],
  );
  const { ok } = saves.length
    ? await table.call(
        "area_saves",
        { author: roll.sender, request: roll.request, saves },
        { quiet: true },
      )
    : { ok: true };
  const lost = all.filter(({ bonus }) => bonus === null);
  if (ok && lost.length)
    table.warn(
      "Bonus alla salvezza non disponibile per " +
        lost.map(({ piece }) => piece.label).join(", ") +
        ". Scegli tu il danno.",
    );
}

export function AreaSettings({
  shape,
  length,
  extend,
  areaWidth,
  widen,
  areaHeight,
  raiseArea,
  base,
  setBase,
  offset,
  setOffset,
  face,
  setFace,
  faceDepth,
  setFaceDepth,
  includeOrigin,
  include,
  follows,
  follow,
  ignoreCover,
  disregardCover,
}: {
  shape: AreaShape;
  length: number;
  extend: (n: number) => void;
  areaWidth: number;
  widen: (n: number) => void;
  areaHeight: number;
  raiseArea: (n: number) => void;
  base: "top" | "bottom";
  setBase: (base: "top" | "bottom") => void;
  offset: number;
  setOffset: (n: number) => void;
  face: "side" | "top" | "bottom";
  setFace: (face: "side" | "top" | "bottom") => void;
  faceDepth: number;
  setFaceDepth: (n: number) => void;
  includeOrigin: boolean;
  include: (on: boolean) => void;
  follows: boolean;
  follow: (on: boolean) => void;
  ignoreCover: boolean;
  disregardCover: (on: boolean) => void;
}) {
  const size = (label: string, value: number, set: (n: number) => void) => (
    <label key={label}>
      {label} (ft)
      <input
        type="number"
        min="0.05"
        max="500"
        step="0.05"
        defaultValue={value * 5}
        key={value}
        onBlur={(e) => {
          if (e.currentTarget.validity.valid && e.currentTarget.value)
            set(Number(e.currentTarget.value) / 5);
          else e.currentTarget.value = String(value * 5);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
  return (
    <div className="area-settings">
      {size(
        {
          Sfera: "Raggio",
          Cilindro: "Raggio",
          Cubo: "Lato",
          Cono: "Lunghezza",
          Linea: "Lunghezza",
          Emanazione: "Distanza",
        }[shape],
        length,
        extend,
      )}
      {shape === "Linea" && size("Larghezza", areaWidth, widen)}
      {shape === "Cilindro" && (
        <>
          {size("Altezza", areaHeight, raiseArea)}
          <label>
            Base d’origine
            <select
              value={base}
              onChange={(e) =>
                setBase(e.target.value === "top" ? "top" : "bottom")
              }
            >
              <option value="bottom">Inferiore</option>
              <option value="top">Superiore</option>
            </select>
          </label>
        </>
      )}
      {shape === "Cubo" && (
        <>
          <label>
            Faccia d’origine
            <select
              value={face}
              onChange={(e) => setFace(e.target.value as typeof face)}
            >
              <option value="side">Laterale</option>
              <option value="top">Superiore</option>
              <option value="bottom">Inferiore</option>
            </select>
          </label>
          <label>
            {face === "side"
              ? "Altezza dell’origine sulla faccia"
              : "Profondità dell’origine sulla faccia"}{" "}
            ({faceDepth}%)
            <input
              type="range"
              min="0"
              max="100"
              step="any"
              value={faceDepth}
              onChange={(e) => setFaceDepth(Number(e.target.value))}
            />
          </label>
        </>
      )}
      {(shape === "Cubo" || shape === "Linea") && (
        <label>
          Posizione dell’origine sulla{" "}
          {shape === "Cubo" ? "faccia" : "larghezza"} ({offset}%)
          <input
            type="range"
            min="0"
            max="100"
            step="any"
            value={offset}
            onChange={(e) => setOffset(Number(e.target.value))}
          />
        </label>
      )}
      {shape !== "Sfera" && shape !== "Cilindro" && (
        <label>
          <input
            type="checkbox"
            checked={includeOrigin}
            onChange={(e) => include(e.target.checked)}
          />{" "}
          Includi l’origine
        </label>
      )}
      {shape === "Emanazione" && (
        <label>
          <input
            type="checkbox"
            checked={follows}
            onChange={(e) => follow(e.target.checked)}
          />{" "}
          Segui la pedina d’origine
        </label>
      )}
      <label>
        <input
          type="checkbox"
          checked={ignoreCover}
          onChange={(e) => disregardCover(e.target.checked)}
        />{" "}
        Ignora la copertura totale
      </label>
    </div>
  );
}

const most = 40;
/** What an area does, and to whom: first the move, then its place on the map. */
export function BlastPanel({
  attacker,
  sheets,
  caught,
  ready,
  busy,
  go,
}: {
  attacker?: Token;
  sheets?: Sheet[];
  /** Who is inside. Without an area on the map there is nobody yet. */
  caught?: Token[];
  /** Already chosen: only the targets are left to confirm. */
  ready?: Blast;
  busy: boolean;
  go: (blast: Blast, targets: string[], tally?: Tally) => void;
}) {
  const { monster } = attacker ?? {};
  const known = useCreature(monster?.entry);
  const block = blockOf(monster);
  const facts = known?.facts ?? (block && invented(block));
  const sheet = sheets?.find(
    (one) => one.sheet_id === attacker?.sheet && !one.readOnly,
  );
  const moves: { blast: Blast; tally?: Tally }[] = sheet
    ? blastsOf(sheet.data.fields).map((blast) => ({ blast }))
    : (facts?.groups ?? []).flatMap((group) =>
        group.moves.flatMap((move) => {
          const blast = blastOf(move);
          return blast
            ? [
                {
                  blast,
                  tally: move.limit && {
                    name: move.name,
                    uses: move.limit.uses,
                  },
                },
              ]
            : [];
        }),
      );
  const [chosen, choose] = useState<(typeof moves)[number] | undefined>(
    ready && { blast: ready },
  );
  const [out, leave] = useState<string[]>([]);
  const [bad, warn] = useState(false);
  const inside = caught?.filter((t) => !out.includes(t.id)) ?? [];
  const { blast } = chosen ?? {};
  const written = Number(sheet?.data.fields["CD incantesimi"]);
  return (
    <div className="blast">
      {!ready &&
        moves.map((move, i) => {
          const spent =
            !!move.tally &&
            (monster?.used?.[move.tally.name] ?? 0) >= move.tally.uses;
          return (
            <button
              key={i}
              type="button"
              className="strike"
              disabled={spent}
              aria-pressed={
                chosen === undefined ? undefined : blast === move.blast
              }
              aria-label={"Usa " + move.blast.label}
              onClick={() =>
                caught ? choose(move) : go(move.blast, [], move.tally)
              }
            >
              <Icon name="blast" size={20} />
              <span>{move.blast.label}</span>
              <small>
                TS {move.blast.ability} CD {move.blast.dc} ·{" "}
                {move.blast.formula}
              </small>
            </button>
          );
        })}
      <form
        key={blast?.label ?? ""}
        onSubmit={(event) => {
          event.preventDefault();
          const d = new FormData(event.currentTarget);
          const roll = harmOf(String(d.get("harm")));
          warn(!roll);
          if (!roll) return;
          go(
            {
              ...blast,
              label: String(d.get("label")).trim(),
              type: undefined,
              ...roll,
              ability: String(d.get("ability")),
              dc: Number(d.get("dc")),
              half: d.has("half"),
            },
            inside.map((t) => t.id),
            chosen?.tally,
          );
        }}
      >
        <label>
          Nome
          <input
            name="label"
            required
            maxLength={80}
            placeholder="Palla di fuoco"
            defaultValue={blast?.label}
          />
        </label>
        <label>
          Danni
          <input
            name="harm"
            required
            maxLength={80}
            placeholder="8d6 fuoco"
            defaultValue={
              blast && [blast.formula, blast.type].filter(Boolean).join(" ")
            }
          />
        </label>
        <label className="half">
          Salvezza
          <select name="ability" defaultValue={blast?.ability ?? "Destrezza"}>
            {stats.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="half">
          CD
          <input
            name="dc"
            type="number"
            required
            min={1}
            max={60}
            defaultValue={blast?.dc ?? (written || undefined)}
          />
        </label>
        <label className="tick">
          <input
            name="half"
            type="checkbox"
            defaultChecked={blast?.half ?? true}
          />
          Metà danno se riesce
        </label>
        {caught && (
          <div className="chips" role="group" aria-label="Bersagli">
            {caught.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={!out.includes(t.id)}
                onClick={() =>
                  leave((all) =>
                    all.includes(t.id)
                      ? all.filter((id) => id !== t.id)
                      : [...all, t.id],
                  )
                }
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        <button
          className="launch"
          disabled={
            busy || (!!caught && (!inside.length || inside.length > most))
          }
        >
          <Icon name={caught ? "d20" : "area"} size={20} />
          {caught
            ? `Tira contro ${inside.length === 1 ? inside[0].label : inside.length + " bersagli"}`
            : "Scegli l’area sulla mappa"}
        </button>
        {caught && inside.length > most && (
          <p role="status">Scegli al massimo {most} bersagli per tiro.</p>
        )}
        {bad && <p role="alert">Scrivi i danni, ad esempio 8d6 fuoco.</p>}
      </form>
    </div>
  );
}

const shares = ["full", "half", "none", "double"] as const;
type Share = (typeof shares)[number];
const shareNames = {
  full: "intero",
  half: "metà",
  none: "nessuno",
  double: "doppio",
};

/** Under the roll in the chat: the saves, then the damage of each target. */
export function AreaResult({
  table,
  dice,
  sheets,
  message,
}: {
  table: Table;
  dice: Dice;
  sheets?: Sheet[];
  message: Message;
}) {
  const { board, dm, busy, call } = table;
  const [picked, change] = useState<Record<string, Share>>({});
  const [rolling, roll] = useState(false);
  const { area, applied } = message.detail ?? {};
  if (!area) return null;
  const { targets, saves, ability, half } = area;
  const total = message.result?.total ?? 0;
  const piece = (id: string) => board?.tokens.find((t) => t.id === id);
  const share = (id: string): Share | undefined =>
    picked[id] ??
    (saves[id]
      ? saves[id].ok
        ? half
          ? "half"
          : "none"
        : "full"
      : undefined);
  const points = {
    full: total,
    half: Math.floor(total / 2),
    none: 0,
    double: total * 2,
  };
  const open = targets.filter((id) => applied?.[id] === undefined && piece(id));
  const waiting = open.filter((id) => !saves[id]).map((id) => piece(id)!);
  const own = waiting.filter((t) => t.mine);
  const set = open.filter((id) => share(id));
  const save = (pieces: Token[], style?: string) => {
    roll(true);
    void rollSaves(
      table,
      { sender: message.sender, request: message.request, ability },
      pieces,
      sheets,
      style,
    ).finally(() => roll(false));
  };
  return (
    <div className="area-result">
      <ul>
        {targets.map((id) => {
          const made = saves[id];
          const now = share(id);
          const label = piece(id)?.label ?? "Pedina ritirata";
          return (
            <li key={id} data-ok={made?.ok}>
              <b>{label}</b>
              <span>
                {made
                  ? [
                      made.total !== undefined &&
                        `[${made.die}] ${signed(made.total - (made.die ?? 0))} = ${made.total}`,
                      made.ok ? "Riuscito" : "Fallito",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Salvezza da tirare"}
              </span>
              {applied?.[id] !== undefined ? (
                <small>−{applied[id]} PF</small>
              ) : (
                dm &&
                piece(id) && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Danno a ${label}: ${now ? `${shareNames[now]}, ${points[now]}` : "da decidere"}`}
                    data-tip="Intero, metà, nessuno, doppio"
                    onClick={() =>
                      change((all) => ({
                        ...all,
                        [id]: shares[
                          (now ? shares.indexOf(now) + 1 : 0) % shares.length
                        ],
                      }))
                    }
                  >
                    {now ? points[now] : "?"}
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
      {dm && waiting.length > 0 && (
        <button type="button" disabled={rolling} onClick={() => save(waiting)}>
          <Icon name="d20" size={18} /> Tira le salvezze ({waiting.length})
        </button>
      )}
      {!dm &&
        own.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={rolling}
            onClick={() => save([t], dice.take())}
          >
            <Icon name="d20" size={18} /> Tira la salvezza di {t.label}
          </button>
        ))}
      {dm && set.length > 0 && (
        <button
          type="button"
          className="turn-primary"
          disabled={busy}
          onClick={() =>
            void call("area_apply", {
              sid: sessionOf(board),
              author: message.sender,
              request: message.request,
              shares: Object.fromEntries(set.map((id) => [id, share(id)])),
            })
          }
        >
          <Icon name="hurt" size={18} /> Applica i danni ({set.length})
        </button>
      )}
    </div>
  );
}
