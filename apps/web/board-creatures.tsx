import { useEffect, useRef, useState } from "react";
import { IconButton } from "./board-icons";
import type { Table, Token } from "./board-table";
import { useCreature } from "./board-creature-sheet";
import type { Lift } from "./board-haul";
import { Coin } from "./board-turns";
import { TokenPreview } from "./catalog-art";
import { readBooks } from "./manuals";
import type { Sheet } from "./sheets";
import { creature, type Creature } from "../../packages/domain/creature";
import { hasLibrary, readDetail, searchCatalog } from "./static-catalog";

const sizes = [
  "Media o più piccola",
  "Grande · 2 × 2",
  "Enorme · 3 × 3",
  "Mastodontica · 4 × 4",
];

type Row = Awaited<ReturnType<typeof searchCatalog>>["rows"][number];

/** What a form asks for: a wrong one says so and gives nothing. */
const filled = (form: HTMLFormElement) =>
  form.reportValidity() ? new FormData(form) : null;
const copiesIn = (form: HTMLFormElement) =>
  Number(new FormData(form).get("copies")) || 1;
const idsOf = (data: unknown) =>
  Array.isArray(data) ? (data as string[]) : [];

function Bestiary({
  table,
  place,
  lift,
}: {
  table: Table;
  place: (ids: string[]) => void;
  lift: Lift;
}) {
  const { board, db, cid, busy, call, warn } = table;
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
  async function make(
    row: Row,
    facts: Creature,
    { name = row.label, copies = 1, hits = facts.hits } = {},
  ) {
    const { ok, data } = await call("add_creatures", {
      name,
      copies,
      hits,
      footprint: facts.size,
      sheet: {
        entry: row.entry,
        source: row.source,
        ...(row.token ? { art: row.token } : {}),
        ...(facts.ac === undefined ? {} : { ac: facts.ac }),
        ...(facts.speed === undefined ? {} : { speed: facts.speed }),
        init: facts.init,
      },
    });
    return ok ? idsOf(data) : [];
  }
  async function add(form: HTMLFormElement) {
    const d = filled(form);
    if (!d || !chosen || !known?.facts) return [];
    const made = await make(chosen, known.facts, {
      name: String(d.get("name")).trim() || chosen.label,
      copies: Number(d.get("copies")),
      hits: Number(d.get("hits")),
    });
    if (made.length) {
      choose(undefined);
      ask("");
    }
    return made;
  }
  /** Pulled from the list: one, as the manual describes it. */
  function pull(event: Parameters<Lift>[0], row: Row) {
    if (!board || busy) return;
    const facts = readDetail(row.entry).then(({ record }) => creature(record));
    lift(event, {
      label: row.label,
      art: row.token,
      size: facts.then(
        ({ size }) => size,
        () => 1,
      ),
      async bring() {
        const known = await facts.catch(() => null);
        if (known) return make(row, known);
        warn("Il manuale non risponde. Riprova.");
        return [];
      },
    });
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
            <li
              key={row.entry}
              className={board ? "liftable" : undefined}
              onPointerDown={(e) => pull(e, row)}
              onDragStart={(e) => e.preventDefault()}
            >
              {row.token ? (
                <TokenPreview path={row.token} />
              ) : (
                <Coin piece={row} />
              )}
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
            void add(e.currentTarget).then((made) => {
              if (made.length) place(made);
            });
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
              tip="Aggiungi e colloca, o trascina sulla mappa"
              className="liftable"
              disabled={busy}
              onPointerDown={(e) => {
                const { form } = e.currentTarget;
                if (!form || !board) return;
                lift(e, {
                  label: chosen.label,
                  art: chosen.token,
                  count: copiesIn(form),
                  size: known.facts!.size,
                  bring: () => add(form),
                });
              }}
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
  faces,
  place,
  lift,
}: {
  table: Table;
  sheets: Sheet[];
  faces: Map<string, string>;
  place: (ids: string[]) => void;
  lift: Lift;
}) {
  const { board, busy, call, people } = table;
  const present = new Map(board?.tokens.map((t) => [t.sheet, t]));
  const players = new Set(
    people.filter((p) => p.role === "player").map((p) => p.id),
  );
  const absent = sheets.filter((s) => !present.has(s.sheet_id));
  const heroes = absent.filter((s) => players.has(s.player));
  async function make(list: Sheet[], clone = false) {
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
    return made;
  }
  async function bring(list: Sheet[], clone = false) {
    const made = await make(list, clone);
    if (made.length) place(made);
  }
  /** A character of the master joins the group, or leaves it. */
  async function enlist(sheet: Sheet, piece?: Token) {
    const id = piece?.id ?? (await make([sheet]))[0];
    if (id)
      await call("set_companion", { piece: id, joined: !piece?.companion });
  }
  async function invent(form: HTMLFormElement) {
    const d = filled(form);
    if (!d) return [];
    const number = (name: string) =>
      d.get(name) ? { [name]: Number(d.get(name)) } : {};
    const { ok, data } = await call("add_creatures", {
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
    });
    if (!ok) return [];
    form.reset();
    return idsOf(data);
  }
  return (
    <div className="muster">
      <p>
        {board
          ? "Trascina una pedina sulla casella che vuoi."
          : "Apri una mappa per collocare le pedine."}
      </p>
      <h3>Personaggi e PNG</h3>
      {heroes.length > 1 && (
        <IconButton
          className="turn-primary liftable"
          icon="group"
          badge={heroes.length}
          label={`Porta tutto il gruppo (${heroes.length})`}
          disabled={busy || !board}
          onClick={() => void bring(heroes)}
          onPointerDown={(e) =>
            lift(e, {
              label: "Tutto il gruppo",
              count: heroes.length,
              bring: () => make(heroes),
            })
          }
        />
      )}
      <ul className="bestiary">
        {sheets.map((sheet) => {
          const own = players.has(sheet.player);
          const piece = present.get(sheet.sheet_id);
          const here = !!piece;
          // A character is one. Others on the map give a copy of themselves.
          const ready = !!board && !busy && !(own && piece?.position);
          const load = {
            label: sheet.data.fields.Nome,
            face: faces.get(sheet.sheet_id),
            size: piece?.size,
          };
          return (
            <li
              key={sheet.sheet_id}
              className={ready ? "liftable" : undefined}
              onPointerDown={(e) =>
                ready &&
                lift(e, {
                  ...load,
                  bring: () =>
                    piece && !piece.position ? [piece.id] : make([sheet], here),
                })
              }
              onDragStart={(e) => e.preventDefault()}
            >
              <Coin piece={load} face={load.face} />
              <span>
                {sheet.data.fields.Nome}
                <small>
                  {own
                    ? "Personaggio"
                    : piece?.companion
                      ? "PNG del gruppo"
                      : "PNG"}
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
                  icon="group"
                  label={
                    piece?.companion
                      ? "Togli dal gruppo"
                      : "Fai entrare nel gruppo"
                  }
                  disabled={busy || !board}
                  onClick={() => void enlist(sheet, piece)}
                />
              )}
              {!own && (
                <IconButton
                  icon="copy"
                  label="Aggiungi una copia"
                  disabled={busy || !board}
                  onClick={() => void bring([sheet], true)}
                  onPointerDown={(e) =>
                    lift(e, { ...load, bring: () => make([sheet], true) })
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      {!sheets.length && <p>In questa campagna non ci sono ancora schede.</p>}
      {hasLibrary && <Bestiary {...{ table, place, lift }} />}
      <h3>Creatura inventata</h3>
      <p>
        Attacchi, tratti e caratteristiche si scrivono dopo, nella sua Scheda.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void invent(e.currentTarget).then((made) => {
            if (made.length) place(made);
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
          tip="Aggiungi e colloca, o trascina sulla mappa"
          className="liftable"
          disabled={busy || !board}
          onPointerDown={(e) => {
            const { form } = e.currentTarget;
            if (!form) return;
            const d = new FormData(form);
            lift(e, {
              label: String(d.get("name")).trim() || "Creatura",
              count: copiesIn(form),
              size: Number(d.get("size")),
              bring: () => invent(form),
            });
          }}
        />
      </form>
    </div>
  );
}
