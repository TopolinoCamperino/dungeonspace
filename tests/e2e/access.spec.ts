import { test, expect } from "@playwright/test";
test("atlante delle campagne, selezione, diario e invito da tastiera", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "dm", email: "elia@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    );
    localStorage.setItem("recent-board:dm", "abbey");
  });
  let failed = false;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/campaigns"))
      return failed
        ? route.fulfill({ status: 403, json: { message: "test" } })
        : route.fulfill({
            json: [
              { id: "wood", name: "Il bosco delle ceneri", owner_id: "other" },
              { id: "abbey", name: "L’abbazia sommersa", owner_id: "dm" },
              { id: "tower", name: "La torre d’avorio", owner_id: "other" },
            ],
          });
    if (url.pathname.endsWith("/memberships"))
      return route.fulfill({
        json: [
          { campaign_id: "tower", role: "dm", user_id: "dm" },
          ...[1, 2, 3, 4].map((i) => ({
            campaign_id: "abbey",
            role: "player",
            user_id: "p" + i,
          })),
        ],
      });
    if (url.pathname.endsWith("/session_list")) {
      const { cid } = route.request().postDataJSON();
      return route.fulfill({
        json:
          cid === "tower"
            ? []
            : [
                {
                  id: "s",
                  starts: "2099-01-01T20:00:00Z",
                  zone: "UTC",
                  status: cid === "abbey" ? "active" : "planned",
                  rules: "dnd-2024",
                  sources: [],
                },
              ],
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await expect(page.locator(".campaign")).toHaveCount(0);
  const abbey = page.getByRole("button", { name: /abbazia/ });
  await expect(abbey).toContainText("Master");
  await abbey.click();
  const opening = page.getByRole("button", { name: "Apri la campagna" });
  await expect(opening).toBeFocused();
  await opening.click();
  await expect(page.locator(".caption")).toContainText("Sessione in corso");
  await expect(page.locator(".caption")).toContainText("Giocatori · 4");
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const item of await page
      .getByRole("navigation")
      .locator("button,a")
      .all())
      expect((await item.boundingBox())?.height).toBeLessThan(56);
  }
  await page.getByText("Le mie campagne").click();
  const wood = page.getByRole("button", { name: /Il bosco/ });
  await expect(wood).toContainText("Giocatore");
  await wood.focus();
  await page.keyboard.press("Enter");
  // A player can only open: settings and deletion belong to the owner.
  await expect(opening).toBeFocused();
  await expect(page.getByRole("button", { name: "Elimina" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.locator("#scelta")).toBeFocused();
  await expect(page.locator("#scelta")).toHaveText("Il bosco delle ceneri");
  await expect(page.getByText("Gestisci campagna")).toHaveCount(0);
  await page.getByRole("button", { name: "Diario", exact: true }).click();
  await expect(page.locator("#diario")).toHaveJSProperty("open", true);
  await page.getByText("Le mie campagne").click();
  await page.getByRole("button", { name: /Unisciti con codice/ }).click();
  await expect(page.getByLabel("Codice di invito")).toBeFocused();
  failed = true;
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Impossibile caricare");
  await expect(page.locator(".campaign")).toHaveCount(0);
  failed = false;
  // The list comes back by itself, without a command.
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await expect(page.getByRole("alert")).toHaveCount(0);
  await opening.click();
  await expect(page.locator("#scelta")).toHaveText("Il bosco delle ceneri");
});
test("guida il primo accesso e permette di riprovare dopo un errore", async ({
  page,
}) => {
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({ status: 429, json: { message: "rate limit" } }),
  );
  await page.goto("/access");
  await page.getByRole("button", { name: "Accedi con un link" }).click();
  const email = page.getByLabel("Email", { exact: true });
  await email.fill("player@example.test");
  const button = page.getByRole("button", { name: "Invia link di accesso" });
  await button.click();
  await expect(page.getByRole("alert")).toContainText("Limite di invio");
  await expect(button).toBeEnabled();
  await expect(email).toHaveValue("player@example.test");
  await email.fill("other@example.test");
  await expect(page.getByRole("alert")).toBeEmpty();
});
test("se il provider rifiuta l’invio non conferma la spedizione", async ({
  page,
}) => {
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({
      status: 403,
      json: {
        error_code: "email_address_not_authorized",
        message: "Email address not authorized",
      },
    }),
  );
  await page.goto("/access");
  await page.getByRole("button", { name: "Accedi con un link" }).click();
  await page.getByLabel("Email", { exact: true }).fill("player@example.test");
  await page.getByRole("button", { name: "Invia link di accesso" }).click();
  await expect(page.getByRole("alert")).toContainText("Invio non riuscito");
});
test("il login non registra utenti senza invito", async ({ page }) => {
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto("/access");
  await page.getByRole("button", { name: "Accedi con un link" }).click();
  await page.getByLabel("Email", { exact: true }).fill("player@example.test");
  const pending = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().includes("/auth/v1/otp"),
  );
  await page.getByText("Invia link di accesso").click();
  expect(new URL((await pending).url()).searchParams.get("redirect_to")).toBe(
    page.url(),
  );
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
    if (path.endsWith("invite_preview"))
      return route.fulfill({
        json:
          req.postDataJSON().code === "valid"
            ? { campaign: "La cripta", role: "player" }
            : null,
      });
    if (path.endsWith("my_characters"))
      return route.fulfill({
        json: [
          {
            sheet_id: "nira",
            revision: 1,
            player: "player",
            campaign_id: null,
            data: { formula: "manual-v1", fields: { Nome: "Nira" } },
          },
        ],
      });
    if (path.endsWith("join_campaign")) {
      expect(req.postDataJSON()).toEqual({ code: "valid", hero: "nira" });
      accepted = true;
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
    if (code === "valid")
      await page.getByRole("button", { name: "Entra con Nira" }).click();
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
  await page.getByRole("button", { name: "Il tuo account" }).click();
  await page.getByText("Esci").click();
  await expect(page.getByText("Accedi", { exact: true })).toBeVisible();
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
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("la creazione guidata non apre il compendio", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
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
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "wood", name: "Il bosco", owner_id: "dm" }],
      });
    if (path.endsWith("/memberships"))
      return route.fulfill({
        json: [{ campaign_id: "wood", role: "player", user_id: "player" }],
      });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  await page.getByText("Nuova scheda", { exact: true }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Consulta il compendio" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("dialog").getByLabel("Modalità scheda"),
  ).toHaveCount(0);
});

test("registrazione, prima campagna e ritorno alla home", async ({ page }) => {
  const owner = "creator";
  const campaigns: { id: string; name: string; owner_id: string }[] = [];
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/signup") || url.pathname.endsWith("/token")) {
      expect(request.postDataJSON()).toMatchObject({
        email: "creator@example.test",
        password: "prova-per-test",
      });
      return route.fulfill({
        json: {
          access_token: "test",
          refresh_token: "fixture",
          expires_in: 3600,
          token_type: "bearer",
          user: { id: owner, email: "creator@example.test" },
        },
      });
    }
    if (url.pathname.endsWith("/user")) {
      expect(request.postDataJSON()).toMatchObject({
        password: "un-altra-prova",
      });
      return route.fulfill({
        json: { id: owner, email: "creator@example.test" },
      });
    }
    if (url.pathname.endsWith("/create_campaign")) {
      expect(request.postDataJSON()).toEqual({
        title: "Le rovine",
        books: ["XPHB", "XDMG", "XMM", "VEoR"],
      });
      campaigns.push({ id: "ruins", name: "Le rovine", owner_id: owner });
      return route.fulfill({ json: "ruins" });
    }
    return route.fulfill({
      json: url.pathname.endsWith("/campaigns") ? campaigns : [],
    });
  });
  await page.goto("/access");
  await page.getByText("Crea account", { exact: true }).click();
  const credentials = async () => {
    await page
      .getByLabel("Email", { exact: true })
      .fill("creator@example.test");
    await page.getByLabel("Password", { exact: true }).fill("prova-per-test");
  };
  await credentials();
  await page.getByRole("button", { name: "Registrati" }).click();
  await page.getByRole("button", { name: "Nuova campagna" }).click();
  await page.getByLabel("Nome della campagna").fill(" Le rovine ");
  await page.getByRole("button", { name: "Scegli i manuali" }).click();
  const shelf = page.getByRole("dialog", { name: "Quali manuali porti con te?" });
  await expect(shelf.getByLabel("Player’s Handbook")).toBeChecked();
  await expect(shelf.getByLabel("Player’s Handbook")).toBeDisabled();
  await expect(shelf.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await shelf.getByLabel("Vecna: Eve of Ruin").check();
  await shelf.getByLabel("Dragon Delves").check();
  await shelf.getByLabel("Dragon Delves").uncheck();
  await shelf.getByRole("button", { name: "Crea campagna" }).click();
  await expect(page.locator("#scelta")).toHaveText("Le rovine");
  await expect(page.locator(".caption")).toContainText("Master");
  await expect(page.getByText("Gestisci campagna")).toBeVisible();
  await page.getByText("Le mie campagne").click();
  await expect(page.locator(".campaign")).toHaveCount(0);
  await expect(page.locator(".adventures")).toContainText("Le rovine");
  const account = page.getByRole("button", { name: "Il tuo account" });
  await account.click();
  await page.getByText("Imposta password").click();
  await page.getByLabel("Nuova password").fill("un-altra-prova");
  await page.getByRole("button", { name: "Salva password" }).click();
  await expect(page.locator("#utente")).toContainText("Password aggiornata.");
  await page.keyboard.press("Escape");
  await expect(page.locator("#utente")).toHaveCount(0);
  await expect(account).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Esci", exact: true }).click();
  await credentials();
  const token = page.waitForRequest((r) =>
    r.url().includes("grant_type=password"),
  );
  await page.getByRole("button", { name: "Accedi", exact: true }).click();
  await token;
  await expect(page.locator(".adventures")).toContainText("Master");
});
