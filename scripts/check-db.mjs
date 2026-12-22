import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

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
      if (file === "20261222010000_ability_scores.sql") {
        const [before, after] = readFileSync("scripts/score-transition.sql", "utf8").split("-- apply migration");
        await db.exec(before);
        await db.exec(sql);
        await db.exec(after);
        console.log("OK transizione caratteristiche · nuovo client compatibile, vecchia creazione bloccata dopo la migrazione");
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
