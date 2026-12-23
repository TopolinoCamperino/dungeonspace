import { expect, test } from "vitest";
import {
  contentChanged,
  site,
  verifyRelease,
} from "../../scripts/release-check.mjs";

const files = {
  "index.html": "html",
  "assets/a.js": "script",
  "catalog.json": "index",
};
const build = {
  bytes: (name) => Buffer.from(files[name]),
  entry: "assets/a.js",
  ids: ["book"],
  assets: { "a b.webp": ["one"], "c.webp": ["one"], "d/e.pdf": ["two"] },
};
function server(change = {}) {
  const calls = [];
  const request = async (url, { method, redirect, headers }) => {
    const { origin, pathname } = new URL(url);
    expect(origin).toBe(site);
    expect(redirect).toBe("error");
    expect(headers).toBeUndefined();
    const call = method + " " + pathname;
    calls.push(call);
    if (Object.hasOwn(change, call)) return change[call];
    if (pathname.startsWith("/catalog-data/"))
      return new Response(null, { status: method === "HEAD" ? 200 : 401 });
    return new Response(
      files[pathname === "/access" ? "index.html" : pathname.slice(1)],
    );
  };
  return { calls, request };
}

test("controlla sito, indice e tutti i pacchetti R2 senza una sessione", async () => {
  const { calls, request } = server();
  await verifyRelease(build, "sha", request);
  expect(calls).toEqual([
    "GET /access",
    "GET /assets/a.js",
    "GET /catalog.json",
    "HEAD /catalog-data/book",
    "HEAD /catalog-data/media/c.webp",
    "HEAD /catalog-data/media/d%2Fe.pdf",
    "GET /catalog-data/book",
    "GET /catalog-data/media/d%2Fe.pdf",
  ]);
});

test("rifiuta build diverse, manuali assenti e letture anonime", async () => {
  for (const [call, response] of [
    ["GET /access", new Response("vecchia")],
    ["GET /catalog.json", new Response("html")],
    ["GET /assets/a.js", new Response(null, { status: 404 })],
    ["HEAD /catalog-data/book", new Response(null, { status: 503 })],
    ["HEAD /catalog-data/media/d%2Fe.pdf", new Response(null, { status: 404 })],
    ["GET /catalog-data/book", new Response("testo")],
  ])
    await expect(
      verifyRelease(build, "sha", server({ [call]: response }).request),
    ).rejects.toThrow();
});

test("salta il caricamento solo se tutti i manuali sono già pubblicati", async () => {
  const index = { mediaVersion: "m", packs: { a: "1", b: "2" } };
  const live = (data) => async () => Response.json(data);
  expect(
    await contentChanged(index, live({ ...index, packs: { x: "2", y: "1" } })),
  ).toBe(false);
  for (const request of [
    live({ ...index, mediaVersion: "altro" }),
    live({ ...index, packs: { a: "1" } }),
    live({}),
    async () => new Response("html"),
    async () => new Response(null, { status: 503 }),
    async () => {
      throw Error("rete");
    },
  ])
    expect(await contentChanged(index, request)).toBe(true);
});
