import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { libraryIndex } from "../support/library-index";

/** A plain grey PNG of any size. */
function png(width: number, height: number, tone: number) {
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  const rows = Buffer.alloc((width + 1) * height, tone);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const map = (source: string, title: string, more = {}) => ({
  source,
  title,
  chapter: "Capitolo 1",
  dm: `book/${source}/${title}.webp`,
  player: `book/${source}/${title}-player.webp`,
  ...more,
});
const catalog = () => ({
  ...libraryIndex(),
  maps: [
    map("XDMG", "Torre", { player: undefined }),
    map("VEoR", "Santuario", { grid: [20, 10, 10] }),
    map("RHW", "Barovia"),
  ],
});

async function campaign(page: Page, books: string[]) {
  const calls: [string, Record<string, never>][] = [];
  let saved: Record<string, unknown>[] = [];
  let maps: Record<string, unknown>[] = [];
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "dm", email: "dm@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("**/catalog.json", (route) =>
    route.fulfill({ json: catalog() }),
  );
  await page.route("**/catalog-data/media/**", (route) => {
    const body = png(
      250,
      130,
      route.request().url().includes("player") ? 200 : 90,
    );
    return route.fulfill({
      body,
      contentType: "image/webp",
      headers: {
        "X-Content-SHA256": createHash("sha256").update(body).digest("hex"),
      },
    });
  });
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    const data =
      route.request().method() === "POST" ? route.request().postDataJSON() : {};
    calls.push([name, data]);
    if (name === "campaigns")
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "dm" }],
      });
    if (name === "memberships")
      return route.fulfill({
        json: [{ campaign_id: "room", role: "player", user_id: "lira" }],
      });
    if (name === "campaign_books") return route.fulfill({ json: books });
    if (name === "set_campaign_books") {
      books = data.chosen;
      return route.fulfill({ status: 204 });
    }
    if (name === "add_library_map") {
      saved = [
        {
          id: "m1",
          title: data.heading,
          library: data.image,
          edited: false,
          campaigns: 0,
        },
      ];
      return route.fulfill({ json: "m1" });
    }
    if (name === "atlas") return route.fulfill({ json: saved });
    if (name === "plan_draft")
      return route.fulfill({
        json: [{ revision: 1, data: { step: 20, edges: [] } }],
      });
    if (name === "save_plan") return route.fulfill({ json: 2 });
    if (name === "add_campaign_map") {
      const at = "campaign/dm/m2/";
      saved = [
        {
          id: "m2",
          title: data.heading,
          edited: false,
          campaigns: 0,
          library: {
            ...(data.image as object),
            dm: at + "dm",
            player: at + (data.variant ? "player" : "dm"),
            thumb: at + "thumb",
          },
        },
      ];
      return route.fulfill({ json: "m2" });
    }
    if (name === "align_map") {
      Object.assign(saved[0].library as object, data.image);
      return route.fulfill({ status: 204 });
    }
    if (name === "approve_map") {
      saved[0].edited = true;
      maps = [
        {
          id: saved[0].id,
          scene: null,
          title: saved[0].title,
          picture: null,
          live: false,
          placed: 0,
          mine: true,
          edited: true,
        },
      ];
      return route.fulfill({ status: 204 });
    }
    if (name === "campaign_maps") return route.fulfill({ json: maps });
    if (name === "stage_map") {
      maps[0].scene = "s1";
      return route.fulfill({ json: "s1" });
    }
    if (name === "open_scene") {
      maps[0].live = true;
      return route.fulfill({ json: 2 });
    }
    if (name === "read_scene")
      return route.fulfill({
        json: {
          map: saved[0].id,
          library: saved[0].library,
          width: 240,
          height: 120,
          step: 20,
          edges: [
            {
              kind: "door",
              a: { x: 100, y: 0 },
              b: { x: 100, y: 20 },
              width: 0.1,
              height: 2,
            },
          ],
          positions: {},
          opened: [],
        },
      });
    if (name === "cast_of")
      return route.fulfill({
        json: [{ id: "p1", label: "Ombra", size: 1, party: false }],
      });
    if (["finish_campaign_map", "arrange_scene", "delete_map"].includes(name))
      return route.fulfill({ status: 204 });
    if (name === "scene_version")
      return route.fulfill({
        json: [{ mid: "m1", revision: 1, generation: 1 }],
      });
    if (name === "map_image") return route.fulfill({ json: null });
    if (name === "table_people")
      return route.fulfill({
        json: [{ id: "dm", name: "Master", role: "owner", online: true }],
      });
    if (name === "read_board" && !saved[0])
      return route.fulfill({ json: null });
    if (name === "read_board")
      return route.fulfill({
        json: {
          version: "1",
          dm: true,
          generation: 1,
          width: 240,
          height: 120,
          step: 20,
          edges: [],
          opened: [],
          image: "m1",
          png: null,
          library: saved[0].library,
          tokens: [],
        },
      });
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  return calls;
}

test("una mappa dei manuali si prepara nella home e arriva al tavolo", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM", "VEoR"]);
  await page.getByRole("tab", { name: "Mappe" }).click();
  const maps = page.locator(".library-maps");
  await expect(maps.getByRole("status").first()).toHaveText("3 mappe");
  await expect(maps.locator(".map-cards strong")).toHaveText([
    "Torre",
    "Barovia",
    "Santuario",
  ]);
  await expect(maps.getByLabel("Manuale").locator("option")).toHaveCount(4);
  await expect(
    maps.getByRole("button", { name: "Versione giocatori di Torre" }),
  ).toHaveCount(0);
  await maps
    .getByRole("button", { name: "Vedi originale di Santuario" })
    .click();
  await expect(
    maps.getByRole("img", { name: "Santuario · originale" }),
  ).toBeVisible();

  await maps.getByLabel("Cerca una mappa").fill("santu");
  await expect(maps.getByRole("status").first()).toHaveText("1 mappa");
  await maps.getByRole("button", { name: "Prepara Santuario" }).click();
  const editor = page.getByRole("dialog", { name: "Editor di Santuario" });
  await expect(editor.getByLabel("Mappa di Santuario")).toBeVisible();
  expect(calls.find(([name]) => name === "add_library_map")?.[1]).toEqual({
    cid: null,
    heading: "Santuario",
    book: "VEoR",
    step: 20,
    image: {
      dm: "book/VEoR/Santuario.webp",
      player: "book/VEoR/Santuario-player.webp",
      x: 10,
      y: 10,
      w: 240,
      h: 120,
      width: 240,
      height: 120,
    },
  });
  // Cut at the first crossing: the picture and the grid start together.
  await editor.getByRole("button", { name: "Griglia" }).click();
  await expect(editor.getByLabel("Caselle in larghezza")).toHaveValue("12");
  await editor
    .getByRole("button", { name: "Fatto: usala nelle campagne" })
    .click();
  await expect(maps.locator(".map-ready")).toHaveText(
    "● Pronta per le campagne",
  );
  await maps.getByLabel("Cerca una mappa").fill("");
  await maps.getByLabel("Mostra").selectOption("ready");
  await expect(maps.getByRole("status").first()).toHaveText("1 mappa");

  await page.getByRole("tab", { name: "Campagne" }).click();
  await page.locator(".adventures button").first().click();
  await page.getByRole("button", { name: /^Vai al tavolo/ }).click();
  await expect(page.locator(".board-scroll image")).toHaveAttribute(
    "href",
    /^blob:/,
  );
});

test("dalla campagna una mappa dei manuali si prepara al tavolo", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM", "VEoR"]);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.locator(".adventures button").first().click();
  await page.locator("summary").getByText("Mappe", { exact: true }).click();
  // Only the manuals of this campaign.
  const bare = page.getByRole("region", { name: "Mappe da preparare" });
  await expect(bare.locator("strong")).toHaveText(["Torre", "Santuario"]);
  await bare.getByLabel("Cerca una mappa da preparare").fill("torre");
  await expect(bare.locator("strong")).toHaveText(["Torre"]);
  await bare
    .getByRole("button", { name: "Prepara e porta al tavolo Torre" })
    .click();
  // Its manual says nothing of the squares: they come first.
  await expect(page.getByAltText("Griglia di Torre")).toBeVisible();
  if (process.env.DS_SHOTS)
    await page.screenshot({ path: process.env.DS_SHOTS + "/grid.png" });
  await page.getByRole("button", { name: "Usa questa griglia" }).click();
  const editor = page.getByRole("region", { name: "Editor di Torre" });
  await expect(editor.getByLabel("Mappa di Torre")).toBeVisible();
  const names = () => calls.map(([name]) => name);
  expect(names()).toContain("add_library_map");
  expect(names()).not.toContain("open_scene");
  await editor.getByRole("button", { name: "Salva e porta al tavolo" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator(".board-scroll image")).toBeVisible();
  expect(names().indexOf("open_scene")).toBeGreaterThan(
    names().indexOf("approve_map"),
  );
  expect(calls.find(([name]) => name === "stage_map")?.[1]).toEqual({
    cid: "room",
    mid: "m1",
    sid: null,
  });
});

test("il master cambia i manuali di una campagna che esiste già", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM"]);
  await page.locator(".adventures button").first().click();
  await page.getByText("Manuali della campagna", { exact: true }).click();
  const shelf = page.locator(".shelf");
  await expect(shelf.getByLabel("Ravenloft: The Horrors Within")).toBeVisible();
  await expect(shelf.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await expect(shelf.getByText("1 mappa")).toHaveCount(3);
  await shelf.getByLabel("Ravenloft: The Horrors Within").check();
  await page.getByRole("button", { name: "Salva i manuali" }).click();
  await expect(page.getByText("Manuali aggiornati.")).toBeVisible();
  expect(calls.find(([name]) => name === "set_campaign_books")?.[1]).toEqual({
    cid: "room",
    chosen: ["XPHB", "XDMG", "XMM", "RHW"],
  });
});

/** The bucket of the site, for the maps of the master. */
async function bucket(page: Page, fail = false) {
  const files = new Map<string, Buffer>();
  await page.route("**/campaign-maps/**", async (route) => {
    const request = route.request();
    const name = request.url().split("/").pop()!;
    if (request.method() === "POST") return route.fulfill({ status: 204 });
    if (request.method() === "PUT") {
      if (fail) return route.fulfill({ status: 503 });
      files.set(name, Buffer.from([]));
      return route.fulfill({ status: 204 });
    }
    return files.has(name)
      ? route.fulfill({ body: png(250, 130, 90), contentType: "image/png" })
      : route.fulfill({ status: 404 });
  });
  return files;
}
async function upload(page: Page, name: string) {
  await page.getByRole("tab", { name: "Mappe" }).click();
  await page.getByRole("button", { name: "Le tue", exact: true }).click();
  const maps = page.locator(".library-maps");
  await maps.getByLabel("Mappa del master").setInputFiles({
    name,
    mimeType: "image/png",
    buffer: png(250, 130, 90),
  });
  await maps.getByLabel("Posso usare questa mappa").check();
  await maps.getByRole("button", { name: "Carica la mappa" }).click();
  return maps;
}

test("il master carica una mappa, ne regola la griglia e la porta al tavolo", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM"]);
  const sent = (rpc: string) => calls.filter(([name]) => name === rpc);
  const files = await bucket(page);
  const maps = await upload(page, "Cripta_antica.png");
  // Without a known grid, the first thing to do is to find it.
  await expect(maps.getByAltText("Griglia di Cripta antica")).toBeVisible();
  expect([...files.keys()].sort()).toEqual(["dm", "thumb"]);
  expect(sent("add_campaign_map")[0][1]).toMatchObject({
    heading: "Cripta antica",
    variant: false,
    image: { x: 0, y: 0, width: 250, height: 130 },
  });
  await maps.getByLabel("Caselle in larghezza").fill("12.5");
  await maps.getByLabel("Sposta le linee a destra").fill("0.5");
  await maps.getByLabel("Sposta le linee in basso").fill("0.5");
  await maps.getByRole("button", { name: "Usa questa griglia" }).click();
  const editor = page.getByRole("dialog", { name: "Editor di Cripta antica" });
  await expect(editor.getByLabel("Mappa di Cripta antica")).toBeVisible();
  expect(sent("align_map")[0][1]).toMatchObject({
    mid: "m2",
    step: 20,
    image: { x: 10, y: 10, w: 240, h: 120, width: 240, height: 120 },
  });
  await editor
    .getByRole("button", { name: "Fatto: usala nelle campagne" })
    .click();

  await page.getByRole("tab", { name: "Campagne" }).click();
  await page.locator(".adventures button").first().click();
  await page.locator("summary").getByText("Mappe", { exact: true }).click();
  await page.getByRole("button", { name: "Allestisci Cripta antica" }).click();
  await page.getByRole("button", { name: /^Ombra/ }).click();
  const stage = page.getByLabel("Allestimento di Cripta antica");
  const box = (await stage.boundingBox())!;
  await stage.click({
    position: { x: (box.width * 2.5) / 12, y: (box.height * 3.5) / 6 },
  });
  await expect(page.locator(".scene-token")).toHaveCount(1);
  await page.locator(".scene-stage .door-ring").click();
  await expect(page.locator(".scene-stage .door-ring.open")).toHaveCount(1);
  expect(sent("arrange_scene").at(-1)?.[1]).toEqual({
    cid: "room",
    sid: "s1",
    places: { p1: { x: 2, y: 3, shared: false } },
    doors: [0],
  });
  await page
    .getByRole("button", { name: "Porta al tavolo Cripta antica" })
    .click();
  await expect(page.getByText("Al tavolo ora")).toBeVisible();
  expect(sent("open_scene")[0][1]).toEqual({
    cid: "room",
    sid: "s1",
    expected: 1,
  });
});

test("un caricamento interrotto non lascia mappe a metà", async ({ page }) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM"]);
  await bucket(page, true);
  const maps = await upload(page, "Cripta 25x13.png");
  await expect(maps.getByRole("alert")).toContainText("Caricamento interrotto");
  const names = calls.map(([name]) => name);
  expect(names).toContain("delete_map");
  expect(names).not.toContain("finish_campaign_map");
  // The squares written in the name of the file are the first proposal.
  expect(
    calls.find(([name]) => name === "add_campaign_map")?.[1],
  ).toMatchObject({ step: 10 });
});
