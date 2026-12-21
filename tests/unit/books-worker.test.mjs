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
