import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { digest } from "./srd-projection.mjs";
import { verifyArtifacts } from "./preview-artifacts.mjs";

const env = process.env;
const session = env.PREVIEW_SESSION_TOKEN;
// Keep the test session out of Git, Wrangler and the upload scripts.
delete env.PREVIEW_SESSION_TOKEN;
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const repo = "TopolinoCamperino/dungeonspace";
const sha = git("rev-parse", "HEAD");
const branch = env.GITHUB_ACTIONS
  ? env.PREVIEW_BRANCH
  : git("branch", "--show-current");
function checkHead() {
  assert(/^(main|codex\/\d+-[a-z0-9-]+)$/.test(branch));
  assert.equal(git("status", "--porcelain"), "");
  assert.equal(
    git("remote", "get-url", "origin")
      .replace(/\.git$/, "")
      .toLowerCase(),
    "https://github.com/" + repo.toLowerCase(),
  );
  assert.equal(
    git("ls-remote", "--heads", "origin", "refs/heads/" + branch).split(
      /\s/,
    )[0],
    sha,
  );
}
assert(
  process.argv.length === 2 ||
    (process.argv.length === 3 && process.argv[2] === "--check"),
  "Parametro non supportato",
);
checkHead();
if (process.argv[2] === "--check" || !env.GITHUB_ACTIONS) {
  // Never dispatch the legacy static workflow, even from a recent local checkout.
  git("fetch", "origin", "main");
  const file = ".github/workflows/preview.yml";
  assert.equal(
    git("rev-parse", "FETCH_HEAD:" + file),
    git("rev-parse", "HEAD:" + file),
    "Aggiornare prima il workflow su main",
  );
  if (process.argv[2] === "--check") {
    console.log("Branch, SHA e workflow allineati", branch, sha);
    process.exit(0);
  }
  execFileSync(
    "gh",
    [
      "workflow",
      "run",
      "preview.yml",
      "--repo",
      repo,
      "--ref",
      "main",
      "-f",
      "sha=" + sha,
      "-f",
      "branch=" + branch,
    ],
    { stdio: "inherit" },
  );
} else {
  assert.equal(env.GITHUB_REF, "refs/heads/main");
  assert.equal(env.GITHUB_REPOSITORY, repo);
  assert.equal(sha, env.PREVIEW_SHA);
  await publish();
}

async function publish() {
  const {
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ACCOUNT_ID: account,
    WRANGLER_JS: cli,
  } = env;
  assert(
    token && account && cli && session,
    "Configurazione preview incompleta",
  );
  const alias = "https://preview.dungeonspace.pages.dev";
  const api =
    "https://api.cloudflare.com/client/v4/accounts/" +
    account +
    "/pages/projects/dungeonspace";
  async function cloud(path) {
    const res = await fetch(api + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    assert(res.ok);
    const data = await res.json();
    assert(data.success);
    return data.result;
  }
  async function state() {
    const project = await cloud("");
    assert.equal(project.production_branch, "main");
    assert.equal(project.subdomain, "dungeonspace.pages.dev");
    const deployments = await cloud("/deployments?env=preview&per_page=100");
    const preview = deployments.find((d) => d.aliases?.includes(alias));
    assert(
      preview?.id && project.canonical_deployment?.id,
      "Alias Pages non identificato",
    );
    return { production: project.canonical_deployment.id, preview: preview.id };
  }
  assert(/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.VITE_SUPABASE_URL));
  assert(
    /^sb_publishable_[a-zA-Z0-9_-]{16,}$/.test(
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
    ),
  );
  const initial = await state();
  assert.deepEqual(
    initial,
    { preview: env.INITIAL_PREVIEW_ID, production: env.INITIAL_PRODUCTION_ID },
    "Alias cambiati durante la compilazione",
  );
  console.log("Prima", initial);
  const { bytes, entry, ids, manifest } = verifyArtifacts(sha, env);
  writeFileSync("dist/preview-version.json", JSON.stringify(manifest));
  console.log(manifest);
  const run = (args, cwd = ".") =>
    execFileSync(process.execPath, args, {
      cwd,
      stdio: "inherit",
      env,
    });
  for (const script of ["upload-media", "upload-preview-books"])
    run(["scripts/" + script + ".mjs", cli]);
  const request = (url, options = {}) =>
    fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      ...options,
    });
  async function verify(url) {
    assert(/^https:\/\/[a-z0-9-]+\.dungeonspace\.pages\.dev$/.test(url));
    for (const name of [
      "preview-version.json",
      "index.html",
      entry,
      "catalog.json",
    ]) {
      const res = await request(
        url +
          "/" +
          (name === "index.html" ? "access" : name) +
          "?release=" +
          sha,
      );
      assert(
        res.ok && bytes(name).equals(Buffer.from(await res.arrayBuffer())),
        name + " diverso dalla build",
      );
    }
    const path = url + "/catalog-data/";
    for (const id of ids)
      assert.equal((await request(path + id, { method: "HEAD" })).status, 200);
    assert.equal((await request(path + ids[0])).status, 401);
    const res = await request(path + ids[0], {
      headers: { Authorization: "Bearer " + session },
    });
    assert(
      res.ok && digest(Buffer.from(await res.arrayBuffer())) === ids[0],
      "Sessione di prova o pacchetto non valido",
    );
  }
  let previous = initial;
  for (const target of ["check-" + sha.slice(0, 12), "preview"]) {
    checkHead();
    assert.deepEqual(await state(), initial);
    const previousIds = new Set(
      (await cloud("/deployments?env=preview&per_page=100")).map((d) => d.id),
    );
    run(
      [
        cli,
        "pages",
        "deploy",
        "../../dist",
        "--project-name=dungeonspace",
        "--branch=" + target,
        "--commit-hash=" + sha,
      ],
      "deploy/preview",
    );
    for (let i = 0; ; i++) {
      try {
        previous = await state();
        assert.equal(previous.production, initial.production);
        const deployments = await cloud(
          "/deployments?env=preview&per_page=100",
        );
        const deployment = deployments.find(
          (d) =>
            !previousIds.has(d.id) &&
            d.deployment_trigger.metadata.branch === target &&
            d.deployment_trigger.metadata.commit_hash === sha &&
            d.latest_stage.status === "success" &&
            (target !== "preview" || d.id === previous.preview),
        );
        assert(deployment);
        await verify(deployment.url);
        if (target === "preview") await verify(alias);
        console.log(deployment.url, previous);
        break;
      } catch (error) {
        if (i >= 5) throw error;
        await sleep(8000);
      }
    }
  }
  assert.deepEqual(await state(), previous);
  console.log(alias + "/access", sha);
}
