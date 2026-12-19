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
      await db.exec(readFileSync(dir + "/" + file, "utf8"));
      console.log("OK", file);
    }
  }
} catch (error) {
  console.error(error.message, error.where, error.position);
  process.exitCode = 1;
} finally {
  await db.close();
}
