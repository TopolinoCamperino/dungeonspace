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
  let revision = 0,
    deletions = 0;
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
                category: "feat",
                ref: { ...ref, entry: label, label },
                description: "Talento",
              })),
            ],
      });
    if (path.endsWith("/delete_sheet")) {
      expect(req.postDataJSON()).toEqual({
        cid: "room",
        sid: sheetId,
        expected: 2,
      });
      deletions++;
      saved = undefined;
      return route.fulfill({ status: 204 });
    }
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
  const forward = () =>
    dialog.getByRole("button", { name: "Continua", exact: true }).click();
  await dialog.getByLabel("Classe (manuale)").fill("Guerriero");
  await forward();
  await dialog.getByLabel("Specie (manuale)").fill("Nano");
  await forward();
  await dialog.getByLabel("Background (manuale)").fill("Soldato");
  await forward();
  await expect(dialog.getByText("Livello 1 · Passaggio 4 di 9")).toBeVisible();
  for (let i = 0; i < 3; i++) await forward();
  await expect(
    dialog.getByRole("heading", { name: "Equipaggiamento" }),
  ).toBeVisible();
  await forward();
  await dialog.getByLabel("Nome", { exact: true }).fill("Brina");
  await forward();
  await dialog.getByRole("button", { name: "Salva scheda" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Completa le scelte");
  await dialog.getByRole("button", { name: /Rivedi background/ }).click();
  await dialog.getByLabel("Background (manuale)").fill("Guida");
  await forward();
  await expect(dialog.getByText("Livello 1 · Passaggio 4 di 10")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(saved).toBeUndefined();
  await create.click();
  const advance = async () =>
    page.getByRole("button", { name: "Continua", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Classe", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveCount(0);
  const picker = page.getByRole("combobox", { name: "Classe", exact: true });
  await picker.selectOption({ label: "Custode" });
  const feats = dialog.getByRole("combobox", { name: "Talento", exact: true });
  await expect(feats).toHaveCount(0);
  await advance();
  await page.getByLabel("Specie (manuale)", { exact: true }).fill("Umano");
  await advance();
  await page.getByLabel("Background (manuale)", { exact: true }).fill("Guida");
  const next = page.getByRole("button", { name: "Continua", exact: true });
  await next.click();
  await page.getByLabel("CA", { exact: true }).fill("12");
  await page.getByLabel("PF massimi", { exact: true }).fill("10");
  await page.getByLabel("Velocità", { exact: true }).fill("25");
  const method = (name: string) =>
    dialog.getByRole("button", { name, exact: true });
  const stat = (name: string) =>
    dialog.getByLabel("Base " + name, { exact: true });
  await expect(method("Serie standard")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await stat("Forza").selectOption("8");
  await expect(stat("Carisma")).toHaveValue("15");
  await method("Acquisto a punti").click();
  await expect(dialog.getByText("27 punti rimasti su 27")).toBeVisible();
  await next.click();
  await expect(dialog.getByRole("alert")).toContainText("27 punti");
  for (const ability of ["Forza", "Destrezza", "Costituzione"]) {
    const plus = method("Aumenta " + ability);
    for (let i = 0; i < 7; i++) await plus.click();
    await expect(plus).toBeDisabled();
  }
  await expect(method("Aumenta Saggezza")).toBeDisabled();
  await method("Riduci Forza").click();
  await expect(dialog.getByText("2 punti rimasti su 27")).toBeVisible();
  await method("Aumenta Forza").click();
  const bonus = dialog.getByLabel("Distribuzione dei bonus");
  await expect(bonus.locator("option")).toHaveCount(7);
  await bonus.selectOption({ label: "+2 Saggezza e +1 Destrezza" });
  await expect(dialog.getByLabel("Totale Saggezza")).toHaveText("10");
  await expect(page.getByLabel("CA", { exact: true })).toHaveValue("13");
  await method("Serie standard").click();
  await expect(stat("Forza")).toHaveValue("8");
  await method("Acquisto a punti").click();
  await expect(dialog.getByText("0 punti rimasti su 27")).toBeVisible();
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Indietro", exact: true }).click();
  await method("Indietro").click();
  await method("Indietro").click();
  await expect(picker.locator("option:checked")).toHaveText("Custode");
  await advance();
  await advance();
  await next.click();
  await expect(page.getByLabel("Velocità", { exact: true })).toHaveValue("25");
  await expect(dialog.getByText("0 punti rimasti su 27")).toBeVisible();
  await expect(dialog.getByLabel("Totale Destrezza")).toHaveText("16");
  await next.click();
  await page
    .getByLabel("Competenza Percezione", { exact: true })
    .selectOption("1");
  await next.click();
  await advance();
  await dialog.getByText("Incantesimi e slot", { exact: true }).click();
  await dialog.getByLabel("Caratteristica magica").selectOption("Saggezza");
  await dialog
    .getByRole("button", { name: "Aggiungi incantesimo preparato" })
    .click();
  await dialog.getByLabel("Nome", { exact: true }).fill("Luce");
  await dialog.getByLabel("Livello", { exact: true }).fill("0");
  await next.click();
  await expect(dialog.getByLabel("Oro", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("Scudo", { exact: true })).toHaveCount(0);
  await next.click();
  await page.getByLabel("Nome", { exact: true }).fill("Olmo");
  await page.getByLabel("Aspetto", { exact: true }).fill("Mantello verde");
  await page.getByLabel("Età", { exact: true }).fill("25");
  await advance();
  await expect(dialog.getByText("Luce", { exact: true })).toBeVisible();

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
  const opening = page.waitForEvent("popup");
  await save.click();
  const popup = await opening;
  await expect(dialog).toHaveCount(0);
  await expect(
    popup.getByRole("heading", { name: "Olmo", exact: true }),
  ).toBeVisible();
  await expect(popup.getByText("25 ft")).toBeVisible();
  await popup.close();
  const reopening = page.waitForEvent("popup");
  await page.getByText("Olmo · v1").click();
  const reopened = await reopening;
  // Firefox can close the popup before Playwright acknowledges the click.
  const closed = reopened.waitForEvent("close");
  await reopened
    .getByRole("button", { name: "Modifica nella campagna" })
    .click()
    .catch((error: Error) => {
      if (
        !error.message.includes(
          "Target page, context or browser has been closed",
        )
      )
        throw error;
    });
  await closed;
  await expect(page.locator(".character-editor")).toBeVisible();
  await expect(page.getByLabel("Velocità", { exact: true })).toHaveValue("25");
  expect(saved?.origins.class).toEqual(ref);
  expect(saved?.fields.Livello).toBe("1");
  expect(saved).toMatchObject({
    abilities: {
      method: "points",
      base: [15, 15, 15, 8, 8, 8],
      bonus: [0, 1, 0, 0, 2, 0],
    },
  });
  expect(saved?.fields).toMatchObject({
    Forza: "15",
    Destrezza: "16",
    Costituzione: "15",
    Saggezza: "10",
    PF: "10",
    CA: "13",
    Aspetto: "Mantello verde",
    Età: "25",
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
  const remove = page.getByRole("button", { name: "Elimina Olmo" });
  const answers = [false, true, false, true, true];
  page.on("dialog", async (confirmation) => {
    expect(confirmation.message()).toContain("Olmo");
    if (answers.shift()) await confirmation.accept();
    else await confirmation.dismiss();
  });
  await remove.click();
  await remove.click();
  expect(deletions).toBe(0);
  await remove.click();
  await expect(remove).toHaveCount(0);
  expect(deletions).toBe(1);
  expect(answers).toHaveLength(0);
});
