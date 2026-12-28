import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const checks = [
  ".github/workflows/check.yml",
  ".github/workflows/database.yml",
];
const green = (runs) =>
  checks.every((path) => runs.some((run) => run.path === path)) &&
  runs.every((run) => run.conclusion === "success");

async function json(url, token, request) {
  const res = await request(url, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: "Bearer " + token },
  });
  // Never print the URL: the Cloudflare one contains the account id.
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.json();
}

const github = (path, env, request) =>
  json(
    "https://api.github.com/repos/" + env.GITHUB_REPOSITORY + path,
    env.GH_TOKEN,
    request,
  );

async function checkRuns(event, sha, env, request) {
  const { workflow_runs: runs } = await github(
    "/actions/runs?event=" + event + "&head_sha=" + sha + "&per_page=100",
    env,
    request,
  );
  return runs.filter((run) => checks.includes(run.path));
}

// Return why main must repeat the checks, or null if the PR already ran them on
// exactly this code. Every doubt is a reason to wait.
export async function whyWait(env, request = fetch) {
  const sha = env.GITHUB_SHA;
  const get = (path) => github(path, env, request);
  const merge = await get("/git/commits/" + sha);
  if (merge.parents.length !== 2) return "non è l’unione di una PR";
  const [base, head] = merge.parents.map((parent) => parent.sha);
  if ((await get("/git/commits/" + head)).tree.sha !== merge.tree.sha)
    return "il codice unito è diverso da quello della PR";
  // CI tests the PR merged into its base. That is the PR's own code only if the
  // PR already contains main.
  if ((await get("/compare/" + base + "..." + head)).behind_by !== 0)
    return "la PR non conteneva l’ultimo main";

  const runs = await checkRuns("pull_request", head, env, request);
  if (!green(runs)) return "i controlli della PR non sono tutti verdi";
  const [{ head_branch: branch }] = runs;
  if (
    runs.some(
      (run) =>
        run.head_branch !== branch ||
        run.head_repository?.full_name !== env.GITHUB_REPOSITORY,
    )
  )
    return "i controlli non vengono da una sola PR del repository";
  const owner = env.GITHUB_REPOSITORY.split("/")[0];
  const prs = (
    await get(
      "/pulls?state=all&per_page=100&head=" +
        encodeURIComponent(owner + ":" + branch),
    )
  ).filter((pr) => pr.head.sha === head);
  if (
    prs.length !== 1 ||
    prs[0].merge_commit_sha !== sha ||
    prs[0].base.ref !== "main"
  )
    return "la PR unita non è riconoscibile";
  // A PR moved to another base keeps the checks it ran on the old one.
  const events = await get("/issues/" + prs[0].number + "/events?per_page=100");
  if (
    events.length === 100 ||
    events.some(({ event }) => event === "base_ref_changed")
  )
    return "la PR ha cambiato base";

  // Compare with the site, not with the previous commit: a skipped release may
  // have left its migrations to this one.
  assert(/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? ""));
  const { result } = await json(
    "https://api.cloudflare.com/client/v4/accounts/" +
      env.CLOUDFLARE_ACCOUNT_ID +
      "/pages/projects/dungeonspace",
    env.CLOUDFLARE_API_TOKEN,
    request,
  );
  const live =
    result.canonical_deployment?.deployment_trigger?.metadata?.commit_hash;
  if (!/^[a-f0-9]{40}$/.test(live ?? "")) return "versione online sconosciuta";
  const { behind_by, files } = await get("/compare/" + live + "..." + sha);
  // GitHub lists at most 300 files.
  if (behind_by !== 0 || !files || files.length >= 300)
    return "differenze dal sito non verificabili";
  if (
    files.some((file) =>
      [file.filename, file.previous_filename].some((name) =>
        name?.startsWith("supabase/"),
      ),
    )
  )
    return "cambia il database";
  return null;
}

// Return "ready" or "superseded". Throw if the site must stay as it is.
export async function gate(
  env,
  { request = fetch, wait = () => sleep(10000), log = console.log } = {},
) {
  let reason;
  for (let attempt = 0; attempt < 150; attempt++) {
    if (attempt) await wait();
    let main, runs;
    try {
      main = (await github("/commits/main", env, request)).sha;
      runs = await checkRuns("push", env.GITHUB_SHA, env, request);
    } catch (error) {
      log("Lettura da GitHub non riuscita, riprovo: " + error.message);
      continue;
    }
    if (main !== env.GITHUB_SHA) return "superseded";
    runs = runs.filter((run) => run.head_branch === "main");
    if (
      runs.some(
        (run) => run.status === "completed" && run.conclusion !== "success",
      )
    )
      throw Error(
        "Un controllo di main non è riuscito. Il sito resta alla versione precedente.",
      );
    if (green(runs)) return "ready";
    if (reason === undefined) {
      try {
        reason = await whyWait(env, request);
      } catch (error) {
        reason = "verifica della PR non riuscita (" + error.message + ")";
      }
      if (reason === null) {
        log(
          "::notice::Codice identico a quello già provato nella PR: pubblico senza attendere la ripetizione.",
        );
        return "ready";
      }
      log("::notice::Attendo i controlli di main: " + reason + ".");
    }
  }
  throw Error("Controlli di main non conclusi in tempo.");
}

if (import.meta.main) {
  try {
    const result = await gate(process.env);
    if (result === "superseded")
      console.log(
        "::warning::NON PUBBLICATO: main è avanzato. Pubblicherà il rilascio del commit più recente.",
      );
    appendFileSync(process.env.GITHUB_OUTPUT, result + "=true\n");
  } catch (error) {
    console.log("::error::" + error.message);
    process.exitCode = 1;
  }
}
