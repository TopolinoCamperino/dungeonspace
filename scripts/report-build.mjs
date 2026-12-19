import { collect, report } from "./quotas.mjs";
const { line, warn, stop } = report(
  collect("dist"),
  process.env.GITHUB_SHA,
  process.env.GITHUB_RUN_ID,
);
console.log(line);
if (warn)
  console.log(
    "::warning::Verificare il peso della build o il numero di file prima del prossimo rilascio.",
  );
if (stop) throw Error("Limite statico superato");
