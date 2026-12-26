import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";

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

const sources =
  "XPHB XDMG XMM RHW EFA AU IDRotF FRHoF AUD FRAiF VEoR DrDe".split(" ");
const map = (source: string, title: string, more = {}) => ({
  source,
  title,
  chapter: "Capitolo 1",
  dm: `book/${source}/${title}.webp`,
  player: `book/${source}/${title}-player.webp`,
  ...more,
});
/** An index with the shape the site expects, and three maps. */
function catalog() {
  const counts = {
    class: 13,
    race: 19,
    background: 65,
    feat: 179,
    subclass: 76,
    spell: 446,
  };
  const kinds = Object.entries(counts).flatMap(([kind, n]) =>
    Array<string>(n).fill(kind),
  );
  const packs = Object.fromEntries(
    Array.from({ length: 30 }, (_, i) => [
      "p" + i,
      createHash("sha256").update(String(i)).digest("hex"),
    ]),
  );
  return {
    revision: "01b77a4f43acd1de2822250d1046f1a4d83334ec",
    mediaVersion: "a".repeat(64),
    packs,
    references: {},
    hashes: {},
    rows: Array.from({ length: 4849 }, (_, i) => ({
      source: sources[i % 12],
      category: kinds[i] ?? "item",
      path: "p0",
      entry: "e" + i,
      label: "Voce " + i,
      description: "",
      index: i,
    })),
    maps: [
      map("XDMG", "Torre", { player: undefined }),
      map("VEoR", "Santuario", { grid: [20, 10, 10] }),
      map("RHW", "Barovia"),
    ],
  };
}

async function campaign(page: Page, books: string[]) {
  const calls: [string, Record<string, never>][] = [];
  let saved: Record<string, unknown>[] = [];
  let scenes: Record<string, unknown>[] = [];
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
      saved = [{ id: "m1", title: data.heading, library: data.image }];
      return route.fulfill({ json: "m1" });
    }
    if (name === "library_maps") return route.fulfill({ json: saved });
    if (name === "plan_draft")
      return route.fulfill({
        json: [{ revision: 1, data: { step: 20, edges: [] } }],
      });
    if (name === "save_plan") return route.fulfill({ json: 2 });
    if (name === "add_campaign_map") {
      const at = "campaign/room/m2/";
      saved = [
        {
          id: "m2",
          title: data.heading,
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
    if (name === "scenes") return route.fulfill({ json: scenes });
    if (name === "add_scene") {
      scenes = [
        {
          id: "s1",
          title: data.heading,
          map_id: data.mid,
          map_title: "Mappa",
          picture: null,
          revision: data.version,
          latest: data.version,
          live: false,
          placed: 0,
        },
      ];
      return route.fulfill({ json: "s1" });
    }
    if (name === "open_scene") {
      scenes[0].live = true;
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
    if (name === "pieces")
      return route.fulfill({
        json: [{ id: "p1", label: "Ombra", scene: "Cripta" }],
      });
    if (["finish_campaign_map", "arrange_scene", "delete_map"].includes(name))
      return route.fulfill({ status: 204 });
    if (name === "scene_version")
      return route.fulfill({
        json: [{ mid: "m1", revision: 1, generation: 1 }],
      });
    if (name === "map_image" || name === "player_view")
      return route.fulfill({ json: null });
    if (name === "share_board") return route.fulfill({ status: 204 });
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
  await page.locator(".adventures button").first().click();
  return calls;
}

test("le mappe seguono i manuali della campagna e arrivano al tavolo", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM", "VEoR"]);
  await page.getByText("Mappe", { exact: true }).click();
  const maps = page.locator(".library-maps");
  await expect(maps.getByRole("status").first()).toHaveText("2 mappe");
  await expect(maps.locator(".map-cards strong")).toHaveText([
    "Torre",
    "Santuario",
  ]);
  await expect(maps.getByLabel("Manuale").locator("option")).toHaveCount(3);
  await expect(
    maps.getByRole("button", { name: "Versione giocatori di Torre" }),
  ).toHaveCount(0);
  await maps.getByRole("button", { name: "Vedi Santuario" }).click();
  await expect(
    maps.getByRole("img", { name: "Santuario · versione master" }),
  ).toBeVisible();

  await maps.getByLabel("Cerca una mappa").fill("santu");
  await expect(maps.getByRole("status").first()).toHaveText("1 mappa");
  await maps.getByRole("button", { name: "Prepara Santuario" }).click();
  const drawing = maps.getByRole("img", { name: "Mappa privata" });
  await expect(drawing).toBeVisible();
  expect(calls.find(([name]) => name === "add_library_map")?.[1]).toEqual({
    cid: "room",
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
  expect(
    await drawing.evaluate((img: HTMLImageElement) => [
      img.naturalWidth,
      img.naturalHeight,
    ]),
  ).toEqual([240, 120]);
  await maps.getByLabel("Nome della scena").fill("Santuario di notte");
  await maps.getByRole("button", { name: "Prepara la scena" }).click();
  await expect(
    maps.getByText("Scena pronta: la trovi in Scene."),
  ).toBeVisible();
  expect(calls.find(([name]) => name === "add_scene")?.[1]).toEqual({
    cid: "room",
    mid: "m1",
    heading: "Santuario di notte",
    version: 1,
  });
  await expect(
    maps.getByRole("button", { name: "Riprendi Santuario" }),
  ).toBeVisible();

  // Players get the picture made for them, already cut.
  await page.getByText("Vista giocatore", { exact: true }).click();
  const veil = page.getByLabel("Anteprima da inviare");
  await expect(veil).toBeVisible();
  await page.getByLabel("Destinatario").selectOption("lira");
  await page.getByRole("button", { name: "Zona 1", exact: true }).click();
  const tone = await veil.evaluate((canvas: HTMLCanvasElement) => [
    canvas.width,
    canvas.getContext("2d")!.getImageData(5, 5, 1, 1).data[0],
  ]);
  expect(tone[0]).toBe(240);
  expect(Math.abs(tone[1] - 200)).toBeLessThan(4);
  await page.getByRole("button", { name: "Condividi anteprima" }).click();
  await expect
    .poll(() => calls.find(([name]) => name === "share_board")?.[1])
    .toMatchObject({ recipient: "lira", visible_zones: [0] });

  await page.getByRole("button", { name: /^Mappa di campagna/ }).click();
  await expect(page.locator(".board-scroll image")).toHaveAttribute(
    "href",
    /^blob:/,
  );
});

test("il master cambia i manuali di una campagna che esiste già", async ({
  page,
}) => {
  const calls = await campaign(page, ["XPHB", "XDMG", "XMM"]);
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
  await page.getByText("Mappe", { exact: true }).click();
  await expect(page.locator(".map-cards strong")).toHaveText([
    "Torre",
    "Barovia",
  ]);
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
  await page.getByText("Mappe", { exact: true }).click();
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
  await expect(maps.getByAltText("Mappa privata")).toBeVisible();
  expect(sent("align_map")[0][1]).toMatchObject({
    mid: "m2",
    step: 20,
    image: { x: 10, y: 10, w: 240, h: 120, width: 240, height: 120 },
  });
  await maps.getByRole("button", { name: "Prepara la scena" }).click();
  await expect(maps.getByText(/^Scena pronta/)).toBeVisible();

  await page.getByText("Scene", { exact: true }).click();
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
