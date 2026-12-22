import assert from "node:assert/strict";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const bucket = "dungeonspace-preview";

export async function ensureObject(key, bytes, run) {
  const match =
    /^(?:media\/([0-9a-f]{64})|catalog\/([0-9a-f]{64})\.json)$/.exec(key);
  assert(match, "Percorso R2 non valido");
  const expected = match[1] ?? match[2];
  assert.equal(hash(bytes), expected, "Oggetto locale danneggiato");
  const remote = bucket + "/" + key;
  const get = () => run("get", remote);
  let result;
  try {
    result = await get();
  } catch (error) {
    // Wrangler 4.59.1 reports this specific message for a missing remote key.
    if (!String(error.stderr).includes("The specified key does not exist."))
      throw error;
    await run("put", remote, bytes);
    result = await get();
  }
  assert.equal(hash(result), expected, "Oggetto R2 diverso dalla build");
}

export async function upload(kind, cli = process.env.WRANGLER_JS) {
  assert(
    cli &&
      process.env.CLOUDFLARE_API_TOKEN &&
      process.env.CLOUDFLARE_ACCOUNT_ID,
    "Configurazione R2 incompleta",
  );
  assert(kind === "media" || kind === "catalog");
  const media = kind === "media";
  const index = JSON.parse(readFileSync("dist/catalog.json"));
  const assets = JSON.parse(readFileSync(".local/library/assets.json"));
  assert.equal(hash(JSON.stringify(assets)), index.mediaVersion);
  const queue = [
    ...new Set(
      media
        ? Object.values(assets).map((a) => a[0])
        : Object.values(index.packs),
    ),
  ];
  assert(queue.length > 0);
  const invoke = promisify(execFile);
  function runner(file) {
    return async (action, object, bytes) => {
      const flags = bytes
        ? [
            "--file",
            resolve(file),
            "--content-type",
            media ? "application/octet-stream" : "application/json",
          ]
        : ["--pipe"];
      const args = [cli, "r2", "object", action, object, "--remote", ...flags];
      const { stdout } = await invoke(process.execPath, args, {
        cwd: process.env.RUNNER_TEMP || process.cwd(),
        encoding: "buffer",
        maxBuffer: 64 * 1024 * 1024,
        timeout: 120000,
        windowsHide: true,
      });
      return stdout;
    };
  }
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) {
        const id = queue.pop();
        assert(/^[0-9a-f]{64}$/.test(id));
        const key = media ? "media/" + id : "catalog/" + id + ".json";
        const file = media
          ? ".local/library/" + id + ".bin"
          : ".local/books/" + id + ".json";
        const data = readFileSync(file);
        for (let attempt = 0; ; attempt++) {
          try {
            await ensureObject(key, data, runner(file));
            break;
          } catch (error) {
            if (error.stderr === undefined) throw error;
            if (/\b(?:401|403)\b|Forbidden|Unauthorized/.test(error.stderr))
              throw Error(
                "Accesso R2 negato. Verificare i permessi del token Cloudflare",
              );
            if (attempt >= 3)
              throw Error("Operazione Wrangler fallita per " + key);
            await sleep(1000 * (attempt + 1));
          }
        }
        console.log(kind, id.slice(0, 8), queue.length);
      }
    }),
  );
}

if (import.meta.main) {
  const index = hash(readFileSync("dist/catalog.json"));
  await upload("media");
  await upload("catalog");
  assert.equal(hash(readFileSync("dist/catalog.json")), index);
  appendFileSync(process.env.GITHUB_OUTPUT, "catalog=" + index + "\n");
}
