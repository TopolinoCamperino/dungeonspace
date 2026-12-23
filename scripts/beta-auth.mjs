import { ready } from "./beta-settings.mjs";
import { appendFileSync } from "node:fs";
const {
  SUPABASE_PROJECT_ID: ref,
  SUPABASE_ACCESS_TOKEN: token,
  GITHUB_ENV,
} = process.env;
if (!/^[a-z0-9]{20}$/.test(ref ?? "") || !token || !GITHUB_ENV)
  throw Error("Configurazione mancante");
async function request(path) {
  const res = await fetch(
    "https://api.supabase.com/v1/projects/" + ref + path,
    {
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
    },
  );
  if (!res.ok) throw Error("Supabase " + path + " HTTP " + res.status);
  return res.json();
}
const keys = await request("/api-keys?reveal=false");
const key = keys.find(
  (k) =>
    k.type === "publishable" &&
    /^sb_publishable_[a-zA-Z0-9_-]{16,}$/.test(k.api_key),
)?.api_key;
if (!key) throw Error("Chiave pubblicabile assente");
const path = "/config/auth";
const current = await request(path);
if (!ready(current))
  throw Error(
    "Controllare registrazione, provider email, conferma e URL della beta",
  );
appendFileSync(
  GITHUB_ENV,
  "VITE_SUPABASE_URL=https://" +
    ref +
    ".supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=" +
    key +
    "\n",
);
console.log("Registrazione con password e destinazione confermate");
