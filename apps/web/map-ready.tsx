import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  frame,
  type AtlasRow,
  type LibraryMap,
  type Prepared,
} from "../../packages/domain/library-map";
import { bookOf } from "../../packages/domain/manuals";
import { measure } from "./library-picture";
import { Prepare } from "./map-table";

/** A map without walls: one of the account, or still only in its manual. */
export type Bare = { title: string; id?: string; manual?: LibraryMap };

/** What a campaign asked to prepare, until its table opens. */
export const toPrepare = new Map<string, Bare>();

/** Gives the account its own copy of a map of the manuals. */
export async function claim(db: SupabaseClient, map: LibraryMap) {
  const { width, height } = await measure(map.dm);
  const { step, ...part } = frame(width, height, map.grid);
  const { error } = await db.rpc("add_library_map", {
    cid: null,
    heading: map.title.slice(0, 120),
    book: bookOf(map.source),
    image: { ...part, dm: map.dm, player: map.player ?? map.dm },
    step,
  });
  if (error) throw error;
}

/** Prepares a map at the table, which shows it to the players only at the end. */
export function PrepareHere({
  db,
  bare,
  bring,
  onClose,
}: {
  db: SupabaseClient;
  bare: Bare;
  /** Puts it on the table. Returns what went wrong, if anything. */
  bring: (id: string) => Promise<string | undefined>;
  onClose: () => void;
}) {
  const [row, set] = useState<(AtlasRow & { library: Prepared }) | null>();
  const [fresh, find] = useState(false);
  const [tick, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const look = async () => {
      const { data, error } = await db.rpc("atlas");
      if (error) throw error;
      return (data as AtlasRow[]).find(
        (one): one is AtlasRow & { library: Prepared } =>
          !!one.library &&
          (bare.id ? one.id === bare.id : one.library.dm === bare.manual?.dm),
      );
    };
    void (async () => {
      let found = await look();
      if (!found && bare.manual && active) {
        await claim(db, bare.manual);
        if (active) find(!bare.manual.grid);
        found = await look();
      }
      if (active) set(found ?? null);
    })().catch(() => active && set(null));
    return () => {
      active = false;
    };
  }, [db, bare, tick]);
  if (!row)
    return (
      <div className="board-empty">
        <h2>{bare.title}</h2>
        {row === undefined ? (
          <p role="status">Apro l’editor…</p>
        ) : (
          <p role="alert">
            Mappa non disponibile. Controlla la connessione e riprova.
          </p>
        )}
        <button type="button" onClick={onClose}>
          Annulla
        </button>
      </div>
    );
  return (
    <Prepare
      {...{ db, row, fresh, onClose }}
      bring={() => bring(row.id)}
      onAligned={() => refresh((n) => n + 1)}
    />
  );
}
