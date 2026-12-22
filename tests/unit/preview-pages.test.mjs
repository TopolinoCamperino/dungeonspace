import { expect, test } from "vitest";
import { alias, pagesState } from "../../scripts/preview-pages.mjs";

const env = { CLOUDFLARE_API_TOKEN: "fake", CLOUDFLARE_ACCOUNT_ID: "test" };
function pages(rows, calls, branch = "main") {
  return async (url) => {
    const { pathname, searchParams: q } = new URL(url);
    if (!pathname.endsWith("/deployments"))
      return Response.json({
        success: true,
        result: {
          production_branch: branch,
          subdomain: "dungeonspace.pages.dev",
          canonical_deployment: { id: "prod" },
        },
      });
    expect(q.get("env")).toBe("preview");
    expect(q.get("per_page")).toBe("25");
    const page = Number(q.get("page"));
    calls.push(page);
    return Response.json({
      success: true,
      result: rows.slice((page - 1) * 25, page * 25),
      result_info: { total_pages: Math.ceil(rows.length / 25) },
    });
  };
}
const live = { id: "active", aliases: [alias] };
test("Pages trova l'alias oltre i primi 25 risultati senza chiedere pagine inesistenti", async () => {
  for (const n of [1, 25, 26, 50, 100]) {
    const calls = [];
    const rows = Array.from({ length: n - 1 }, (_, id) => ({
      id,
      aliases: null,
    }));
    const { ids, deployments } = await pagesState(
      env,
      pages([...rows, live], calls),
    );
    expect(ids).toEqual({ production: "prod", preview: "active" });
    expect(deployments).toHaveLength(n);
    expect(calls).toEqual([1, 2, 3, 4].slice(0, Math.ceil(n / 25)));
  }
});
test("Pages ferma la pubblicazione su alias assente, ambiguo o produzione inattesa", async () => {
  await expect(pagesState(env, pages([], []))).rejects.toThrow(/Alias/);
  await expect(pagesState(env, pages([live, live], []))).rejects.toThrow(
    /Alias/,
  );
  await expect(pagesState(env, pages([live], [], "other"))).rejects.toThrow();
});
