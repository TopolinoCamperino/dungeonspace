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
    | { origins: { class?: typeof ref }; fields: { Livello: string } }
    | undefined;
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
          : ["class", "race", "background", "feat"].map((category) => ({
              category,
              ref: { ...ref, entry: category + "-a" },
              description:
                "Dettagli della voce\nSRD 5.2.1 · p. 42\nThis work includes material from the System Reference Document 5.2.1.",
            })),
      });
    if (path.endsWith("/save_sheet")) saved = req.postDataJSON().payload;
    if (path.endsWith("/sheets") && saved)
      return route.fulfill({
        json: [
          { sheet_id: "sheet", revision: 1, player: "owner", data: saved },
        ],
      });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  await page.getByText("Nuova scheda", { exact: true }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Olmo");
  const picker = page.getByRole("combobox", { name: "Classe", exact: true });
  await picker.selectOption({ label: "Custode" });
  await page.getByText("Dettagli della voce").click();
  await expect(page.getByText(/p\. 42/)).toBeVisible();
  await expect(
    page.locator(".origin-grid").filter({ has: picker }),
  ).not.toContainText("This work includes material");
  await page.getByText("Avanza al livello 2").click();
  await page.getByLabel("Motivo della modifica").fill("Creazione");
  const save = page.getByRole("button", { name: "Salva scheda" });
  await save.click();
  await page.getByText("Olmo · v1").click();
  expect(saved?.origins.class).toEqual(ref);
  expect(saved?.fields.Livello).toBe("2");
  await expect(page.getByText(/Voce archiviata/)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await picker.selectOption("");
  await page.getByLabel("Motivo della modifica").fill("Rimozione");
  await save.click();
  await expect(save).toHaveCount(0);
  expect(saved?.origins).toEqual({});
});
