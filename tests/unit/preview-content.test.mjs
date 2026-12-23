import { expect, test } from "vitest";
import { verifyPublishedContent } from "../../scripts/preview-content.mjs";
import { digest } from "../../scripts/srd-projection.mjs";
const id = digest("book"),
  hash = digest("ab"),
  mediaVersion = digest("media");
const slice = [hash, 0, 1, digest("a")];
const build = {
  ids: [id],
  mediaVersion,
  assets: { "b/c": [hash, 1, 1, digest("b")], a: slice, "alias a": slice },
};
const live = { packs: { book: id }, mediaVersion };
test("verifica byte, ordine e percorsi condivisi con il solo accesso client", async () => {
  const paths = [];
  const request = async (url, options) => {
    expect(options.redirect).toBe("error");
    expect(new URL(url).origin).toBe("https://preview.dungeonspace.pages.dev");
    if (url.endsWith("/catalog.json")) {
      expect(options.headers).toBeUndefined();
      return Response.json(live);
    }
    expect(options.headers.Authorization).toBe("Bearer synthetic");
    const path = new URL(url).pathname.split("/").pop();
    paths.push(path);
    return new Response(
      path === id ? "book" : path === "alias%20a" ? "a" : "b",
    );
  };
  expect(await verifyPublishedContent(build, "synthetic", request)).toBe(true);
  expect(paths).toEqual([id, "alias%20a", "b%2Fc"]);
});
test("distingue contenuti nuovi da accesso negato o dati corrotti", async () => {
  for (const data of [
    { ...live, mediaVersion: "other" },
    { ...live, packs: {} },
  ])
    expect(
      await verifyPublishedContent(build, "synthetic", async () =>
        Response.json(data),
      ),
    ).toBe(false);
  for (const code of [200, 401, 403, 404, 429]) {
    const request = async (url) =>
      url.endsWith("/catalog.json")
        ? Response.json(live)
        : new Response("bad", { status: code });
    await expect(
      verifyPublishedContent(build, "synthetic", request),
    ).rejects.toThrow();
  }
});
