import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Slot = { starts: string; status: string };
function describe(rows: Slot[]) {
  if (rows.some((s) => s.status === "active")) return "Sessione in corso";
  if (rows.some((s) => s.status === "paused")) return "Sessione sospesa";
  const next = rows.find(
    (s) => s.status === "planned" && Date.parse(s.starts) >= Date.now(),
  );
  return next
    ? new Date(next.starts).toLocaleString("it-IT", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Da pianificare";
}

export function Schedule({
  db,
  cid,
  version,
}: {
  db: SupabaseClient;
  cid: string;
  version: number;
}) {
  const [label, set] = useState("Calendario…");
  useEffect(() => {
    let active = true;
    async function read() {
      const { data, error } = await db
        .rpc("session_list", { cid })
        .select("starts,status");
      if (active)
        set(
          error || !Array.isArray(data)
            ? "Calendario non disponibile"
            : describe(data),
        );
    }
    void read();
    window.addEventListener("focus", read);
    return () => {
      active = false;
      window.removeEventListener("focus", read);
    };
  }, [db, cid, version]);
  return <span>{label}</span>;
}
