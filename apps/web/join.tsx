import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Figure } from "./figure";
import { readCharacters } from "./sheet-window";
import { Sheets, type Sheet } from "./sheets";

const name = (s: Sheet) => String(s.data.fields.Nome);
const facts = (s: Sheet) => {
  const { origins, fields } = s.data;
  return [
    origins?.race?.label || fields.Specie,
    origins?.class?.label || fields.Classe,
    fields.Livello && "livello " + fields.Livello,
  ]
    .filter(Boolean)
    .join(" · ");
};
function Likeness({ sheet }: { sheet: Sheet }) {
  const { origins, fields } = sheet.data;
  return (
    <Figure
      fields={fields}
      names={{ class: origins?.class?.label, race: origins?.race?.label }}
    />
  );
}

/** Who sits at the table: a free character, or one made for the occasion. */
export function Join({
  db,
  uid,
  code,
  campaign,
  done,
  close,
}: {
  db: SupabaseClient;
  uid: string;
  code: string;
  campaign: string;
  done: (cid: string, name: string) => void;
  close: () => void;
}) {
  const frame = useRef<HTMLDialogElement>(null);
  const [cast, set] = useState<Sheet[]>();
  const [picked, pick] = useState<string>();
  const [making, make] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const read = useCallback(async () => {
    const rows = await readCharacters(db);
    if (rows) set(rows);
    else warn("Personaggi non disponibili. Controlla la connessione.");
  }, [db]);
  useEffect(() => {
    frame.current?.showModal();
    void read();
  }, [read]);
  const free = cast?.filter((s) => !s.campaign_id) ?? [];
  const taken = cast?.filter((s) => s.campaign_id) ?? [];
  const chosen = free.find((s) => s.sheet_id === picked) ?? free[0];

  async function enter(hero: Sheet) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { data, error } = await db.rpc("join_campaign", {
        code,
        hero: hero.sheet_id,
      });
      if (!error && typeof data === "string") return done(data, name(hero));
      warn(
        error?.code === "PT409"
          ? name(hero) + " è già in una campagna. Scegli un altro personaggio."
          : "Ingresso non riuscito. L’invito può essere scaduto o revocato: chiedi un nuovo codice al master.",
      );
      await read();
    } catch {
      warn("Ingresso non confermato. Controlla la connessione e riprova.");
    } finally {
      wait(false);
    }
  }

  return (
    <dialog
      ref={frame}
      className="join"
      aria-labelledby="ingresso"
      onClose={(event) => {
        // The guided creation is a dialog inside this one.
        if (event.target === event.currentTarget) close();
      }}
    >
      <button
        type="button"
        className="shut"
        disabled={busy}
        onClick={() => frame.current?.close()}
      >
        Non entrare ora
      </button>
      <h2 id="ingresso">Con chi entri?</h2>
      <p>
        {!cast
          ? error
            ? ""
            : "Caricamento dei personaggi…"
          : free.length
            ? `Il personaggio che scegli giocherà in «${campaign}» e in nessun’altra campagna.`
            : `Per entrare in «${campaign}» serve un personaggio${
                taken.length
                  ? " libero, e i tuoi sono tutti in altre campagne"
                  : ", e non ne hai ancora"
              }.`}
      </p>
      {error && <p role="alert">{error}</p>}
      {cast && cast.length > 0 && (
        <div className="lineup" role="group" aria-label="I tuoi personaggi">
          {free.map((s) => (
            <button
              key={s.sheet_id}
              type="button"
              aria-pressed={s === chosen}
              disabled={busy}
              onClick={() => pick(s.sheet_id)}
            >
              <Likeness sheet={s} />
              <strong>{name(s)}</strong>
              <span>{facts(s)}</span>
            </button>
          ))}
          {taken.map((s) => (
            <button key={s.sheet_id} type="button" disabled className="taken">
              <Likeness sheet={s} />
              <strong>{name(s)}</strong>
              <span>Già in «{s.campaign ?? "un’altra campagna"}»</span>
            </button>
          ))}
        </div>
      )}
      <div className="acts">
        {chosen && (
          <button
            type="button"
            className="enter"
            disabled={busy}
            onClick={() => void enter(chosen)}
          >
            {busy ? "Ingresso in corso…" : "Entra con " + name(chosen)}
          </button>
        )}
        {cast ? (
          <button
            type="button"
            className={chosen ? undefined : "enter"}
            disabled={busy}
            onClick={() => make(true)}
          >
            {chosen ? "Crea un personaggio nuovo" : "Crea il tuo personaggio"}
          </button>
        ) : (
          error && (
            <button
              type="button"
              onClick={() => {
                warn("");
                void read();
              }}
            >
              Riprova
            </button>
          )
        )}
      </div>
      {making && (
        <Sheets
          db={db}
          uid={uid}
          forge={{
            cancel: () => make(false),
            done: (saved) => {
              // Whatever happens next, the new character is already saved.
              make(false);
              set((all) => [saved, ...(all ?? [])]);
              pick(saved.sheet_id);
              void enter(saved);
            },
          }}
        />
      )}
    </dialog>
  );
}

/** Where a free character goes, among the tables its player already sits at. */
export function Bring({
  db,
  hero,
  campaigns,
  withCode,
  done,
  close,
}: {
  db: SupabaseClient;
  hero: Sheet;
  campaigns: { id: string; name: string }[];
  withCode: () => void;
  done: (campaign: string) => void;
  close: () => void;
}) {
  const frame = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  useEffect(() => frame.current?.showModal(), []);
  async function enter(c: { id: string; name: string }) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc("bring_character", {
        cid: c.id,
        sid: hero.sheet_id,
      });
      if (!error) return done(c.name);
      warn("Ingresso non riuscito. Aggiorna la pagina e riprova.");
    } catch {
      warn("Ingresso non confermato. Controlla la connessione.");
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={frame}
      className="join narrow"
      aria-labelledby="ingresso"
      onClose={close}
    >
      <h2 id="ingresso">Dove va {name(hero)}?</h2>
      <p>
        {campaigns.length
          ? "Scegli una campagna in cui giochi, oppure usa il codice di un invito."
          : "Non sei ancora giocatore in una campagna. Per entrare serve il codice di un invito."}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="acts column">
        {campaigns.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={busy}
            onClick={() => void enter(c)}
          >
            {c.name}
          </button>
        ))}
        <button
          type="button"
          className={campaigns.length ? undefined : "enter"}
          disabled={busy}
          onClick={withCode}
        >
          Ho un codice
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => frame.current?.close()}
        >
          Annulla
        </button>
      </div>
    </dialog>
  );
}
