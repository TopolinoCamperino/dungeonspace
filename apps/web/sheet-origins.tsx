import { campaignOrigin } from "../../packages/domain/character-options";
import { splitDescription } from "./catalog-description";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

const slots = ["class", "race", "background", "feat"] as const;
const labels = {
  class: "Classe",
  race: "Specie",
  background: "Background",
  feat: "Talento",
};
type Slot = (typeof slots)[number];
type Reference = {
  source: string;
  version: string;
  entry: string;
  label: string;
  edition: number;
};
export type Origins = Partial<Record<Slot, Reference>>;
type Choice = { category: Slot; ref: Reference; description: string };

const key = (r: Reference) =>
  JSON.stringify([r.source, r.version, r.edition, r.entry]);

export function OriginHistory({ origins }: { origins?: Origins }) {
  return (
    <>
      {slots.map((slot) => {
        const ref = origins?.[slot];
        return (
          ref && (
            <p key={slot}>
              {labels[slot]} · {ref.label} · {ref.source} {ref.edition} ·{" "}
              {ref.entry} · v{ref.version}
            </p>
          )
        );
      })}
    </>
  );
}

export function SheetOrigins({
  creating, only,
  db,
  cid,
  origins = {},
  change,
}: {
  only?: Slot; creating?:boolean; db: SupabaseClient;
  cid: string;
  origins?: Origins;
  change: (next: Origins) => void;
}) {
  const [choices, set] = useState<Choice[]>();
  const [failed, fail] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fail(false);
    set(undefined);
    void db
      .rpc("sheet_origins", { cid })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error || !Array.isArray(data)) fail(true);
        else set(data);
      });
    return () => controller.abort();
  }, [cid, db, version]);
  return (
    <fieldset className="origin-picker">
      <legend>Origini e classe</legend>
      <p>Catalogo della campagna · Player’s Handbook 2024</p>
      {failed ? (
        <p role="alert">
          Catalogo non disponibile. Le scelte salvate restano sulla scheda.
        </p>
      ) : !choices ? (
        <p>Caricamento delle opzioni…</p>
      ) : !choices.length ? (
        <p>Nessuna opzione attiva. Puoi compilare la scheda a mano.</p>
      ) : (
        <p>
          Scegli le voci del personaggio. Apri la descrizione di una voce per
          consultarne i dettagli.
        </p>
      )}
      {(!choices || failed) && <OriginHistory origins={origins} />}
      {choices && (
        <div className="origin-grid">
          {slots.map((slot) => {
            if((only && only!==slot)||(creating&&slot==="feat"))return null;
            const available = choices.filter((row) =>
              row.category === slot && (slot !== "feat" || campaignOrigin(row.ref.label)),
            );
            const saved = origins[slot];
            if (!available.length && !saved) return null;
            const selected =
              saved && available.find((row) => key(row.ref) === key(saved));
            const description =
              selected && splitDescription(selected.description);
            return (
              <div key={slot}>
                <label>
                  {labels[slot]}
                  <select
                    aria-label={labels[slot]}
                    value={saved ? key(saved) : ""}
                    onChange={(event) => {
                      const next = { ...origins };
                      const row = available.find(
                        (c) => key(c.ref) === event.target.value,
                      );
                      if (row) next[slot] = row.ref;
                      else delete next[slot];
                      change(next);
                    }}
                  >
                    <option value="">Da scegliere</option>
                    {saved && !selected && (
                      <option value={key(saved)} disabled>
                        {saved.label} · archiviata
                      </option>
                    )}
                    {available.map(({ ref }) => (
                      <option key={key(ref)} value={key(ref)}>
                        {ref.label}
                      </option>
                    ))}
                  </select>
                </label>
                {saved && !selected && (
                  <p>
                    Voce archiviata. Se la rimuovi e salvi, non potrai
                    selezionarla di nuovo.
                  </p>
                )}
                {selected && description && (
                  <details>
                    <summary>{description.summary.split("\n")[0]}</summary>
                    {description.summary.includes("\n") && (
                      <p>
                        {description.summary.split("\n").slice(1).join("\n")}
                      </p>
                    )}
                    <small>
                      {description.page && <>p. {description.page} · </>}
                      {selected.ref.source} · {selected.ref.entry} · v
                      {selected.ref.version}
                    </small>
                    {description.page && (
                      <details>
                        <summary>Attribuzione SRD</summary>
                        <small>{description.attribution}</small>
                      </details>
                    )}
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button type="button" onClick={() => refresh((n) => n + 1)}>
        Aggiorna opzioni
      </button>
    </fieldset>
  );
}
