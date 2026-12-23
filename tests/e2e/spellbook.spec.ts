import { test, expect } from "@playwright/test";

test("ricerca, selezione multipla e recupero degli incantesimi sulla scheda", async ({
  page,
}) => {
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
  const version = "a".repeat(105);
  const spells = Array.from({ length: 318 }, (_, i) => ({
    source: "XPHB",
    version,
    entry: "s" + i,
    label: i === 317 ? "Vèlo della sera" : "Luce " + String(i).padStart(3, "0"),
  }));
  let data: {
    fields: Record<string, string>;
    spellbook?: Record<string, Record<string, string>>;
  } = {
    fields: {
      Nome: "Lira",
      Livello: "1",
      Classe: "Mago",
      "Slot 1 totali": "2",
      Incantesimi: "Nota precedente",
      ...Object.fromEntries(
        [
          "Forza",
          "Destrezza",
          "Costituzione",
          "Intelligenza",
          "Saggezza",
          "Carisma",
        ].map((s) => [s, "10"]),
      ),
    },
  };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let revision = 1;
  let fail = true;
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "owner" }],
      });
    if (path.endsWith("/compendium_page"))
      return route.fulfill({ json: { rows: [
        { ...spells[9], description: "Incantesimo · Livello 0 · Luce" },
        { ...spells[317], description: "Incantesimo · Livello 3 · Illusione" },
      ] } });
    if (path.endsWith("/available_spells"))
      return fail
        ? route.fulfill({ status: 403, json: { message: "test" } })
        : route.fulfill({
            json: revision === 1 ? spells : spells.slice(0, -1),
          });
    if (path.endsWith("/sheets"))
      return route.fulfill({
        json: [{ sheet_id: "id", player: "owner", revision, data }],
      });
    if (path.endsWith("/save_sheet")) {
      await gate;
      revision++;
      data = req.postDataJSON().payload;
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  await page.getByRole("button",{name:"Modifica Lira · v1"}).click();
  const panel = page.locator(".spell-picker");
  await expect(panel.getByRole("alert")).toBeVisible();
  fail = false;
  await panel.getByRole("button", { name: "Aggiorna incantesimi" }).click();
  await expect(panel.getByRole("checkbox")).toHaveCount(8);
  await panel.getByText("Successivi").click();
  await panel.getByLabel("Luce 009").check();
  const search = panel.getByLabel("Cerca incantesimo");
  await search.fill("VELO");
  await search.press("Enter");
  await expect(panel.getByRole("checkbox")).toHaveCount(1);
  await search.press("Tab");
  await panel.getByLabel("Vèlo della sera").press("Space");
  await search.clear();
  await panel.getByText("Solo selezionati (2)").click();
  await expect(panel.getByRole("checkbox")).toHaveCount(2);
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(panel.getByText("Luce 009", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.getByText("Magia e slot", { exact: true }).last().click();
  const mode = page.getByLabel("Modalità magia");
  await expect(mode).toHaveValue("Libera");
  await mode.selectOption("Guidata");
  await expect(page.locator(".magic-controls")).toContainText("livello massimo 1");
  await page.getByLabel("Prepara dal grimorio").selectOption({ label: "Luce 009" });
  const prepared = page.locator(".sheet-entries fieldset").last();
  await expect(prepared.getByLabel("Livello", { exact: true })).toHaveValue("0");
  await mode.selectOption("Libera");
  await expect(prepared.getByLabel("Nome", { exact: true })).toHaveValue("Luce 009");
  const save = async () => {
    await page.getByLabel("Motivo della modifica").fill("Scelta incantesimi");
    await page.getByRole("button", { name: "Salva scheda" }).click();
  };
  const sent = page.waitForRequest((req) => req.url().endsWith("/save_sheet"));
  await save();
  await sent;
  try {
    await expect(panel.getByLabel("Luce 009")).toBeDisabled();
  } finally {
    release();
  }
  await page.getByRole("button",{name:"Modifica Lira · v2"}).click();
  expect(data.fields["Modalità magia"]).toBe("Libera");
  expect(data.fields["Incantesimo preparato 1 · Livello"]).toBe("0");
  expect(data.fields.Incantesimi).toBe("Nota precedente");
  expect(data.spellbook).toEqual({
    [version]: { s9: "Luce 009", s317: "Vèlo della sera" },
  });
  await panel.getByText("Solo selezionati (2)").click();
  await expect(panel.getByText(/Archiviato/)).toBeVisible();
  await panel.getByLabel(/Vèlo della sera/).press("Space");
  await expect(panel.getByRole("checkbox")).toHaveCount(1);
  await save();
  await expect(page.getByText("Lira · v3")).toBeVisible();
  expect(data.spellbook).toEqual({ [version]: { s9: "Luce 009" } });
});
