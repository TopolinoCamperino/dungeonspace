import { appendFileSync } from "node:fs";
const {
  SUPABASE_PROJECT_ID: ref,
  SUPABASE_ACCESS_TOKEN: token,
  GITHUB_ENV,
} = process.env;
if (!/^[a-z0-9]{20}$/.test(ref ?? "") || !token || !GITHUB_ENV)
  throw Error("Configurazione mancante");
const site = "https://dungeonspace.pages.dev";
const redirect = site + "/access";
async function request(path, body) {
  const res = await fetch(
    "https://api.supabase.com/v1/projects/" + ref + path,
    {
      method: body ? "PATCH" : "GET",
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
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
if (
  current.site_url &&
  ![
    site,
    site + "/",
    "http://localhost:3000",
    "http://localhost:3000/",
  ].includes(current.site_url)
)
  throw Error("Site URL già assegnato");
const allowed = (c) =>
  (c.uri_allow_list || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const ready = (c) =>
  c.disable_signup === true &&
  c.site_url === site &&
  allowed(c).includes(redirect);
if (!ready(current)) {
  await request(path, {
    disable_signup: true,
    site_url: site,
    uri_allow_list: [...new Set([...allowed(current), redirect])].join(","),
  });
  if (!ready(await request(path))) throw Error("Verifica Auth fallita");
}
appendFileSync(
  GITHUB_ENV,
  "VITE_SUPABASE_URL=https://" +
    ref +
    ".supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=" +
    key +
    "\n",
);
console.log("Auth su invito e destinazione confermate");
