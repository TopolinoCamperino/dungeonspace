import { expect, test } from "vitest";
import { gate, whyWait } from "../../scripts/release-gate.mjs";

const [sha, base, head, live] = ["a", "b", "c", "d"].map((c) => c.repeat(40));
const env = {
  GITHUB_REPOSITORY: "example/app",
  GITHUB_SHA: sha,
  GH_TOKEN: "synthetic",
  CLOUDFLARE_API_TOKEN: "synthetic",
  CLOUDFLARE_ACCOUNT_ID: "f".repeat(32),
};
const run = (name, more) => ({
  path: ".github/workflows/" + name + ".yml",
  status: "completed",
  conclusion: "success",
  head_branch: "codex/1",
  head_repository: { full_name: "example/app" },
  ...more,
});
const pair = (more) => [run("check", more), run("database", more)];
const running = pair({
  status: "in_progress",
  conclusion: null,
  head_branch: "main",
});

// Answers of a merge that is ready to publish. Each test changes one.
function answers(change = {}) {
  const map = {
    main: { sha },
    push: { workflow_runs: running },
    merge: { tree: { sha: "t" }, parents: [{ sha: base }, { sha: head }] },
    head: { tree: { sha: "t" } },
    base: { behind_by: 0 },
    runs: { workflow_runs: pair() },
    prs: [
      {
        number: 7,
        head: { sha: head },
        base: { ref: "main" },
        merge_commit_sha: sha,
      },
    ],
    events: [{ event: "merged" }],
    site: {
      result: {
        canonical_deployment: {
          deployment_trigger: { metadata: { commit_hash: live } },
        },
      },
    },
    diff: { behind_by: 0, files: [{ filename: "apps/web/a.ts" }] },
    ...change,
  };
  const routes = [
    ["/commits/main", "main"],
    ["event=push", "push"],
    ["/git/commits/" + sha, "merge"],
    ["/git/commits/" + head, "head"],
    ["/compare/" + base + "..." + head, "base"],
    ["event=pull_request&head_sha=" + head, "runs"],
    ["/pulls?", "prs"],
    ["/issues/7/events", "events"],
    ["/pages/projects/dungeonspace", "site"],
    ["/compare/" + live + "..." + sha, "diff"],
  ];
  return async (url) => {
    const key = routes.find(([part]) => url.includes(part))[1];
    const value = map[key];
    return value === 500
      ? new Response(null, { status: 500 })
      : Response.json(value);
  };
}

test("non attende se la PR ha già provato lo stesso codice", async () => {
  expect(await whyWait(env, answers())).toBe(null);
});

test("attende in ogni caso diverso", async () => {
  const pr = {
    number: 7,
    head: { sha: head },
    base: { ref: "main" },
    merge_commit_sha: sha,
  };
  const file = (more) => ({ diff: { behind_by: 0, files: [more] } });
  const cases = [
    [{ merge: { tree: { sha: "t" }, parents: [{ sha: base }] } }, "unione"],
    [{ head: { tree: { sha: "altro" } } }, "diverso"],
    [{ base: { behind_by: 1 } }, "ultimo main"],
    [{ runs: { workflow_runs: [] } }, "verdi"],
    [{ runs: { workflow_runs: [run("check")] } }, "verdi"],
    [
      {
        runs: {
          workflow_runs: [...pair(), run("check", { conclusion: "failure" })],
        },
      },
      "verdi",
    ],
    [{ runs: { workflow_runs: pair({ conclusion: null }) } }, "verdi"],
    [
      {
        runs: {
          workflow_runs: pair({ head_repository: { full_name: "x/app" } }),
        },
      },
      "sola PR",
    ],
    [
      {
        runs: {
          workflow_runs: [...pair(), run("check", { head_branch: "b" })],
        },
      },
      "sola PR",
    ],
    [{ prs: [] }, "riconoscibile"],
    [{ prs: [pr, pr] }, "riconoscibile"],
    [{ prs: [{ ...pr, base: { ref: "codex/0" } }] }, "riconoscibile"],
    [{ prs: [{ ...pr, merge_commit_sha: base }] }, "riconoscibile"],
    [{ events: [{ event: "base_ref_changed" }] }, "cambiato base"],
    [{ site: { result: {} } }, "sconosciuta"],
    [{ diff: { behind_by: 2, files: [] } }, "verificabili"],
    [
      { diff: { behind_by: 0, files: Array(300).fill({ filename: "a" }) } },
      "verificabili",
    ],
    [file({ filename: "supabase/migrations/1.sql" }), "database"],
    [file({ filename: "a", previous_filename: "supabase/b" }), "database"],
  ];
  for (const [change, reason] of cases)
    expect(await whyWait(env, answers(change))).toContain(reason);
});

test("il rilascio attende, si ferma o lascia il posto", async () => {
  const play = async (...rounds) => {
    let i = 0;
    const logs = [];
    const result = await gate(env, {
      request: (url) => answers(rounds[Math.min(i, rounds.length - 1)])(url),
      wait: async () => void i++,
      log: (text) => logs.push(text),
    });
    return [result, i, logs.join("\n")];
  };
  const ok = { workflow_runs: pair({ head_branch: "main" }) };
  const red = {
    workflow_runs: [
      run("check", { head_branch: "main", conclusion: "failure" }),
    ],
  };
  const db = {
    diff: { behind_by: 0, files: [{ filename: "supabase/a.sql" }] },
  };
  expect((await play({})).slice(0, 2)).toEqual(["ready", 0]);
  expect((await play({ ...db }, db, { ...db, push: ok })).slice(0, 2)).toEqual([
    "ready",
    2,
  ]);
  expect((await play(db, { main: { sha: base } }))[0]).toBe("superseded");
  expect((await play({ main: { sha: base }, push: ok }))[0]).toBe("superseded");
  await expect(play({ push: red })).rejects.toThrow("non è riuscito");
  await expect(play(db, { ...db, push: red })).rejects.toThrow();
  await expect(play(db)).rejects.toThrow("in tempo");
  // An unreadable answer never publishes, and does not stop the release.
  const [result, rounds, logs] = await play({ site: 500 }, { push: ok });
  expect([result, rounds]).toEqual(["ready", 1]);
  expect(logs).toContain("HTTP 500");
  expect((await play({ main: 500 }, {})).slice(0, 2)).toEqual(["ready", 1]);
});
