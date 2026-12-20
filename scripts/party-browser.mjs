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
    for (const actor of [{ uid: owner }, ...heroes]) {
      const { uid } = actor,
        dm = uid === owner;
      await as(uid);
      const ctx = await browser.newContext({
        serviceWorkers: "block",
        viewport: { width: 1440, height: 960 },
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
            json = [{ id: cid, owner_id: owner, name: "Prova privata" }];
            break;
          case "/rest/v1/memberships":
            json = [
              { campaign_id: cid, user_id: uid, role: dm ? "owner" : "player" },
            ];
            break;
          case "/rest/v1/rpc/compendium_page":
            json = await rpc(
              "compendium_page($1,$2,$3,$4,$5)",
              args.query,
              args.book,
              args.kind,
              args.page,
            );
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
      await button("Compendio").click();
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
      await button("Mappa di campagna").click();
      await expect(page.getByText("Round 2", { exact: true })).toBeVisible();
      await expect(page.locator(".board-token")).toHaveCount(dm ? 3 : 2);
      if (!dm) {
        await button("Scheda").click();
        const panel = page.locator(".field-sheet");
        await expect(panel.locator("option")).toHaveCount(1);
        await expect(panel).toContainText(actor.saved.data.fields.Incantesimi);
        await expect(panel.locator("dd").filter({ hasText: actor.spell.label })).toHaveText(actor.spell.label);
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
