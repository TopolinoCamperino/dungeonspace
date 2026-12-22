import { test, expect } from "@playwright/test";

test("le origini sopravvivono al passaggio di livello e al ritiro dal catalogo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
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
  const ref = {
    source: "XPHB",
    version: "a".repeat(40),
    edition: 2024,
    entry: "class-a",
    label: "Custode",
  };
  let saved:
    | { origins: { class?: typeof ref }; fields: Record<string, string> }
    | undefined;
  let sheetId: string;
  let revision = 0;
  let rejectFirstSave = true;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "owner" }],
      });
    if (path.endsWith("/sheet_origins"))
      return route.fulfill({
        json: saved
          ? []
          : [
              ...["class", "race", "background"].map((category) => ({
                category,
                ref: { ...ref, entry: category + "-a" },
                description: "Dettagli della voce",
              })),
              ...["Alert", "Great Weapon Master"].map((label) => ({
                category: "feat", ref: { ...ref, entry: label, label },
                description: "Talento",
              })),
            ],
      });
    if (path.endsWith("/save_sheet")) {
      if (rejectFirstSave) {
        rejectFirstSave = false;
        return route.fulfill({ status: 422, json: { code: "PT422" } });
      }
      const { payload, sid } = req.postDataJSON();
      saved = payload;
      sheetId = sid;
      return route.fulfill({ json: ++revision });
    }
    if (path.endsWith("/sheets") && saved)
      return route.fulfill({
        json: [{ sheet_id: sheetId, revision, player: "owner", data: saved }],
      });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  const create = page.getByRole("button", {
    name: "Nuova scheda",
    exact: true,
  });
  const dialog = page.getByRole("dialog");
  await create.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(saved).toBeUndefined();
  await create.click();
  await page.getByLabel("Nome", { exact: true }).fill("Olmo");
  const picker = page.getByRole("combobox", { name: "Classe", exact: true });
  await picker.selectOption({ label: "Custode" });
  const feats = dialog.getByRole("combobox", { name: "Talento", exact: true });
  await expect(feats.locator("option")).toHaveText(["Da scegliere", "Alert"]);
  await page.getByLabel("Specie (manuale)", { exact: true }).fill("Umano");
  await page.getByLabel("Background (manuale)", { exact: true }).fill("Guida");
  const next = page.getByRole("button", { name: "Continua", exact: true });
  await next.click();
  await page.getByLabel("CA", { exact: true }).fill("12");
  await page.getByLabel("PF massimi", { exact: true }).fill("10");
  await page.getByLabel("Velocità", { exact: true }).fill("7.5");
  await page.getByRole("button", { name: "Indietro", exact: true }).click();
  await expect(picker.locator("option:checked")).toHaveText("Custode");
  await next.click();
  await expect(page.getByLabel("Velocità", { exact: true })).toHaveValue("7.5");
  await next.click();
  await page
    .getByLabel("Competenza Percezione", { exact: true })
    .selectOption("1");
  await next.click();
  await page.getByLabel("Aspetto", { exact: true }).fill("Mantello verde");
  await page.getByLabel("Oro", { exact: true }).fill("30");
  await page.getByLabel("Scudo", { exact: true }).check();
  await page
    .getByRole("button", { name: "Aggiungi arma o trucchetto" })
    .click();
  await dialog.getByLabel("Nome", { exact: true }).fill("Arco");
  await next.click();
  await dialog.getByText("Incantesimi e slot", { exact: true }).click();
  await dialog.getByLabel("Caratteristica magica").selectOption("Saggezza");
  await dialog
    .getByRole("button", { name: "Aggiungi incantesimo preparato" })
    .click();
  await dialog.getByLabel("Nome", { exact: true }).fill("Luce");
  await dialog.getByLabel("Livello", { exact: true }).fill("0");
  await next.click();
  await expect(dialog.getByText("Luce", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Arco", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Olmo", exact: true }),
  ).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const save = page.getByRole("button", { name: "Salva scheda" });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Una scelta non è più disponibile.",
  );
  await expect(
    dialog.getByRole("heading", { name: "Olmo", exact: true }),
  ).toBeVisible();
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Olmo", exact: true }),
  ).toBeVisible();
  await page.getByText("Olmo · v1").click();
  expect(saved?.origins.class).toEqual(ref);
  expect(saved?.fields.Livello).toBe("1");
  expect(saved?.fields).toMatchObject({
    PF: "10",
    CA: "14",
    Oro: "30",
    Aspetto: "Mantello verde",
    "Competenza · Percezione": "1",
    "Incantesimo preparato 1 · Nome": "Luce",
  });
  const preview = page.locator(".sheet-preview");
  await preview.getByText("Tira una prova o un tiro salvezza").click();
  await preview.getByRole("button", { name: /Percezione/ }).click();
  await expect(preview.locator("output")).toContainText(
    /Percezione · .* \+2 =/,
  );
  await page.getByLabel("Dadi vita spesi").fill("1");
  await page.getByText("Avanza al livello 2").click();
  await expect(page.getByLabel("Sottoclasse", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: /^Livello/ })).toHaveValue(
    "2",
  );
  await expect(page.getByText(/Voce archiviata/)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await picker.selectOption("");
  await page.getByLabel("Motivo della modifica").fill("Rimozione");
  await save.click();
  await expect(save).toHaveCount(0);
  expect(saved?.origins).toEqual({});
  expect(saved?.fields.Livello).toBe("2");
  expect(saved?.fields["Dadi vita spesi"]).toBe("1");
  expect(saved?.fields["Arma o trucchetto 1 · Nome"]).toBe("Arco");
});
