import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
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

type SheetProps = Props & { version: string };

export function FieldSheets({
  visible,
  ...props
}: SheetProps & { visible: boolean }) {
  // Keep the selection across tabs, but discard rows and stop polling while hidden.
  const [key, choose] = useState("");
  return visible ? (
    <SheetReader {...props} selected={key} choose={choose} />
  ) : null;
}

function SheetReader({
  db,
  cid,
  version,
  selected,
  choose,
}: SheetProps & {
  selected: string;
  choose: Dispatch<SetStateAction<string>>;
}) {
  const [rows, set] = useState<Sheet[]>();
  const [expanded, expand] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    const read = async () => {
      const { data, error } = await db
        .rpc("sheets", { cid })
        .select("sheet_id,data");
      if (!active) return;
      fail(!!error);
      const next: Sheet[] = !error && Array.isArray(data) ? data : [];
      set(next);
      if (!error)
        choose((id) =>
          next.some((row) => row.sheet_id === id)
            ? id
            : (next[0]?.sheet_id ?? ""),
        );
    };
    void read();
    const timer = window.setInterval(read, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db, cid, version, choose]);
  if (failed)
    return <p role="alert">Schede non disponibili. Riprovo tra poco.</p>;
  if (!rows) return <p>Caricamento schede…</p>;
  const sheet = rows.find((row) => row.sheet_id === selected) ?? rows[0];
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
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (!dm || !visible) return;
    let active = true;
    const update = () => refresh((n) => n + 1);
    const timer = window.setTimeout(update, 20000);
    window.addEventListener("focus", update);
    void db
      .from("memberships")
      .select("user_id")
      .eq("campaign_id", cid)
      .eq("role", "player")
      .then(({ data, error }) => {
        if (active)
          set(!error && Array.isArray(data) ? data.map((m) => m.user_id) : []);
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, [db, cid, dm, visible, revision]);
  return (
    <Journal embedded={visible} db={db} cid={cid} dm={dm} players={players} />
  );
}
