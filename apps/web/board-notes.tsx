import type { SupabaseClient } from "@supabase/supabase-js";
import { nameOf, type Person } from "./board-table";
import { Journal } from "./journal";

export function FieldJournal({
  db,
  cid,
  dm,
  visible,
  people,
}: {
  db: SupabaseClient;
  cid: string;
  dm: boolean;
  visible: boolean;
  people: Person[];
}) {
  const players = people.filter((person) => person.role === "player");
  return (
    <Journal
      embedded={visible}
      db={db}
      cid={cid}
      dm={dm}
      players={players.map((person) => person.id)}
      names={Object.fromEntries(
        players.map((person) => [person.id, nameOf(person)]),
      )}
    />
  );
}
