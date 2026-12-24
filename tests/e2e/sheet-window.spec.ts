import { test, expect, type Page } from "@playwright/test";

function character(id: string, name: string, revision = 1) {
  return {
    sheet_id: id,
    revision,
    author: "owner",
    player: "owner",
    reason: "Prova",
    data: {
      formula: "manual-v1",
      fields: {
        Nome: name,
        Livello: "3",
        Classe: "Guerriero",
        Specie: "Nano",
        "Unità di misura": "ft",
        Velocità: "25",
        Forza: "16",
        Destrezza: "12",
        Costituzione: "14",
        Intelligenza: "10",
        Saggezza: "13",
        Carisma: "8",
      },
    },
  };
}

async function enter(page: Page) {
  const sheets = [character("a", "Olmo"), character("b", "Brina")];
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "owner", email: "owner@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "owner" }],
      });
    if (path.endsWith("/sheets")) return route.fulfill({ json: sheets });
    if (path.endsWith("/read_board")) return route.fulfill({ json: null });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  return sheets;
}

test("la carta apre la scheda, che si sgancia, segue la mappa e si riaggancia", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sheets = await enter(page);
  const viewer = page.getByRole("dialog", { name: "Olmo", exact: true });
  const card = page.locator(".character-card").first();
  // Anywhere on the card, not only on the name.
  await card.click({ position: { x: 100, y: 120 } });
  await expect(viewer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await card.click({ position: { x: 100, y: 120 } });
  await page.mouse.click(5, 5);
  await expect(viewer).toHaveCount(0);

  await card.click({ position: { x: 100, y: 120 } });
  await viewer.getByText("Tira una prova o un tiro salvezza").click();
  await viewer.getByRole("button", { name: /Percezione/ }).click();
  const roll = await viewer.locator("output").textContent();
  expect(roll).toContain("Percezione");
  // The dice fall over the sheet, not behind it.
  await expect(page.locator(".dice-throw:popover-open")).toHaveCount(1);

  const opening = page.waitForEvent("popup");
  await viewer.getByRole("button", { name: "Sgancia in una finestra" }).click();
  const popup = await opening;
  await expect(viewer).toHaveCount(0);
  await expect(popup.getByRole("heading", { name: "Olmo" })).toBeVisible();
  await expect(popup.locator("output")).toHaveText(roll!);
  // Controls keep working in the other window.
  await popup.getByRole("button", { name: /Furtività/ }).click();
  await expect(popup.locator("output")).toContainText("Furtività");

  // A second sheet opens in the page while the first stays detached.
  await page.locator(".character-card").nth(1).click();
  const second = page.getByRole("dialog", { name: "Brina", exact: true });
  await second.getByRole("button", { name: "Chiudi scheda" }).click();

  await page.getByRole("button", { name: /Mappa di campagna/ }).click();
  await expect(page.locator(".character-card")).toHaveCount(0);
  await expect(popup.getByRole("heading", { name: "Olmo" })).toBeVisible();
  await expect(
    popup.getByRole("button", { name: "Modifica nella campagna" }),
  ).toHaveCount(0);
  sheets[0] = character("a", "Olmo il Vecchio", 2);
  await expect(
    popup.getByRole("heading", { name: "Olmo il Vecchio" }),
  ).toBeVisible({ timeout: 15000 });

  const closed = popup.waitForEvent("close");
  await popup
    .getByRole("button", { name: "Riaggancia alla pagina" })
    .click()
    .catch(() => {
      // The window can close before the click is acknowledged.
    });
  await closed;
  const back = page.getByRole("dialog", { name: "Olmo il Vecchio" });
  await expect(back.locator("output")).toContainText("Furtività");
});

test("la finestra sganciata si modifica, si chiude e segnala i popup bloccati", async ({
  page,
}) => {
  await enter(page);
  const viewer = page.getByRole("dialog", { name: "Olmo", exact: true });
  const detach = viewer.getByRole("button", {
    name: "Sgancia in una finestra",
  });
  const card = page.getByRole("button", { name: "Olmo · v1", exact: true });
  await page.evaluate(() => {
    const open = window.open;
    window.open = () => {
      window.open = open;
      return null;
    };
  });
  await card.click();
  await detach.click();
  await expect(viewer.getByRole("alert")).toContainText("Consenti i popup");
  let opening = page.waitForEvent("popup");
  await detach.click();
  let popup = await opening;
  await popup.close();
  await card.click();
  await expect(viewer).toBeVisible();
  opening = page.waitForEvent("popup");
  await detach.click();
  popup = await opening;
  const closed = popup.waitForEvent("close");
  await popup
    .getByRole("button", { name: "Modifica nella campagna" })
    .click()
    .catch(() => {
      // The window can close before the click is acknowledged.
    });
  await closed;
  await expect(page.locator(".character-editor")).toBeVisible();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveValue("Olmo");
});
