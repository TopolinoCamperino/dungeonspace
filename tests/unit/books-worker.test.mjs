import { expect, test, vi } from "vitest";
import { books } from "../../scripts/books-worker.mjs";

test("la preview legge solo file indicizzati dopo la verifica della sessione", async () => {
  const get = vi.fn(async () => ({ body: "ok" }));
  const user = vi.fn(async () => Response.json({ id: "owner" }));
  const worker = books(
    { url: "https://ds-test.supabase.co", key: "test", ids: ["abc"] },
    user,
  );
  const read = (
    id,
    method = "GET",
    headers = { Authorization: "Bearer test" },
  ) =>
    worker.fetch(
      new Request("https://example.test/catalog-data/" + id, {
        method,
        headers,
      }),
      { BOOKS: { get } },
    );
  expect((await read("other")).status).toBe(404);
  expect((await read("abc", "POST")).status).toBe(405);
  expect((await read("abc", "GET", {})).status).toBe(401);
  expect(user).not.toHaveBeenCalled();
  user.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await read("abc")).status).toBe(401);
  user.mockRejectedValueOnce(Error());
  expect((await read("abc")).status).toBe(503);
  expect(get).not.toHaveBeenCalled();
  expect(user.mock.calls[0][1].redirect).toBe("manual");
  expect(await (await read("abc")).text()).toBe("ok");
  expect(get).toHaveBeenCalledWith("catalog/abc.json");
});

test("una risorsa indicizzata legge solo il proprio intervallo dopo il login", async () => {
  const get = vi.fn(async () => ({ body: "abc" }));
  const worker = books(
    {
      url: "https://ds-test.supabase.co",
      key: "test",
      ids: [],
      assets: { "book/AU/a b.webp": ["pack", 2, 3, "sum"] },
    },
    async () => Response.json({ id: "test" }),
  );
  const read = (name, headers = {}) =>
    worker.fetch(
      new Request(
        "https://example.test/catalog-data/media/" + encodeURIComponent(name),
        { headers },
      ),
      { BOOKS: { get } },
    );
  expect((await read("book/AU/a b.webp")).status).toBe(401);
  expect((await read("book/other.webp")).status).toBe(404);
  expect(get).not.toHaveBeenCalled();
  const response = await read("book/AU/a b.webp", {
    Authorization: "Bearer test",
  });
  expect(response.headers.get("X-Content-SHA256")).toBe("sum");
  expect(response.headers.get("Content-Type")).toBe("image/webp");
  expect(get).toHaveBeenCalledWith("media/pack", {
    range: { offset: 2, length: 3 },
  });
  expect(await response.text()).toBe("abc");
});

test("le mappe di campagna passano solo con il permesso del database", async () => {
  const cid = "11111111-1111-1111-1111-111111111111",
    mid = "22222222-2222-2222-2222-222222222222";
  const files = new Map();
  const bucket = {
    get: vi.fn(async (name) => {
      const file = files.get(name);
      return file
        ? { ...file, arrayBuffer: async () => new Uint8Array(file.body).buffer }
        : null;
    }),
    put: vi.fn(async (name, body, options) => {
      files.set(name, { body, ...options });
    }),
    delete: vi.fn(async (names) => names.forEach((name) => files.delete(name))),
  };
  let discarded = [];
  let seen = null;
  const calls = [];
  const database = vi.fn(async (address, { headers, body }) => {
    const name = address.split("/").pop();
    const data = JSON.parse(body);
    calls.push([name, data]);
    if (headers.authorization === "Bearer scaduto")
      return new Response(null, { status: 401 });
    if (name === "discarded_maps") return Response.json(discarded);
    if (name === "seen_tiles") return Response.json(seen);
    if (name === "forget_maps") return new Response(null, { status: 204 });
    return Response.json(headers.authorization === "Bearer master");
  });
  const worker = books(
    { url: "https://ds-test.supabase.co", key: "test", ids: [] },
    database,
  );
  const ask = (path, method = "GET", who = "master", body) =>
    worker.fetch(
      new Request("https://example.test/campaign-maps/" + path, {
        method,
        headers: who ? { Authorization: "Bearer " + who } : {},
        body,
      }),
      { BOOKS: bucket },
    );
  const at = cid + "/" + mid + "/";
  const webp = new Uint8Array(Buffer.from("RIFF1234WEBPVP8 "));

  expect((await ask(at + "dm", "GET", "")).status).toBe(401);
  for (const path of [
    at + "altro",
    at + "dm/x",
    "x/" + mid + "/dm",
    cid + "/../backups",
  ])
    expect((await ask(path)).status).toBe(404);
  expect((await ask(at + "dm", "DELETE")).status).toBe(405);
  expect((await ask("clean")).status).toBe(405);
  expect(database).not.toHaveBeenCalled();

  expect((await ask(at + "dm", "PUT", "giocatore", webp)).status).toBe(403);
  expect((await ask(at + "dm", "PUT", "scaduto", webp)).status).toBe(401);
  expect((await ask(at + "dm", "PUT", "master", "<html>")).status).toBe(415);
  expect(
    (await ask(at + "thumb", "PUT", "master", new Uint8Array(300 * 1024)))
      .status,
  ).toBe(413);
  expect(bucket.put).not.toHaveBeenCalled();
  expect((await ask(at + "dm", "PUT", "master", webp)).status).toBe(204);
  expect(calls.at(-1)).toEqual([
    "campaign_map_access",
    { cid, mid, part: "dm", writing: true },
  ]);
  expect((await ask(at + "tiles", "PUT", "master", "riquadri")).status).toBe(
    204,
  );

  expect((await ask(at + "dm", "GET", "giocatore")).status).toBe(404);
  expect(bucket.get).not.toHaveBeenCalled();
  const image = await ask(at + "dm");
  expect(image.headers.get("Content-Type")).toBe("image/webp");
  expect(image.headers.get("Cache-Control")).toBe("private, no-store");
  expect(new Uint8Array(await image.arrayBuffer())).toEqual(webp);
  expect((await ask(at + "player")).status).toBe(404);

  // The database says what is discovered, for masters too.
  seen = { key: "x", tiles: "ff" };
  expect((await ask(at + "tiles?have=zz")).status).toBe(400);
  expect((await ask(at + "tiles")).status).toBe(404);
  seen = null;
  expect((await ask(at + "tiles", "GET", "giocatore")).status).toBe(404);
  expect(calls.at(-1)).toEqual(["seen_tiles", { cid, mid }]);

  expect((await ask("clean", "POST")).status).toBe(204);
  expect(bucket.delete).not.toHaveBeenCalled();
  discarded = [{ campaign_id: cid, map_id: mid }];
  expect((await ask("clean", "POST")).status).toBe(204);
  expect(files.size).toBe(0);
  expect(calls.at(-1)).toEqual(["forget_maps", { ids: [mid] }]);
  bucket.delete.mockRejectedValueOnce(Error());
  expect((await ask("clean", "POST")).status).toBe(503);
  expect(calls.at(-1)[0]).toBe("discarded_maps");
});
