import assert from "node:assert/strict";

export const alias = "https://preview.dungeonspace.pages.dev";

export async function pagesState(
  { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account },
  request = fetch,
) {
  assert(token && account, "Configurazione Pages incompleta");
  const api =
    "https://api.cloudflare.com/client/v4/accounts/" +
    account +
    "/pages/projects/dungeonspace";
  async function cloud(path) {
    const res = await request(api + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    assert(res.ok, "Pages " + (path || "progetto") + " HTTP " + res.status);
    const data = await res.json();
    assert(data.success, "Errore API Pages");
    return data;
  }
  const { result: project } = await cloud("");
  assert.equal(project.production_branch, "main");
  assert.equal(project.subdomain, "dungeonspace.pages.dev");
  const production = project.canonical_deployment?.id;
  assert(production, "Produzione Pages non identificata");

  // Pages accepts at most 25 deployments per request. Keep the 100-item window.
  const deployments = [];
  for (let page = 1; page <= 4; page++) {
    const { result, result_info: info } = await cloud(
      "/deployments?env=preview&per_page=25&page=" + page,
    );
    assert(Array.isArray(result) && result.length <= 25);
    deployments.push(...result);
    if (result.length < 25 || page >= info?.total_pages) break;
  }
  const matches = deployments.filter((d) => d.aliases?.includes(alias));
  assert(
    matches.length === 1 && matches[0].id,
    "Alias preview Pages assente o ambiguo",
  );
  return { ids: { production, preview: matches[0].id }, deployments };
}
