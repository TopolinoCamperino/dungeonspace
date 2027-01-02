import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

// Data written before a migration, checked after it. Each one ends with a rollback.
const transitions = {
  "20261222010000_ability_scores.sql": [
    "scripts/score-transition.sql",
    "caratteristiche · nuovo client compatibile, vecchia creazione bloccata dopo la migrazione",
  ],
  "20261224190000_free_characters.sql": [
    "scripts/character-transition.sql",
    "personaggi · schede, cronologia e pedine al loro posto, proprietà ai giocatori",
  ],
  "20261225190000_reset_players.sql": [
    "scripts/reset-transition.sql",
    "azzeramento · campagne e personaggi eliminati, account e compendio conservati",
  ],
  "20270110000000_account_maps.sql": [
    "scripts/maps-transition.sql",
    "mappe · una sola per account, scene e tavoli al loro posto",
  ],
};
const db = new PGlite();
try {
  await db.exec(readFileSync("scripts/supabase-fixture.sql", "utf8"));
  for (const dir of ["supabase/migrations", "supabase/tests"]) {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    if (!files.length) throw Error("File SQL mancanti in " + dir);
    for (const file of files) {
      const sql = readFileSync(dir + "/" + file, "utf8");
      const transition = transitions[file];
      if (transition) {
        const [before, after] = readFileSync(transition[0], "utf8").split("-- apply migration");
        await db.exec(before);
        await db.exec(sql);
        await db.exec(after);
        console.log("OK transizione " + transition[1]);
      }
      await db.exec(sql);
      console.log("OK", file);
    }
  }
} catch (error) {
  console.error(error.message, error.where, error.position);
  process.exitCode = 1;
} finally {
  await db.close();
}
