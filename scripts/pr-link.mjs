import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const marker = "<!-- dungeonspace-link -->";
export const linkFor = (pr) => {
  assert(/^[1-9]\d*$/.test(pr), "Numero PR non valido");
  return "https://pr-" + pr + ".dungeonspace.pages.dev";
};

export async function checkLink(pr, read, request = fetch) {
  const get = (path) =>
    request(linkFor(pr) + path, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
  const page = await get("/access");
  assert.equal(page.status, 200, "Pagina HTTP " + page.status);
  assert(
    read("index.html").equals(Buffer.from(await page.arrayBuffer())),
    "Il link mostra ancora un'altra versione",
  );
  // The worker must run and refuse anonymous reads.
  const [id] = Object.values(JSON.parse(read("catalog.json")).packs);
  const { status } = await get("/catalog-data/" + id);
  assert.equal(status, 401, "Lettura anonima HTTP " + status);
}

export function linkText(pr, { sha, content, migrations }) {
  return [
    marker,
    "### [Apri il link di prova](" + linkFor(pr) + "/access)",
    "",
    "Mostra questa PR unita alla sua base, al commit `" +
      sha.slice(0, 7) +
      "`. Si aggiorna a ogni push e viene rimosso alla chiusura.",
    "",
    "Account, campagne e schede sono quelli del sito ufficiale: ciò che modifichi o elimini qui cambia anche lì. Accedi con email e password.",
    ...(migrations
      ? [
          "",
          "**Attenzione: questa PR cambia il database.** Le nuove migrazioni si applicano solo con il merge in main. Fino ad allora le funzioni che ne dipendono qui possono non andare.",
        ]
      : []),
    ...(content
      ? [
          "",
          "**Attenzione: i manuali di questa build sono diversi da quelli online.** Vengono caricati solo con il merge in main. Alcune voci qui possono non aprirsi.",
        ]
      : []),
  ].join("\n");
}

async function json(url, token, options = {}, request = fetch) {
  const res = await request(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
  });
  // Never print the URL: it contains the account id.
  if (!res.ok) throw Error((options.method ?? "GET") + " HTTP " + res.status);
  return res.status === 204 ? null : res.json();
}

// Keep one comment for each PR. Only the bot's own comment can be replaced.
export async function writeComment(
  pr,
  body,
  env,
  request = fetch,
  create = true,
) {
  linkFor(pr);
  const repo = "https://api.github.com/repos/" + env.GITHUB_REPOSITORY;
  let found;
  for (let page = 1; !found; page++) {
    const list = await json(
      repo + "/issues/" + pr + "/comments?per_page=100&page=" + page,
      env.GH_TOKEN,
      {},
      request,
    );
    found = list.find(
      (c) =>
        c.user.login === "github-actions[bot]" && c.body.startsWith(marker),
    );
    if (list.length < 100) break;
  }
  if (!found && !create) return;
  await json(
    repo +
      (found ? "/issues/comments/" + found.id : "/issues/" + pr + "/comments"),
    env.GH_TOKEN,
    { method: found ? "PATCH" : "POST", body: JSON.stringify({ body }) },
    request,
  );
}

// Delete only preview deployments of this PR. Production is never listed.
export async function removeLink(pr, env, request = fetch) {
  linkFor(pr);
  assert(/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? ""));
  const base =
    "https://api.cloudflare.com/client/v4/accounts/" +
    env.CLOUDFLARE_ACCOUNT_ID +
    "/pages/projects/dungeonspace/deployments";
  const ids = [];
  for (let page = 1; ; page++) {
    const { result } = await json(
      base + "?env=preview&per_page=25&page=" + page,
      env.CLOUDFLARE_API_TOKEN,
      {},
      request,
    );
    for (const d of result)
      if (
        d.environment === "preview" &&
        d.deployment_trigger?.metadata?.branch === "pr-" + pr
      )
        ids.push(d.id);
    if (result.length < 25) break;
  }
  for (const id of ids) {
    assert(/^[0-9a-f-]+$/.test(id));
    await json(
      base + "/" + id + "?force=true",
      env.CLOUDFLARE_API_TOKEN,
      { method: "DELETE" },
      request,
    );
  }
  return ids.length;
}

if (import.meta.main) {
  const { env } = process;
  const pr = env.PR;
  if (process.argv[2] === "check") {
    for (let attempt = 1; ; attempt++)
      try {
        await checkLink(pr, (name) => readFileSync("dist/" + name));
        break;
      } catch (error) {
        if (attempt >= 20) throw error;
        await sleep(3000);
      }
    console.log("Link pronto", linkFor(pr) + "/access");
  } else if (process.argv[2] === "comment") {
    await writeComment(
      pr,
      linkText(pr, {
        sha: env.HEAD_SHA,
        content: env.CONTENT_CHANGED === "true",
        migrations: env.MIGRATIONS_CHANGED === "true",
      }),
      env,
    );
  } else if (process.argv[2] === "remove") {
    console.log("Versioni rimosse", await removeLink(pr, env));
    const text = "Link di prova rimosso alla chiusura della PR.";
    await writeComment(pr, marker + "\n" + text, env, fetch, false);
  } else throw Error("Usare check, comment o remove");
}
