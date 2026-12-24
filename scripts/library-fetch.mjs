import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { copy, pin, root, samples, sha256 } from "./library-store.mjs";

// It runs before any dependency is installed: only here is the token present.
const bucket = "dungeonspace-preview";

/** An object of the private bucket, or undefined if it is not there. */
export async function readObject(key, env, request = fetch) {
  const res = await request(
    "https://api.cloudflare.com/client/v4/accounts/" +
      env.CLOUDFLARE_ACCOUNT_ID +
      "/r2/buckets/" +
      bucket +
      "/objects/" +
      key,
    {
      headers: { Authorization: "Bearer " + env.CLOUDFLARE_API_TOKEN },
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    },
  );
  if (res.status === 404) return;
  if (!res.ok) throw Error("Bucket HTTP " + res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== /[a-f0-9]{64}/.exec(key)?.[0])
    throw Error("Oggetto del bucket diverso dal suo nome");
  return bytes;
}

export async function fetchCopy(env, write, request) {
  // Pull requests from forks receive no secrets.
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) return false;
  const bytes =
    pin.sha256 &&
    (await readObject("source/" + pin.sha256 + ".json", env, request));
  if (!bytes) return false;
  write(copy, bytes);
  if (env.DS_SAMPLES) {
    const { assets } = JSON.parse(bytes);
    for (const id of new Set(samples.map((path) => assets[path][0]))) {
      const archive = await readObject("media/" + id, env, request);
      if (!archive) throw Error("Archivio assente dal bucket");
      write(root + id + ".bin", archive);
    }
  }
  return true;
}

if (import.meta.main) {
  mkdirSync(root, { recursive: true });
  const stored = await fetchCopy(process.env, writeFileSync);
  console.log(
    stored
      ? "Manuali letti dal bucket"
      : "Copia dei manuali non disponibile: la build la ricrea da 5etools",
  );
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, "stored=" + stored + "\n");
}
