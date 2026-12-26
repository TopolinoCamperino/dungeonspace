import { expect, test } from "@playwright/test";

test("il master conserva la bozza privata tra anteprima, chat e revoca", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    sessionStorage.setItem("table:dm", "board:room");
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "dm", email: "dm@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    );
  });
  const writes: unknown[] = [];
  let removed = false;
  let dm = true;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/read_board"))
      return route.fulfill({
        json: {
          version: "a",
          dm,
          generation: 1,
          image: "map",
          width: 640,
          height: 480,
          step: 32,
          edges: [],
          opened: [],
          tokens: [],
          png: "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC",
        },
      });
    if (path.endsWith("/table_people"))
      return route.fulfill({
        json: removed
          ? []
          : [{ id: "lira", name: "Mara", role: "player", online: true }],
      });
    if (path.endsWith("/write_journal")) {
      writes.push(req.postDataJSON());
      if (writes.length === 1)
        return route.fulfill({ status: 403, json: { message: "test" } });
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  const tab = (name: string) => page.getByRole("button", { name, exact: true });
  const select = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  const title = page.getByLabel("Titolo", { exact: true });
  const body = page.getByRole("textbox", { name: "Testo", exact: true });
  const save = tab("Registra voce");
  await tab("Diario").click();
  await select("Tipo").selectOption("document");
  await title.fill("La chiave");
  await body.fill("Dentro la cripta");
  await select("Visibilità").selectOption("lira");
  await select("Anteprima").selectOption("lira");
  await expect(body).toHaveCount(0);
  await select("Anteprima").selectOption("");
  await expect(body).toHaveValue("Dentro la cripta");
  await expect(select("Visibilità")).toHaveValue("lira");
  await tab("Chat").click();
  await tab("Diario").click();
  await expect(body).toHaveValue("Dentro la cripta");
  removed = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByText(/Destinatario non disponibile/).first(),
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(title).toHaveValue("La chiave");
  await expect(select("Tipo")).toHaveValue("document");
  expect(writes).toHaveLength(0);
  await select("Visibilità").selectOption("");
  await save.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(body).toHaveValue("Dentro la cripta");
  await save.click();
  await expect(body).toHaveValue("");
  const expected = {
    cid: "room",
    category: "document",
    heading: "La chiave",
    content: "Dentro la cripta",
    everyone: false,
    viewer: null,
  };
  expect(writes).toEqual([expected, expected]);
  await body.fill("Seconda bozza");
  dm = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(body).toHaveCount(0);
  dm = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(body).toHaveValue("");
  expect(writes).toHaveLength(2);
});
