import { useEffect, useRef, useState } from "react";
import {
  creature,
  type Creature,
  type Move,
} from "../../packages/domain/creature";
import { d20 } from "../../packages/domain/play";
import type { Table, Token } from "./board-table";
import type { Dice } from "./board-dice";
import { Reading } from "./catalog-detail";
import { TokenPreview } from "./catalog-art";
import { readBooks } from "./manuals";
import { signed } from "./sheet-details";
import type { Sheet } from "./sheets";
import { hasLibrary, readDetail, searchCatalog } from "./static-catalog";
import type { Detail } from "./catalog-detail";

const sizes = [
  "Media o più piccola",
  "Grande · 2 × 2",
  "Enorme · 3 × 3",
  "Mastodontica · 4 × 4",
];

function useCreature(entry?: string) {
  const [state, set] = useState<{
    entry: string;
    detail: Detail | null;
    facts?: Creature;
  }>();
  useEffect(() => {
    if (!entry || !hasLibrary) return;
    let active = true;
    readDetail(entry)
      .then((detail) => {
        if (active) set({ entry, detail, facts: creature(detail.record) });
      })
      .catch(() => {
        if (active) set({ entry, detail: null });
      });
    return () => {
      active = false;
    };
  }, [entry]);
  return state?.entry === entry ? state : undefined;
}

/** The page of the manual about a creature, with everything that rolls. */
export function CreatureSheet({
  table,
  dice,
  token,
}: {
  table: Table;
  dice: Dice;
  token: Token;
}) {
  const known = useCreature(token.monster?.entry);
  const [dc, setDc] = useState("");
  const piece = token.position ? token.id : undefined;
  const { board } = table;
  // A save asked to the targets: each creature rolls with its own bonus.
  async function use(move: Move) {
    if (move.hit !== undefined)
      return dice.attack({
        label: move.name,
        bonus: move.hit,
        harm: move.harm,
        type: move.type,
        piece,
      });
    if (move.harm)
      await dice.roll({
        label: move.save
          ? `${move.name} · TS ${move.save.ability} CD ${move.save.dc}`
          : move.name,
        formula: move.harm,
        kind: "damage",
        type: move.type,
        piece,
      });
  }
  return (
    <div className="creature">
      <h3>{token.label}</h3>
      {token.monster?.entry && !known && hasLibrary && (
        <p>Caricamento della creatura…</p>
      )}
      {known?.facts && (
        <>
          {known.facts.moves.length > 0 && (
            <>
              <h4>Azioni che tirano dadi</h4>
              <ul className="moves">
                {known.facts.moves.map((move, i) => (
                  <li key={i}>
                    <button onClick={() => void use(move)}>{move.name}</button>
                    <small>
                      {[
                        move.hit !== undefined && "Colpire " + signed(move.hit),
                        move.save &&
                          `TS ${move.save.ability} CD ${move.save.dc}`,
                        move.harm && [move.harm, move.type].join(" "),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4>Tiri salvezza</h4>
          <label className="dc">
            CD
            <input
              type="number"
              min={1}
              max={60}
              value={dc}
              placeholder="Nessuna"
              onChange={(e) => setDc(e.target.value)}
            />
          </label>
          <div className="saves">
            {known.facts.saves.map(({ name, bonus }) => (
              <button
                key={name}
                onClick={() =>
                  void dice.roll({
                    label: "TS " + name,
                    formula: d20(bonus),
                    kind: "save",
                    piece,
                    dc: Number(dc) || undefined,
                  })
                }
              >
                {name.slice(0, 3)} {signed(bonus)}
              </button>
            ))}
          </div>
        </>
      )}
      {known?.detail && (
        <details>
          <summary>Scheda del manuale</summary>
          <Reading data={known.detail} />
        </details>
      )}
      {known && !known.detail && (
        <p role="alert">Il manuale non risponde. Riapri la creatura.</p>
      )}
      {(!token.monster?.entry || !hasLibrary) && (
        <p>
          Creatura senza scheda. Usa il tiro libero e i comandi della pedina
          {board?.combat ? "." : " dopo aver iniziato la sessione."}
        </p>
      )}
    </div>
  );
}

type Row = Awaited<ReturnType<typeof searchCatalog>>["rows"][number];

function Bestiary({
  table,
  place,
}: {
  table: Table;
  place: (ids: string[]) => void;
}) {
  const { db, cid, busy, call } = table;
  const [query, ask] = useState("");
  const [rows, set] = useState<Row[]>([]);
  const [chosen, choose] = useState<Row>();
  const [failed, fail] = useState(false);
  const known = useCreature(chosen?.entry);
  const books = useRef<ReturnType<typeof readBooks>>(undefined);
  useEffect(() => {
    if (query.trim().length < 2) {
      set([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        books.current ??= readBooks(db, cid);
        const found = await searchCatalog({
          book: null,
          kind: "monster",
          query: query.trim(),
          page: 1,
          books: await books.current,
        });
        if (active) set(found.rows);
        if (active) fail(false);
      } catch {
        books.current = undefined;
        if (active) fail(true);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, db, cid]);
  async function add(form: HTMLFormElement) {
    if (!chosen || !known?.facts) return;
    const d = new FormData(form);
    const { facts } = known;
    const { ok, data } = await call("add_creatures", {
      name: String(d.get("name")).trim() || chosen.label,
      copies: Number(d.get("copies")),
      hits: Number(d.get("hits")),
      footprint: facts.size,
      sheet: {
        entry: chosen.entry,
        source: chosen.source,
        ...(chosen.token ? { art: chosen.token } : {}),
        ...(facts.ac === undefined ? {} : { ac: facts.ac }),
        ...(facts.speed === undefined ? {} : { speed: facts.speed }),
        init: facts.init,
      },
    });
    if (!ok) return;
    choose(undefined);
    ask("");
    if (Array.isArray(data)) place(data);
  }
  return (
    <>
      <h3>Dal manuale</h3>
      <label>
        Cerca una creatura
        <input
          type="search"
          value={query}
          maxLength={100}
          onChange={(e) => {
            ask(e.target.value);
            choose(undefined);
          }}
        />
      </label>
      {failed && <p role="alert">Manuali non disponibili. Riprova.</p>}
      {!chosen && (
        <ul className="bestiary">
          {rows.map((row) => (
            <li key={row.entry}>
              {row.token && <TokenPreview path={row.token} />}
              <button onClick={() => choose(row)}>
                {row.label}
                <small>{row.description}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!chosen && query.trim().length > 1 && !rows.length && !failed && (
        <p>Nessuna creatura con questo nome nei manuali della campagna.</p>
      )}
      {chosen && !known && <p>Caricamento della creatura…</p>}
      {chosen && known && !known.facts && (
        <p role="alert">Il manuale non risponde. Riprova.</p>
      )}
      {chosen && known?.facts && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void add(e.currentTarget);
          }}
        >
          <p>
            <b>{chosen.label}</b> · CA {known.facts.ac ?? "—"} · PF{" "}
            {known.facts.hits}{" "}
            {known.facts.formula && "(" + known.facts.formula + ")"} ·{" "}
            {sizes[known.facts.size - 1]}
          </p>
          <label>
            Nome mostrato ai giocatori
            <input name="name" defaultValue={chosen.label} maxLength={74} />
          </label>
          <label>
            Quante
            <input
              name="copies"
              type="number"
              required
              min={1}
              max={20}
              defaultValue={1}
            />
          </label>
          <label>
            PF di ciascuna
            <input
              name="hits"
              type="number"
              required
              min={1}
              max={9999}
              defaultValue={known.facts.hits}
            />
          </label>
          <button disabled={busy}>Aggiungi e colloca</button>
          <button type="button" onClick={() => choose(undefined)}>
            Annulla
          </button>
        </form>
      )}
    </>
  );
}

/** Where the pieces of the table come from. Only for masters. */
export function Muster({
  table,
  sheets,
  place,
}: {
  table: Table;
  sheets: Sheet[];
  place: (ids: string[]) => void;
}) {
  const { board, busy, call, people } = table;
  const present = new Set(board?.tokens.map((t) => t.sheet));
  const players = new Set(
    people.filter((p) => p.role === "player").map((p) => p.id),
  );
  const absent = sheets.filter((s) => !present.has(s.sheet_id));
  const heroes = absent.filter((s) => players.has(s.player));
  async function bring(list: Sheet[], clone = false) {
    const made: string[] = [];
    for (const sheet of list) {
      const { ok, data } = await call("place_piece", {
        scene_name: "Tavolo",
        model: sheet.sheet_id,
        clone,
      });
      if (!ok) break;
      made.push(String(data));
      await new Promise((next) => setTimeout(next));
    }
    if (made.length) place(made);
  }
  return (
    <div className="muster">
      {!board && <p>Apri una mappa per collocare le pedine.</p>}
      <h3>Personaggi e PNG</h3>
      {heroes.length > 1 && (
        <button
          className="turn-primary"
          disabled={busy || !board}
          onClick={() => void bring(heroes)}
        >
          Porta tutto il gruppo ({heroes.length})
        </button>
      )}
      <ul className="bestiary">
        {sheets.map((sheet) => {
          const own = players.has(sheet.player);
          const here = present.has(sheet.sheet_id);
          return (
            <li key={sheet.sheet_id}>
              <span>
                {sheet.data.fields.Nome}
                <small>
                  {own ? "Personaggio" : "PNG"}
                  {here ? " · già tra le pedine" : ""}
                </small>
              </span>
              {!here && (
                <button
                  disabled={busy || !board}
                  onClick={() => void bring([sheet])}
                >
                  Porta al tavolo
                </button>
              )}
              {!own && (
                <button
                  disabled={busy || !board}
                  onClick={() => void bring([sheet], true)}
                >
                  Aggiungi una copia
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!sheets.length && <p>In questa campagna non ci sono ancora schede.</p>}
      {hasLibrary && <Bestiary table={table} place={place} />}
      <h3>Creatura inventata</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          const number = (name: string) =>
            d.get(name) ? { [name]: Number(d.get(name)) } : {};
          void call("add_creatures", {
            name: d.get("name"),
            copies: Number(d.get("copies")),
            hits: Number(d.get("hits")),
            footprint: Number(d.get("size")),
            sheet: { ...number("ac"), ...number("init"), ...number("speed") },
          }).then(({ ok, data }) => {
            if (!ok) return;
            form.reset();
            if (Array.isArray(data)) place(data);
          });
        }}
      >
        <label>
          Nome
          <input name="name" required maxLength={74} />
        </label>
        <div className="numbers">
          <label>
            Quante
            <input
              name="copies"
              type="number"
              required
              min={1}
              max={20}
              defaultValue={1}
            />
          </label>
          <label>
            PF
            <input name="hits" type="number" required min={1} max={9999} />
          </label>
          <label>
            CA
            <input name="ac" type="number" min={0} max={40} />
          </label>
          <label>
            Iniziativa
            <input name="init" type="number" min={-20} max={40} />
          </label>
          <label>
            Velocità in ft
            <input name="speed" type="number" min={0} max={999} step={5} />
          </label>
        </div>
        <label>
          Taglia
          <select name="size">
            {sizes.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy || !board}>Aggiungi e colloca</button>
      </form>
    </div>
  );
}
