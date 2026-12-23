import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 360, height: 800 } });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "player", email: "player@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
});

test("il giocatore consulta una voce e ritrova la classe nella bozza", async ({
  page,
}) => {
  const ref = {
    source: "XPHB",
    version: "a".repeat(40),
    edition: 2024,
    entry: "class-a",
    label: "Custode",
  };
  const entry = { category: "class", description: "Dettagli della voce" };
  const responses: Record<string, unknown> = {
    campaigns: [{ id: "room", name: "Il pozzo", owner_id: "dm" }],
    memberships: [{ campaign_id: "room", user_id: "player", role: "player" }],
    sheet_origins: [{ ...entry, ref }],
    compendium_page: {
      books: ["XPHB"],
      kinds: ["class"],
      total: 1,
      size: 25,
      rows: [{ ...entry, ...ref }],
    },
  };
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: responses[path.split("/").pop()!] ?? [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).tap();
  await page.getByText("Nuova scheda", { exact: true }).tap();
  const name = page.getByLabel("Nome", { exact: true });
  const picker = page.getByRole("combobox", { name: "Classe", exact: true });
  await name.fill("Olmo");
  await picker.selectOption({ label: "Custode" });
  await page.getByRole("button", { name: "Consulta il compendio" }).tap();
  await expect(page.locator(".catalog li")).toContainText("Custode");
  const back = page.getByRole("button", { name: "Vai alle schede" });
  await expect(back).toBeInViewport();
  await back.tap();
  await expect(name).toBeInViewport();
  await expect(name).toHaveValue("Olmo");
  await expect(picker.locator("option:checked")).toHaveText("Custode");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("il master conserva la bozza e il destinatario dopo l’anteprima", async ({
  page,
}) => {
  const recipient = "20000000-0000-0000-0000-000000000001";
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "player" }],
      });
    if (path.endsWith("/memberships"))
      return route.fulfill({
        json: [{ campaign_id: "room", user_id: recipient, role: "player" }],
      });
    if (path.endsWith("/write_journal"))
      return route.fulfill({ status: 403, json: { message: "test" } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().tap();
  await page.getByRole("button", { name: "Compendio", exact: true }).tap();
  await page.getByRole("button", { name: "Vai al diario" }).tap();
  const panel = page.locator("#diario");
  const title = panel.getByLabel("Titolo");
  const body = panel.getByLabel("Testo");
  const target = panel.getByLabel("Visibilità");
  const preview = panel.getByLabel("Anteprima");
  await title.fill("La porta");
  await body.fill("La chiave è nel pozzo.");
  await target.selectOption(recipient);
  await preview.selectOption(recipient);
  await expect(body).toBeHidden();
  await preview.selectOption("");
  await expect(title).toHaveValue("La porta");
  await expect(body).toHaveValue("La chiave è nel pozzo.");
  await expect(target).toHaveValue(recipient);
  await panel.getByRole("button", { name: "Registra voce" }).tap();
  await expect(panel.getByRole("alert")).toContainText(
    "Salvataggio non confermato",
  );
  await expect(body).toHaveValue("La chiave è nel pozzo.");
  await expect(target).toHaveValue(recipient);
  await panel.getByRole("button", { name: "Vai alla chat" }).tap();
  const chat = page.locator("#chat");
  await expect(chat).toBeFocused();
  await expect(chat.getByText("Ancora nessun messaggio.")).toBeVisible();
  await chat.getByRole("button", { name: "Torna alle schede" }).tap();
  await expect(page.locator("#schede")).toBeFocused();
});
