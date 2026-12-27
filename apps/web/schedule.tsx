import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Slot = { starts: string; status: string };
/** Date and time of a session, on the clock of who reads it. */
export const when = (starts: string) =>
  new Date(starts).toLocaleString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    // The year only when it is not the current one.
    ...(new Date(starts).getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" as const }),
    hour: "2-digit",
    minute: "2-digit",
  });
function describe(rows: Slot[]) {
  if (rows.some((s) => s.status === "active")) return "Sessione in corso";
  if (rows.some((s) => s.status === "paused")) return "Sessione sospesa";
  const next = rows.find(
    (s) => s.status === "planned" && Date.parse(s.starts) >= Date.now(),
  );
  return next ? when(next.starts) : "Da pianificare";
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
