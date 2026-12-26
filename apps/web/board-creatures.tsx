import { useEffect, useRef, useState } from "react";
import { IconButton } from "./board-icons";
import type { Table } from "./board-table";
import { useCreature } from "./board-creature-sheet";
import { TokenPreview } from "./catalog-art";
import { readBooks } from "./manuals";
import type { Sheet } from "./sheets";
import { hasLibrary, searchCatalog } from "./static-catalog";

const sizes = [
  "Media o più piccola",
  "Grande · 2 × 2",
  "Enorme · 3 × 3",
  "Mastodontica · 4 × 4",
];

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
          <div className="piece-actions">
            <IconButton
              type="submit"
              icon="put"
              label="Aggiungi e colloca"
              disabled={busy}
            />
            <IconButton
              icon="close"
              label="Annulla"
              onClick={() => choose(undefined)}
            />
          </div>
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
        <IconButton
          className="turn-primary"
          icon="group"
          badge={heroes.length}
          label={`Porta tutto il gruppo (${heroes.length})`}
          disabled={busy || !board}
          onClick={() => void bring(heroes)}
        />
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
                <IconButton
                  icon="put"
                  label="Porta al tavolo"
                  disabled={busy || !board}
                  onClick={() => void bring([sheet])}
                />
              )}
              {!own && (
                <IconButton
                  icon="copy"
                  label="Aggiungi una copia"
                  disabled={busy || !board}
                  onClick={() => void bring([sheet], true)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {!sheets.length && <p>In questa campagna non ci sono ancora schede.</p>}
      {hasLibrary && <Bestiary table={table} place={place} />}
      <h3>Creatura inventata</h3>
      <p>
        Attacchi, tratti e caratteristiche si scrivono dopo, nella sua Scheda.
      </p>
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
            sheet: {
              kin: crypto.randomUUID(),
              ...number("ac"),
              ...number("init"),
              ...number("speed"),
            },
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
        <IconButton
          type="submit"
          icon="put"
          label="Aggiungi e colloca"
          disabled={busy || !board}
        />
      </form>
    </div>
  );
}
