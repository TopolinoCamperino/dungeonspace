import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Spellbook = Record<string, Record<string, string>>;
type Spell = { version: string; entry: string; label: string; source: string };
const perPage = 8;
const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function SpellSources({ book }: { book?: Spellbook }) {
  return (
    <>
      {Object.entries(book ?? {}).map(([version, entries]) => (
        <details key={version} className="spell-sources">
          <summary>
            XPHB · 2024 ·{" "}
            {Object.keys(entries).length === 1
              ? "1 riferimento"
              : Object.keys(entries).length + " riferimenti"}
          </summary>
          <small>Versione {version}</small>
          {Object.entries(entries).map(([id, name]) => (
            <p key={id}>
              {name} · {id}
            </p>
          ))}
        </details>
      ))}
    </>
  );
}

export function SpellPicker({
  db,
  cid,
  book = {},
  levels,
  maxLevel,
  requireLevel=false,
  disabled = false,
  change,
}: {
  db: SupabaseClient;
  cid: string;
  book?: Spellbook;
  levels?: Map<string, number>;
  maxLevel?:number;
  requireLevel?:boolean;
  disabled?: boolean;
  change: (b: Spellbook) => void;
}) {
  const [rows, setRows] = useState<Spell[]>();
  const [failed, fail] = useState(false);
  const [refresh, reload] = useState(0);
  const [search, find] = useState("");
  const [selectedOnly, filter] = useState(false);
  const [offset, move] = useState(0);
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const abort = new AbortController();
    setRows(undefined);
    fail(false);
    void db
      .rpc("available_spells", { cid })
      .abortSignal(abort.signal)
      .then(({ data, error }) => {
        if (abort.signal.aborted) return;
        if (error || !Array.isArray(data)) fail(true);
        else setRows(data);
      });
    return () => abort.abort();
  }, [cid, db, refresh]);
  const saved = Object.entries(book).flatMap(([version, entries]) =>
    Object.entries(entries).map(([entry, label]) => ({
      version,
      entry,
      label,
      source: "XPHB",
    })),
  );
  const known = new Map(saved.map((s) => [s.entry, s]));
  const live = new Map(rows?.map((s) => [s.entry, s]));
  const term = normalize(search);
  const matching = [
    ...saved,
    ...(selectedOnly ? [] : (rows ?? []).filter((s) => !known.has(s.entry) &&
      (maxLevel===undefined || (levels?.get(s.version + "/" + s.entry) ?? (requireLevel?Infinity:0)) <= maxLevel))),
  ]
    .filter((s) => normalize(s.label).includes(term))
    .sort((a, b) => a.label.localeCompare(b.label, "it"));
  const first = Math.min(
    offset,
    Math.max(0, Math.floor((matching.length - 1) / perPage) * perPage),
  );
  function toggle({ entry, version, label }: Spell) {
    const next = { ...book };
    const group = { ...next[version] };
    if (known.has(entry)) delete group[entry];
    else group[entry] = label;
    if (Object.keys(group).length) next[version] = group;
    else delete next[version];
    if (selectedOnly || !live.has(entry))
      searchBox.current?.focus({ preventScroll: true });
    change(next);
  }
  return (
    <fieldset className="spell-picker" disabled={disabled}>
      <legend>Incantesimi</legend>
      <p>Player’s Handbook · 2024</p>
      <p>
        Seleziona le voci e salva la scheda per confermare. Le note manuali
        restano separate.
      </p>
      <label>
        Cerca incantesimo
        <input
          type="search"
          ref={searchBox}
          value={search}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          onChange={(e) => {
            find(e.target.value);
            move(0);
          }}
        />
      </label>
      <div className="spell-tools">
        <button
          type="button"
          aria-pressed={selectedOnly}
          onClick={() => {
            filter(!selectedOnly);
            move(0);
          }}
        >
          Solo selezionati ({saved.length})
        </button>
        <button type="button" onClick={() => reload((v) => v + 1)}>
          Aggiorna incantesimi
        </button>
      </div>
      {failed ? (
        <p role="alert">
          Catalogo non disponibile. Riprova con “Aggiorna incantesimi”.
        </p>
      ) : !rows ? (
        <p>Caricamento…</p>
      ) : null}
      <p role="status">
        {matching.length
          ? first +
            1 +
            "–" +
            Math.min(matching.length, first + perPage) +
            " di " +
            matching.length
          : search
            ? "Nessun risultato. Prova un altro nome."
            : selectedOnly
              ? "Nessun incantesimo selezionato."
              : rows
                ? "Nessun incantesimo disponibile."
                : ""}
      </p>
      {matching.slice(first, first + perPage).map((s) => {
        const current = live.get(s.entry);
        const archived =
          rows &&
          known.has(s.entry) &&
          (current?.version !== s.version || current.label !== s.label);
        return (
          <label key={s.entry} className="spell-option">
            <input
              type="checkbox"
              checked={known.has(s.entry)}
              onChange={() => toggle(s)}
            />
            <span>
              {s.label}
              {archived && (
                <small>
                  Archiviato. Se lo rimuovi e salvi, questa versione non sarà
                  più disponibile.
                </small>
              )}
            </span>
          </label>
        );
      })}
      {matching.length > perPage && (
        <div className="spell-tools">
          <button
            type="button"
            disabled={!first}
            onClick={() => move(first - perPage)}
          >
            Precedenti
          </button>
          <button
            type="button"
            disabled={first + perPage >= matching.length}
            onClick={() => move(first + perPage)}
          >
            Successivi
          </button>
        </div>
      )}
      <SpellSources book={book} />
    </fieldset>
  );
}
