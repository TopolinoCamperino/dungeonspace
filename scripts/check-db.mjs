import { existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

function hasSql(path) {
  return (
    existsSync(path) &&
    readdirSync(path, { recursive: true }).some((file) => file.endsWith(".sql"))
  );
}

if (!hasSql("supabase/migrations")) {
  console.log("Nessuna migrazione Supabase presente.");
} else {
  if (!hasSql("supabase/tests"))
    throw Error(
      "Aggiungere test SQL delle policy in supabase/tests prima di pubblicare le migrazioni",
    );
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, "exec", "supabase", "test", "db", "--local"],
    { stdio: "inherit" },
  );
}
