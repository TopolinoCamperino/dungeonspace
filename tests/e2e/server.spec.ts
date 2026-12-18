import { test, expect } from "@playwright/test";
test("il server verifica ruolo e revisione", async ({ request }) => {
  const send = (revision: number, key: string, type = "door") =>
    request.post("/table/command", {
      data: { revision, action: { type } },
      headers: { authorization: "Bearer " + key },
    });
  expect(await (await send(0, "falso")).json()).toHaveProperty(
    "error",
    "Azione non consentita",
  );
  const pair = await Promise.all([send(0, "test-dm"), send(0, "test-dm")]);
  expect(pair.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect(await (await send(1, "test-dm", "reset")).json()).toHaveProperty(
    "open",
    false,
  );
});
