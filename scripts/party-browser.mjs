import { chromium, expect } from "@playwright/test";
import { build, preview } from "vite";

// Each context reads the restored database under one role. No live Auth or network catalog.
export async function inspectParty({
  cid,
  owner,
  heroes,
  as,
  query,
  rpc,
  all,
  allowed,
  monster,
  item,
}) {
  const endpoint = "http://127.0.0.1:54991";
  process.env.VITE_SUPABASE_URL = endpoint;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fixture";
  const options = { logLevel: "error", build: { outDir: ".local/party-dist" } };
  await build(options);
  const server = await preview({
    ...options,
    preview: { host: "127.0.0.1", port: 5192, strictPort: true },
  });
  const origin = "http://127.0.0.1:5192";
  let browser;
  try {
    browser = await chromium.launch();
    for (const actor of [{ uid: owner }, ...heroes, {...heroes[0], mobile:true}]) {
      const { uid } = actor,
        dm = uid === owner;
      await as(uid);
      const ctx = await browser.newContext({
        serviceWorkers: "block",
        viewport: actor.mobile ? {width:360,height:800} : { width: 1440, height: 960 },
        hasTouch: !!actor.mobile,
      });
      await ctx.routeWebSocket("**/*", (ws) => ws.close());
      await ctx.addInitScript(
        (user) =>
          localStorage.setItem(
            "sb-127-auth-token",
            JSON.stringify({
              user: { id: user, email: user + "@example.test" },
              access_token: "test",
              refresh_token: "fixture",
              expires_at: Math.floor(Date.now() / 1000) + 1800,
              token_type: "bearer",
            }),
          ),
        uid,
      );
      const page = await ctx.newPage();
      page.setDefaultTimeout(8000);
      await ctx.route("**/*", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin === origin) return route.continue();
        if (url.origin !== endpoint) return route.abort();
        let json = [];
        const args = req.postDataJSON() ?? {};
        switch (url.pathname) {
          case "/rest/v1/campaigns":
            json = await query("select id,owner_id,name from public.campaigns order by name");
            break;
          case "/rest/v1/memberships":
            json = await query("select campaign_id,user_id,role from public.memberships where user_id=$1", uid);
            break;
          case "/rest/v1/rpc/compendium_page":
            json = (await query(
              "select public.compendium_page($1,$2,$3,$4,$5) as page",
              args.cid,
              args.query,
              args.book,
              args.kind,
              args.page,
            ))[0].page;
            break;
          case "/rest/v1/rpc/read_board":
            json = await rpc("read_board($1,$2)", args.known_image);
            break;
          case "/rest/v1/rpc/sheets":
            json = await query(
              "select sheet_id,data from public.sheets($1)",
              cid,
            );
            break;
        }
        await route.fulfill({ json });
      });
      await page.goto(origin + "/access");
      await page.locator(".adventures button").first().click();
      const button = (name) => page.getByRole("button", { name, exact: true });
      await page.locator("#catalogo > summary").click();
      const catalog = page.locator(".catalog");
      await expect(catalog.getByRole("status")).toContainText(
        (dm ? all.total : allowed.length) + " voci",
      );
      const books = catalog.getByRole("combobox", {
        name: "Manuale",
        exact: true,
      });
      await expect(books.locator("option")).toHaveCount(dm ? 4 : 2);
      if (dm) {
        for (const entry of [monster, item]) {
          await books.selectOption(entry.source);
          await expect(catalog.locator("li strong").first()).toHaveText(
            entry.label,
          );
        }
      } else {
        await expect(books.locator("option")).toHaveText([
          "Tutti i manuali",
          "Player’s Handbook",
        ]);
        await catalog.getByLabel("Cerca per nome").fill(actor.spell.label);
        await expect(
          catalog.getByText(actor.spell.label, { exact: true }).first(),
        ).toBeVisible();
      }
      if (uid === heroes[0].uid) {
        const home = button("Le mie campagne");
        await home.click();
        const cards = page.locator(".adventures .place");
        const enter = async (card) => {
          const choose = card.locator(".choose");
          if (await choose.count()) await choose.click();
          await card.getByRole("button", { name: "Apri la campagna" }).click();
        };
        await expect(cards.filter({ hasText: "Prova privata" })).toContainText("Giocatore");
        const second = cards.filter({ hasText: "Seconda prova" });
        await expect(second).toContainText("Master");
        await enter(second);
        await page.locator("#catalogo > summary").click();
        await expect(books.locator("option")).toHaveCount(4);
        await books.selectOption("XMM");
        await expect(catalog.locator("li strong").first()).toBeVisible();
        await home.click();
        await enter(cards.filter({ hasText: "Prova privata" }));
        await page.locator("#catalogo > summary").click();
        await expect(books.locator("option")).toHaveCount(2);
        await expect(catalog.getByRole("status")).toContainText(allowed.length + " voci");
      }
      await button("Vai al tavolo").click();
      await expect(page.getByText("Round 2", { exact: true })).toBeVisible();
      await expect(page.locator(".board-token")).toHaveCount(dm ? 3 : 2);
      if (!dm) {
        await button("Scheda").click();
        // On a phone the sheet opens over the table.
        const opening = actor.mobile ? page : page.waitForEvent("popup");
        await page.locator(".roster button").first().click();
        const panel = (await opening).locator(".field-sheet");
        await panel.getByRole("tab", { name: "Magia" }).click();
        await expect(panel).toContainText(actor.saved.data.fields.Incantesimi);
        await expect(panel).toContainText(actor.spell.label);
      }
      await ctx.close();
    }
    console.log(
      "Chromium: compendio, tavolo ripristinato e incantesimi verificati per tre ruoli simulati",
    );
  } finally {
    await browser?.close();
    await server.close();
  }
}
