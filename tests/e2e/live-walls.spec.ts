import { expect, test, type Page } from "@playwright/test";
import { editor, upload } from "../support/map-editor";
import {
  openDatabase,
  people,
  prepare,
  type TableDatabase,
} from "../support/table-database";

let base: TableDatabase;
test.beforeAll(async () => {
  test.setTimeout(60000);
  base = await openDatabase();
  await prepare(base);
});
test.afterAll(() => base?.close());

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

test("il master cambia muri e luci mentre si gioca e i giocatori li vedono subito", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  const errors: string[] = [];
  const read = async (uid: string) =>
    (await rpc(uid, "read_board", { cid })) as {
      generation: number;
      edges: { kind: string }[];
      tokens: { id: string; position: object }[];
    };
  const { generation: scene } = await read(dm);
  const lira = (await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  })) as string;
  await rpc(dm, "board_place", { cid, scene, pieces: [lira], cx: 4, cy: 7 });

  async function open(uid: string, touch = false) {
    const context = await browser.newContext({
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
      reducedMotion: "reduce",
      deviceScaleFactor: process.env.DS_SHOTS ? 2 : 1,
    });
    await base.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/access");
    await expect(page.locator(".pawn-piece").first()).toBeVisible();
    return page;
  }
  const shot = async (page: Page, name: string) => {
    if (process.env.DS_SHOTS)
      await page.screenshot({ path: `${process.env.DS_SHOTS}/${name}.png` });
  };
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  await button(master, /^Layer: /).click();
  await master.locator(".layer").filter({ hasText: "Editor" }).click();
  const hand = await editor(master, "La cripta", [20, 15], true);
  await expect.poll(hand.walls).toBe(3);
  // The turns and the panel stay where they were.
  await expect(master.locator(".board-token")).toHaveCount(1);
  await expect(button(master, "Griglia")).toHaveCount(0);

  const before = (await read(mara)).edges.length;
  await master.keyboard.press("m");
  await hand.click(2, 4);
  await hand.click(8, 4);
  await master.keyboard.press("Enter");
  await expect.poll(hand.walls).toBe(4);
  // Nobody presses save, and nobody opens the map again.
  await expect(master.getByText("Aggiornata al tavolo")).toBeVisible();
  await expect
    .poll(async () => (await read(mara)).edges.length)
    .toBe(before + 1);
  await master.keyboard.press("l");
  await hand.click(3, 7);
  await expect(master.getByText("Aggiornata al tavolo")).toBeVisible();
  await shot(master, "live");

  // A letter in the chat is not a tool.
  const chat = master.locator("textarea, input[type=text]").first();
  if (await chat.isVisible()) {
    await chat.fill("");
    await chat.press("g");
    await expect.poll(hand.walls).toBe(4);
  }

  await hand.button("Torna alle pedine").click();
  await expect(hand.box).toHaveCount(0);
  await expect(master.locator(".pawn-piece")).toHaveCount(1);
  // The piece has not moved, and the wheel works on the map again.
  expect((await read(dm)).tokens[0].position).toMatchObject({ x: 4, y: 7 });
  const map = master.getByLabel("Mappa tattica");
  const { width } = (await map.boundingBox())!;
  await map.hover();
  await master.mouse.wheel(0, -300);
  await expect
    .poll(async () => (await map.boundingBox())!.width)
    .toBeGreaterThan(width);
  await shot(player, "player");

  // The same on a phone.
  const phone = await open(dm, true);
  await button(phone, /^Layer: /).click();
  await phone.locator(".layer").filter({ hasText: "Editor" }).click();
  const thumb = await editor(phone, "La cripta", [20, 15], true);
  await expect.poll(thumb.walls).toBe(4);
  expect(await phone.evaluate(() => document.body.scrollWidth)).toBe(390);
  await shot(phone, "phone");
  await thumb.button("Torna alle pedine").click();
  await expect(phone.locator(".pawn-piece")).toHaveCount(1);
  await expect(button(player, /^Layer/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("una mappa preparata vale in tutte le campagne dell’account e in nessun’altra", async ({
  browser,
}) => {
  const { rpc } = base;
  const { dm, ivo } = people;
  const data = new Uint8ClampedArray(160 * 120 * 4).fill(120);
  const mid = await upload(base, dm, "Il mulino", {
    width: 160,
    height: 120,
    data,
    step: 20,
  });
  const second = (await rpc(dm, "create_campaign", {
    title: "Seconda campagna",
  })) as string;
  const other = (await rpc(ivo, "create_campaign", {
    title: "Di un altro",
  })) as string;
  const titles = async (uid: string, cid: string) =>
    (
      (await rpc(uid, "campaign_maps", { cid })) as {
        title: string;
        edited: boolean;
      }[]
    )
      .filter(({ edited }) => edited)
      .map(({ title }) => title);
  // As it came from the disk, it is not ready for any campaign.
  expect(await titles(dm, second)).not.toContain("Il mulino");
  await rpc(dm, "save_plan", {
    cid: null,
    mid,
    expected: 1,
    plan: {
      step: 20,
      edges: [
        {
          kind: "wall",
          a: { x: 40, y: 0 },
          b: { x: 40, y: 100 },
          width: 0.1,
          height: 3,
        },
      ],
    },
  });
  for (const cid of [base.cid, second])
    expect(await titles(dm, cid)).toContain("Il mulino");
  expect(await titles(ivo, other)).toEqual([]);

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: process.env.DS_SHOTS ? 2 : 1,
  });
  await base.sit(context, dm);
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto("/access");
  await page.getByRole("tab", { name: "Mappe" }).click();
  await button(page, "Le tue").click();
  await expect(button(page, "Vedi originale di Il mulino")).toBeVisible();
  await button(page, "Vedi originale di Il mulino").scrollIntoViewIfNeeded();
  await expect(page.locator(".map-thumb img")).not.toHaveCount(0);
  if (process.env.DS_SHOTS)
    await page.screenshot({
      path: process.env.DS_SHOTS + "/maps.png",
      fullPage: true,
    });
  await page.getByRole("tab", { name: "Campagne" }).click();
  await button(page, /Seconda campagna/)
    .first()
    .click();
  // A side door comes to the middle first.
  const main = page.locator(".place.main");
  await expect(main).toContainText("Seconda campagna");
  await main.getByRole("button", { name: "Apri la campagna" }).click();
  await expect(page.locator("#scelta")).toHaveText("Seconda campagna");
  await page.locator("summary").getByText("Mappe", { exact: true }).click();
  await button(page, "Porta al tavolo Il mulino").click();
  await expect(page.getByText("Al tavolo ora")).toBeVisible();
  if (process.env.DS_SHOTS)
    await page.screenshot({
      path: process.env.DS_SHOTS + "/desk.png",
      fullPage: true,
    });
  await context.close();
});

test("una mappa da preparare apre l’Editor e i giocatori la vedono solo salvata", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const { cid, rpc } = base;
  const { dm } = people;
  await upload(base, dm, "La palude", {
    width: 160,
    height: 120,
    data: new Uint8ClampedArray(160 * 120 * 4).fill(90),
    step: 20,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: process.env.DS_SHOTS ? 2 : 1,
  });
  await base.sit(context, dm);
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const played = async () =>
    ((await rpc(dm, "read_board", { cid })) as { image: string }).image;
  const before = await played();

  // From the desk of the campaign one lands at the table, in the editor.
  await page.goto("/access");
  const main = page.locator(".place.main");
  await expect(main).toBeVisible();
  if (!(await main.getByText("La cripta di prova").count()))
    await button(page, /La cripta di prova/)
      .first()
      .click();
  await expect(main).toContainText("La cripta di prova");
  await main.getByRole("button", { name: "Apri la campagna" }).click();
  await page.locator("summary").getByText("Mappe", { exact: true }).click();
  await expect(button(page, "Porta al tavolo La palude")).toHaveCount(0);
  const go = button(page, "Prepara e porta al tavolo La palude");
  if (process.env.DS_SHOTS) {
    await go.scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.DS_SHOTS + "/bare.png" });
  }
  await go.click();
  let hand = await editor(page, "La palude", [8, 6], true);
  // Giving up leaves everything as it was.
  await hand.button("Annulla: resta la mappa di prima").click();
  await expect(page.locator(".board-scroll")).toBeVisible();
  expect(await played()).toBe(before);

  // The same from the name of the map.
  await button(page, /^Mappa al tavolo: /).click();
  await page.getByRole("menuitemcheckbox", { name: "La palude" }).click();
  hand = await editor(page, "La palude", [8, 6], true);
  await page.keyboard.press("m");
  await hand.click(2, 1);
  await hand.click(2, 5);
  await page.keyboard.press("Enter");
  await expect.poll(hand.walls).toBe(1);
  expect(await played()).toBe(before);
  if (process.env.DS_SHOTS)
    await page.screenshot({ path: process.env.DS_SHOTS + "/prepare.png" });
  await hand.button("Salva e porta al tavolo").click();
  await expect(button(page, "Mappa al tavolo: La palude")).toBeVisible();
  await expect(hand.box).toHaveCount(0);
  expect(await played()).not.toBe(before);
  expect(errors).toEqual([]);
  await context.close();
});
