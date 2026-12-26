import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  bookOf,
  core,
  manuals,
  optional,
  type Books,
} from "../../packages/domain/manuals";
import { libraryMaps } from "./static-catalog";
import { Relic } from "./relics";
import "./manuals.css";

/** The manuals of a campaign, or undefined until they are known. */
export async function readBooks(db: SupabaseClient, cid: string) {
  const { data, error } = await db.rpc("campaign_books", { cid });
  // Between a release and its database the choice does not exist yet.
  if (error && error.code !== "PGRST202") throw error;
  return (Array.isArray(data) && data.length ? data : null) as Books;
}

function Shelf({
  chosen,
  choose,
  disabled,
}: {
  chosen: string[];
  choose: (books: string[]) => void;
  disabled: boolean;
}) {
  const [maps, count] = useState<Record<string, number>>({});
  useEffect(() => {
    let active = true;
    void libraryMaps()
      .then((all) => {
        const found: Record<string, number> = {};
        for (const map of all) {
          const book = bookOf(map.source);
          found[book] = (found[book] ?? 0) + 1;
        }
        if (active) count(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  function volume(id: string, fixed = false) {
    return (
      <label key={id} className="volume">
        <input
          type="checkbox"
          checked={fixed || chosen.includes(id)}
          disabled={fixed || disabled}
          onChange={(e) =>
            choose(
              e.target.checked
                ? [...chosen, id]
                : chosen.filter((other) => other !== id),
            )
          }
        />
        <span>
          <strong>{manuals[id]}</strong>
          {!!maps[id] && (
            <small>{maps[id] === 1 ? "1 mappa" : maps[id] + " mappe"}</small>
          )}
        </span>
      </label>
    );
  }
  return (
    <div className="shelf">
      <fieldset>
        <legend>Sempre inclusi</legend>
        {core.map((id) => volume(id, true))}
      </fieldset>
      {optional.map(({ title, books }) => (
        <fieldset key={title}>
          <legend>{title}</legend>
          {books.map((id) => volume(id))}
        </fieldset>
      ))}
    </div>
  );
}

/** The last step of a new campaign. */
export function NewCampaign({
  title,
  create,
  close,
}: {
  title: string;
  /** False when the campaign was not created. */
  create: (books: string[]) => Promise<boolean>;
  close: () => void;
}) {
  const frame = useRef<HTMLDialogElement>(null);
  const [chosen, choose] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => frame.current?.showModal(), []);
  return (
    <dialog
      ref={frame}
      className="join"
      aria-labelledby="scelta-manuali"
      onCancel={(event) => busy && event.preventDefault()}
      onClose={close}
    >
      <button
        type="button"
        className="shut"
        disabled={busy}
        onClick={() => frame.current?.close()}
      >
        Torna indietro
      </button>
      <h2 id="scelta-manuali">Quali manuali porti con te?</h2>
      <p>
        «{title}» avrà nel compendio e tra le mappe solo i manuali scelti. Puoi
        cambiarli in seguito.
      </p>
      <Shelf chosen={chosen} choose={choose} disabled={busy} />
      {failed && (
        <p role="alert">
          Campagna non creata. Controlla la connessione e riprova.
        </p>
      )}
      <div className="acts">
        <button
          type="button"
          className="enter"
          disabled={busy}
          onClick={async () => {
            wait(true);
            fail(false);
            const created = await create([...core, ...chosen]);
            if (created) return;
            fail(true);
            wait(false);
          }}
        >
          {busy ? "Creazione in corso…" : "Crea campagna"}
        </button>
      </div>
    </dialog>
  );
}

/** The same choice, for a campaign that already exists. */
export function CampaignManuals({
  db,
  cid,
  onChange,
}: {
  db: SupabaseClient;
  cid: string;
  onChange: () => void;
}) {
  const [open, toggle] = useState(false);
  const [chosen, choose] = useState<string[]>();
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    choose(undefined);
    say("");
    readBooks(db, cid)
      .then((books) => {
        if (active) choose(books ?? optional.flatMap((group) => group.books));
      })
      .catch(() => {
        if (active) say("Manuali non disponibili. Riapri la sezione.");
      });
    return () => {
      active = false;
    };
  }, [db, cid, open]);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <Relic name="catalogo" />
        Manuali della campagna
      </summary>
      <p>
        Compendio e mappe della campagna seguono questa scelta. Le mappe già
        preparate restano al loro posto.
      </p>
      {chosen && (
        <>
          <Shelf
            chosen={chosen}
            choose={(books) => {
              choose(books);
              say("");
            }}
            disabled={busy}
          />
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              wait(true);
              try {
                const { error } = await db.rpc("set_campaign_books", {
                  cid,
                  chosen: [...new Set([...core, ...chosen])],
                });
                say(
                  error
                    ? "Manuali non salvati. Controlla la connessione e riprova."
                    : "Manuali aggiornati.",
                );
                if (!error) onChange();
              } finally {
                wait(false);
              }
            }}
          >
            Salva i manuali
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
