import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  checkLink,
  linkFor,
  linkText,
  removeLink,
  writeComment,
} from "../../scripts/pr-link.mjs";

const env = {
  GITHUB_REPOSITORY: "example/app",
  GH_TOKEN: "synthetic",
  CLOUDFLARE_API_TOKEN: "synthetic",
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
};
const sha = "b".repeat(40);

test("ogni PR ha un indirizzo proprio e il numero è verificato", () => {
  expect(linkFor("160")).toBe("https://pr-160.dungeonspace.pages.dev");
  for (const pr of ["", "0", "main", "1;x", undefined])
    expect(() => linkFor(pr)).toThrow();
});

test("il link è pronto solo con la build attesa e i manuali chiusi", async () => {
  const read = (name) =>
    Buffer.from(name === "index.html" ? "nuova" : '{"packs":{"a":"id"}}');
  const serve = (html, status) => async (url) =>
    url.endsWith("/access")
      ? new Response(html)
      : new Response(null, { status });
  await checkLink("7", read, serve("nuova", 401));
  await expect(checkLink("7", read, serve("vecchia", 401))).rejects.toThrow();
  await expect(checkLink("7", read, serve("nuova", 200))).rejects.toThrow();
});

test("il commento segnala database e manuali solo se cambiano", () => {
  const plain = linkText("7", { sha, content: false, migrations: false });
  expect(plain).toContain("https://pr-7.dungeonspace.pages.dev/access");
  expect(plain).not.toContain("Attenzione");
  expect(linkText("7", { sha, migrations: true })).toContain("il database");
  expect(linkText("7", { sha, content: true })).toContain("i manuali");
});

test("aggiorna solo il commento del bot", async () => {
  const run = async (comments, create) => {
    const calls = [];
    await writeComment(
      "7",
      "testo",
      env,
      async (url, { method = "GET" }) => {
        calls.push(method + " " + url.split("/example/app")[1].split("?")[0]);
        return Response.json(method === "GET" ? comments : {});
      },
      create,
    );
    return calls.slice(1);
  };
  const body = linkText("7", { sha });
  const human = { id: 1, user: { login: "persona" }, body };
  const bot = { id: 2, user: { login: "github-actions[bot]" }, body };
  expect(await run([human])).toEqual(["POST /issues/7/comments"]);
  expect(await run([human, bot])).toEqual(["PATCH /issues/comments/2"]);
  expect(await run([human], false)).toEqual([]);
});

test("rimuove solo le versioni di prova della PR", async () => {
  const item = (id, branch, environment = "preview") => ({
    id,
    environment,
    deployment_trigger: { metadata: { branch } },
  });
  const pages = [
    [
      ...Array(23).fill(item("f", "preview")),
      item("a1", "pr-7"),
      item("c", "pr-70"),
    ],
    [
      item("a2", "pr-7"),
      item("d", "main", "production"),
      item("e", "pr-7", "production"),
    ],
  ];
  const deleted = [];
  const count = await removeLink("7", env, async (url, { method }) => {
    if (method === "DELETE") {
      deleted.push(new URL(url).pathname.split("/").pop());
      return Response.json({});
    }
    expect(url).toContain("env=preview");
    return Response.json({ result: pages.shift() });
  });
  expect(count).toBe(2);
  expect(deleted).toEqual(["a1", "a2"]);
  await expect(removeLink("main", env)).rejects.toThrow();
});

test("il workflow separa build e credenziali e non tocca la produzione", () => {
  const flow = readFileSync(".github/workflows/pr-link.yml", "utf8");
  const [build, publish] = flow.split("\n  publish:");
  expect(flow).not.toContain("pull_request_target");
  expect(flow).not.toContain("--branch=main");
  expect(flow).not.toContain("SUPABASE_DB_PASSWORD");
  // The bucket token leaves before any dependency can run.
  expect(build.lastIndexOf("CLOUDFLARE")).toBeLessThan(
    build.indexOf("library-fetch.mjs"),
  );
  expect(build.indexOf("library-fetch.mjs")).toBeLessThan(
    build.indexOf("npm install"),
  );
  expect(build.indexOf("beta-auth.mjs")).toBeLessThan(
    build.indexOf("pnpm install"),
  );
  expect(publish).not.toContain("pnpm");
  expect(publish).toContain('--branch="pr-$PR"');
  expect(
    flow.match(/head\.repo\.full_name == github\.repository/g),
  ).toHaveLength(2);
});
