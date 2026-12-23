import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  stats,
  manual,
  values,
  inFeet,
  measure,
} from "../../packages/domain/sheet";
import { SheetPreview } from "./sheet-preview";
import "./sheets.css";
import { Journal } from "./journal";

type Props = { db: SupabaseClient; cid: string };
type Sheet = {
  sheet_id: string;
  data: { fields: Record<string, string> };
};

export function FieldSheets({ db, cid, version }: Props & { version: string }) {
  const [rows, set] = useState<Sheet[]>();
  const [expanded, expand] = useState(false);
  const [key, choose] = useState("");
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    const read = async () => {
      const { data, error } = await db
        .rpc("sheets", { cid })
        .select("sheet_id,data");
      if (!active) return;
      fail(!!error);
      set(Array.isArray(data) ? data : []);
    };
    void read();
    const timer = window.setInterval(read, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db, cid, version]);
  if (failed)
    return <p role="alert">Schede non disponibili. Riprovo tra poco.</p>;
  if (!rows) return <p>Caricamento schede…</p>;
  const sheet = rows.find((row) => row.sheet_id === key) ?? rows[0];
  if (!sheet)
    return (
      <p>Nessuna scheda assegnata. Crea o assegna una scheda dalla campagna.</p>
    );
  const fields = inFeet(sheet.data.fields);
  return (
    <div className="field-sheet">
      <label>
        Personaggio
        <select value={sheet.sheet_id} onChange={(e) => choose(e.target.value)}>
          {rows.map((row) => (
            <option key={row.sheet_id} value={row.sheet_id}>
              {row.data.fields.Nome}
            </option>
          ))}
        </select>
      </label>
      <dl>
        {[...values, ...stats, ...manual].map(
          (name) =>
            fields[name] != null &&
            fields[name] !== "" && (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{measure(name, fields[name])}</dd>
              </div>
            ),
        )}
      </dl>
      <details onToggle={(event) => expand(event.currentTarget.open)}>
        <summary>Scheda completa e tiri</summary>
        {expanded && (
          <SheetPreview
            key={sheet.sheet_id}
            {...sheet.data}
            fields={fields}
            playable
          />
        )}
      </details>
      <p>Per modificare la scheda, apri Schede personaggio nella campagna.</p>
    </div>
  );
}

export function FieldJournal({
  db,
  cid,
  dm,
  visible,
}: Props & { dm: boolean; visible: boolean }) {
  const [players, set] = useState<string[]>([]);
  useEffect(() => {
    if (!dm || !visible) return;
    let active = true;
    void db
      .from("memberships")
      .select("user_id")
      .eq("campaign_id", cid)
      .eq("role", "player")
      .then(({ data }) => {
        if (active && Array.isArray(data)) set(data.map((m) => m.user_id));
      });
    return () => {
      active = false;
    };
  }, [db, cid, dm, visible]);
  return (
    <Journal embedded={visible} db={db} cid={cid} dm={dm} players={players} />
  );
}
