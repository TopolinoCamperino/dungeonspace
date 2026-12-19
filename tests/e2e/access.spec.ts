import { test, expect } from "@playwright/test";
test("guida il primo accesso e permette di riprovare dopo un errore", async ({
  page,
}) => {
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({ status: 429, json: { message: "rate limit" } }),
  );
  await page.goto("/access");
  await expect(
    page.getByRole("heading", { name: "È la tua prima partita?" }),
  ).toBeVisible();
  const email = page.getByLabel("Email dell’invito");
  await email.fill("player@example.test");
  const button = page.getByRole("button", { name: "Invia link di accesso" });
  await button.click();
  await expect(page.getByRole("alert")).toContainText("Riprova tra poco");
  await expect(button).toBeEnabled();
  await expect(email).toHaveValue("player@example.test");
  await email.fill("other@example.test");
  await expect(page.getByRole("alert")).toBeEmpty();
});
test("il login non registra utenti senza invito", async ({ page }) => {
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto("/access");
  await page.getByLabel("Email dell’invito").fill("player@example.test");
  const pending = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().includes("/auth/v1/otp"),
  );
  await page.getByText("Invia link di accesso").click();
  expect((await pending).postDataJSON()).toMatchObject({
    email: "player@example.test",
    create_user: false,
  });
  await expect(page.getByRole("status")).toContainText("controlla la posta");
});
test("riscatto, aggiornamento campagne e uscita", async ({ page }) => {
  const user = { id: "player", email: "player@example.test" };
  await page.addInitScript(
    (user) =>
      localStorage.setItem(
        "sb-ds-test-auth-token",
        JSON.stringify({
          user,
          access_token: "test",
          refresh_token: "fixture",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer",
        }),
      ),
    user,
  );
  let accepted = false;
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("redeem_invite")) {
      accepted = req.postDataJSON().code === "valid";
      if (!accepted)
        return route.fulfill({ status: 403, json: { message: "invalid" } });
      return route.fulfill({ json: "campaign" });
    }
    if (path.endsWith("session_list"))
      return route.fulfill({
        json: [
          {
            id: "plan",
            starts: "2099-01-01T10:00:00Z",
            zone: "UTC",
            status: "planned",
            rules: "dnd-2024",
            sources: [],
          },
        ],
      });
    if (path.endsWith("read_table"))
      return route.fulfill({
        json: {
          revision: 7,
          turn: 0,
          round: 3,
          tokens: [
            { x: 6, y: 4 },
            { x: 9, y: 2 },
          ],
          open: true,
        },
      });
    if (path.endsWith("campaigns"))
      return route.fulfill({
        json: accepted
          ? [
              {
                id: "campaign",
                name: "La cripta",
                channel_id: "test",
                owner_id: "other",
              },
            ]
          : [],
      });
    if (path.endsWith("memberships"))
      return route.fulfill({
        json: accepted ? [{ campaign_id: "campaign", role: "player" }] : [],
      });
    return route.fulfill({ json: {} });
  });
  await page.goto("/access");
  await expect(page.getByText(/Non hai ancora campagne/)).toBeVisible();
  for (const code of ["invalid", "valid"]) {
    await page.getByLabel("Codice di invito").fill(code);
    await page.getByText("Accetta invito").click();
    await expect(page.getByRole("status")).toContainText(
      code === "valid" ? "accettato" : "non valido",
    );
  }
  await expect(page.getByText("La cripta")).toBeVisible();
  await expect(page.getByText(/Non hai ancora campagne/)).toHaveCount(0);
  await expect(page.getByText("Invita un partecipante")).toHaveCount(0);
  await expect(page.getByText(/Sessioni · .*2099/)).toBeVisible();
  await page.getByText("Apri tavolo").click();
  await expect(page.getByText("Round 3")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Round 3")).toBeVisible();
  await page.getByRole("button", { name: "Campagne" }).click();
  await page.getByText("Esci").click();
  await expect(page.getByText("Invia link di accesso")).toBeVisible();
});
test("portale mobile da tastiera senza scorrimento orizzontale", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto("/access");
  const email = page.getByRole("textbox").first();
  await expect(email).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(email).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByText("Invia link di accesso")).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
