import { reveal } from "./reveal";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Entry = {
  entry: string;
  source: string;
  version: string;
  edition: number;
  label: string;
  description: string;
};
export function Compendium({ db, cid }: { db: SupabaseClient; cid: string }) {
  const [active, toggle] = useState(false),
    [query, change] = useState(""),
    [rows, set] = useState<Entry[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!active) return;
    let current = true;
    const id = setTimeout(async () => {
      const { data, error } = await db.rpc("compendium", { cid, query });
      if (current) {
        fail(!!error);
        set(data ?? []);
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(id);
    };
  }, [active, query, cid, db]);
  async function download() {
    const { data, error } = await db.rpc("compendium", { cid, query });
    if (error) {
      fail(true);
      set([]);
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "compendio.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <details
      id="catalogo"
      tabIndex={-1}
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        set(undefined);
        fail(false);
      }}
    >
      <summary>Compendio</summary>
      <button type="button" onClick={() => reveal("schede")}>
        Vai alle schede
      </button>
      <label>
        Cerca per nome
        <input
          maxLength={100}
          value={query}
          onChange={(e) => {
            change(e.target.value);
            set(undefined);
            fail(false);
          }}
        />
      </label>
      {failed ? (
        <p>Ricerca non disponibile.</p>
      ) : !rows ? (
        <p>Ricerca in corso…</p>
      ) : !rows.length ? (
        <p>Nessuna voce disponibile per questa campagna.</p>
      ) : (
        <>
          {rows.map((r) => (
            <div
              key={JSON.stringify([r.source, r.version, r.edition, r.entry])}
            >
              <strong>{r.label}</strong>
              <p>{r.description}</p>
              <small>
                {r.edition} · {r.source} · v{r.version}
              </small>
            </div>
          ))}
          <button onClick={download}>Esporta risultati (max 100)</button>
        </>
      )}
    </details>
  );
}
