import { test, expect, type Page } from "@playwright/test";

type Row = {
  sheet_id: string;
  revision: number;
  player: string;
  campaign_id: string | null;
  campaign: string | null;
  data: { formula: string; fields: Record<string, string> };
};
const hero = (id: string, name: string, campaign_id: string | null): Row => ({
  sheet_id: id,
  revision: 1,
  player: "me",
  campaign_id,
  campaign: campaign_id && "Il bosco",
  data: {
    formula: "manual-v1",
    fields: { Nome: name, Livello: "3", Classe: "Ladro", Specie: "Umano" },
  },
});

/** A small portal: the rules are checked by the tests of the database. */
async function enter(page: Page, cast: Row[]) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const joined = new Set(["wood"]);
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "me", email: "me@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const request = route.request(),
      name = new URL(request.url()).pathname.split("/").pop()!;
    const args = request.method() === "POST" ? request.postDataJSON() : {};
    const move = (sid: string, cid: string | null) => {
      const row = cast.find((s) => s.sheet_id === sid)!;
      row.campaign_id = cid;
      row.campaign = cid && (cid === "wood" ? "Il bosco" : "La cripta");
    };
    calls.push({ name, args });
    switch (name) {
      case "campaigns":
        return route.fulfill({
          json: [
            { id: "wood", name: "Il bosco", owner_id: "dm" },
            { id: "crypt", name: "La cripta", owner_id: "dm" },
          ].filter((c) => joined.has(c.id)),
        });
      case "memberships":
        return route.fulfill({
          json: [...joined].map((campaign_id) => ({
            campaign_id,
            user_id: "me",
            role: "player",
          })),
        });
      case "my_characters":
        return route.fulfill({ json: cast });
      case "sheets":
        return route.fulfill({
          json: cast.filter((s) => s.campaign_id === args.cid),
        });
      case "party_sheets":
        return route.fulfill({
          json: [{ ...hero("z", "Oreste", null), player: "friend" }],
        });
      case "invite_preview":
        return route.fulfill({
          json: { campaign: "La cripta", role: "player" },
        });
      case "join_campaign":
        joined.add("crypt");
        move(args.hero, "crypt");
        return route.fulfill({ json: "crypt" });
      case "release_character":
        move(args.sid, null);
        return route.fulfill({ status: 204 });
      case "save_sheet":
        cast.unshift({
          ...hero(args.sid, "", null),
          data: args.payload,
        });
        return route.fulfill({ json: 1 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  return calls;
}
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("il selettore passa fra le quattro sezioni anche da tastiera", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enter(page, [hero("a", "Olmo", null), hero("b", "Brina", "wood")]);
  await expect(tab(page, "Campagne")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Quale porta apri stanotte?",
  );
  await tab(page, "Campagne").press("ArrowLeft");
  await expect(tab(page, "Personaggi")).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Chi sarai stanotte?" }),
  ).toBeInViewport();
  const cards = page.locator(".character-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Libero");
  await expect(cards.last()).toContainText("In «Il bosco»");
  // A card opens the same sheet as in a campaign.
  await cards.first().click({ position: { x: 100, y: 120 } });
  await expect(page.getByRole("dialog", { name: "Olmo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await tab(page, "Compendio").click();
  await expect(page.getByLabel("Cerca per nome")).toBeVisible();
  await expect(button(page, "Apri la campagna")).toBeHidden();
  for (const width of [1440, 1024, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ["Personaggi", "Campagne", "Mappe", "Compendio"]) {
      await tab(page, name).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    const [mark, menu, account] = await Promise.all(
      [".wordmark", ".selector", ".user-seal"].map((s) =>
        page.locator(s).boundingBox(),
      ),
    );
    if (width >= 1024) {
      expect(menu!.x).toBeGreaterThan(mark!.x + mark!.width);
      expect(menu!.x + menu!.width).toBeLessThan(account!.x);
      expect(menu!.x + menu!.width / 2).toBeCloseTo(width / 2, -1);
    } else expect(menu!.y).toBeGreaterThanOrEqual(account!.y + account!.height);
  }
});

test("un personaggio si ritira da una campagna ed entra in un’altra", async ({
  page,
}) => {
  const calls = await enter(page, [hero("b", "Brina", "wood")]);
  await tab(page, "Personaggi").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Ritira Brina").click();
  const card = page.locator(".character-card");
  await expect(card).toContainText("Libero");
  await expect(card.getByRole("button", { name: /campagna/ })).toHaveCount(0);
  await tab(page, "Campagne").click();
  await page.getByLabel("Codice di invito").fill("codice");
  await button(page, "Accetta invito").click();
  await button(page, "Entra con Brina").click();
  await expect(page.locator("#scelta")).toHaveText("La cripta");
  await button(page, "Le mie campagne").click();
  await tab(page, "Personaggi").click();
  await expect(card).toContainText("In «La cripta»");
  expect(calls.find((c) => c.name === "release_character")?.args).toEqual({
    cid: "wood",
    sid: "b",
  });
});

test("con un invito si sceglie chi entra, fra i personaggi liberi", async ({
  page,
}) => {
  const calls = await enter(page, [
    hero("a", "Olmo", null),
    hero("b", "Brina", "wood"),
    hero("c", "Lapo", null),
  ]);
  await page.getByLabel("Codice di invito").fill("codice");
  await button(page, "Accetta invito").click();
  const dialog = page.getByRole("dialog", { name: "Con chi entri?" });
  await expect(dialog).toContainText("La cripta");
  await expect(dialog.getByRole("button", { name: /Brina/ })).toBeDisabled();
  // Nothing happens until someone is chosen.
  await dialog.getByRole("button", { name: "Non entrare ora" }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls.some((c) => c.name === "join_campaign")).toBe(false);
  await button(page, "Accetta invito").click();
  await dialog.getByRole("button", { name: /Lapo/ }).click();
  await dialog.getByRole("button", { name: "Entra con Lapo" }).click();
  await expect(page.locator("#scelta")).toHaveText("La cripta");
  await expect(page.getByRole("status").first()).toContainText(
    "Giochi con Lapo",
  );
  expect(calls.find((c) => c.name === "join_campaign")?.args).toEqual({
    code: "codice",
    hero: "c",
  });
});

test("senza personaggi si crea sul momento chi entra", async ({ page }) => {
  const calls = await enter(page, []);
  await page.getByLabel("Codice di invito").fill("codice");
  await button(page, "Accetta invito").click();
  const dialog = page.getByRole("dialog", { name: "Con chi entri?" });
  await expect(dialog).toContainText("non ne hai ancora");
  await expect(dialog.getByRole("button", { name: /^Entra/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Crea il tuo personaggio" }).click();
  const wizard = page.getByRole("dialog", { name: "Nuovo personaggio" });
  await wizard.getByRole("button", { name: "Annulla" }).click();
  await expect(wizard).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Crea il tuo personaggio" }).click();
  const next = () => wizard.getByRole("button", { name: "Continua" }).click();
  await wizard.getByLabel("Classe (manuale)").fill("Artista di strada");
  await next();
  await wizard.getByLabel("Specie (manuale)").fill("Popolo del fiume");
  await next();
  await wizard.getByLabel("Background (manuale)").fill("Senza patria");
  for (let step = 0; step < 9; step++) {
    if (await wizard.getByLabel("PF massimi").isVisible())
      await wizard.getByLabel("PF massimi").fill("9");
    if (await wizard.getByLabel("Nome", { exact: true }).isVisible())
      await wizard.getByLabel("Nome", { exact: true }).fill("Nerea");
    if (await wizard.getByRole("button", { name: "Salva scheda" }).isVisible())
      break;
    await next();
  }
  await wizard.getByRole("button", { name: "Salva scheda" }).click();
  await expect(page.locator("#scelta")).toHaveText("La cripta");
  const saved = calls.find((c) => c.name === "save_sheet")!.args;
  expect(saved.cid).toBe(null);
  expect(calls.find((c) => c.name === "join_campaign")?.args.hero).toBe(
    saved.sid,
  );
});

test("in campagna si consultano le schede degli altri senza modificarle", async ({
  page,
}) => {
  await enter(page, [hero("b", "Brina", "wood")]);
  await button(page, "Apri la campagna").click();
  await page.getByText("Schede personaggio", { exact: true }).click();
  const cards = page.locator(".character-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Brina");
  await expect(button(page, "Modifica Brina")).toBeVisible();
  const other = cards.last();
  await expect(other).toContainText("Di un altro giocatore");
  // Only the name, which opens the sheet.
  await expect(other.getByRole("button")).toHaveCount(1);
  await other.click({ position: { x: 100, y: 120 } });
  const sheet = page.getByRole("dialog", { name: "Oreste" });
  await expect(
    sheet.getByRole("button", { name: "Chiudi scheda" }),
  ).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Modifica/ })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Chiudi scheda" }).click();
  await cards.first().click({ position: { x: 100, y: 120 } });
  await expect(button(page, "Modifica nella campagna")).toBeVisible();
});
