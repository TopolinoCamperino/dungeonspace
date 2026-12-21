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
