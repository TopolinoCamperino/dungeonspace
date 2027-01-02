import { expect, test, type Page } from "@playwright/test";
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
/** How light the middle of a square is, on the page. */
async function tone(page: Page, x: number, y: number) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  const shot = await page.screenshot({
    clip: {
      x: box.x + ((x + 0.3) * box.width) / 20,
      y: box.y + ((y + 0.3) * box.height) / 15,
      width: 4,
      height: 4,
    },
  });
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(
      await (await fetch("data:image/png;base64," + data)).blob(),
    );
    const ctx = new OffscreenCanvas(4, 4).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const [r, g, b] = ctx.getImageData(1, 1, 1, 1).data;
    return (r + g + b) / 3;
  }, shot.toString("base64"));
}
const night = 25;

test("in una mappa buia contano le luci, le porte e la scurovisione", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc, db } = base;
  const { dm, mara, ivo } = people;
  const errors: string[] = [];
  type Board = {
    generation: number;
    version: string;
    fog: { map: string; scene: string };
  };
  const read = async () => (await rpc(dm, "read_board", { cid })) as Board;

  // A lamp in the first room (bright for 2 squares, dim for 4), another past the door.
  const { fog } = await read();
  const { rows } = await db.query<{ data: { step: number; edges: object[] } }>(
    "select data from ds_private.plans where map_id=$1 order by revision desc limit 1",
    [fog.map],
  );
  const lamp = (x: number, y: number) => ({
    kind: "light",
    a: { x, y },
    b: { x: x + 80, y },
    width: 0.1,
    height: 2,
  });
  await rpc(dm, "save_plan", {
    cid,
    mid: fog.map,
    expected: 2,
    plan: {
      ...rows[0].data,
      edges: [...rows[0].data.edges, lamp(300, 300), lamp(500, 280)],
    },
  });
  await rpc(dm, "update_scene", { cid, sid: fog.scene, version: 3 });
  const { rows: sheets } = await db.query<{ data: { fields: object } }>(
    "select data from ds_private.sheets where sheet_id='44000000-0000-0000-0000-000000000001'",
  );
  const { fields } = sheets[0].data;
  await rpc(dm, "save_sheet", {
    cid,
    sid: "44000000-0000-0000-0000-000000000001",
    expected: 1,
    assignee: mara,
    payload: {
      formula: "manual-v1",
      fields: { ...fields, Sensi: "Scurovisione 15 ft" },
    },
    motive: "Prova",
  });
  const { generation: scene } = await read();
  for (const [n, cy] of [
    [1, 7],
    [2, 9],
  ]) {
    const piece = await rpc(dm, "place_piece", {
      cid,
      scene_name: "Tavolo",
      model: "44000000-0000-0000-0000-00000000000" + n,
      clone: false,
    });
    await rpc(dm, "board_place", { cid, scene, pieces: [piece], cx: 1, cy });
  }
  const [goblin] = (await rpc(dm, "add_creatures", {
    cid,
    name: "Goblin",
    copies: 1,
    hits: 12,
    footprint: 1,
    sheet: { ac: 12 },
  })) as string[];
  await rpc(dm, "board_place", { cid, scene, pieces: [goblin], cx: 2, cy: 5 });
  await rpc(dm, "board_action", {
    cid,
    expected: (await read()).version,
    action: "share",
    piece: goblin,
  });

  async function open(uid: string) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await base.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/access");
    await expect(page.locator(".pawn-piece").first()).toBeVisible();
    return page;
  }
  const [master, elf, man] = await Promise.all([dm, mara, ivo].map(open));
  // By day nothing has changed: everybody sees the room and who is in it.
  for (const page of [elf, man]) {
    await expect(page.locator(".pawn-piece")).toHaveCount(3);
    await expect.poll(() => tone(page, 0, 12)).toBeGreaterThan(80);
  }

  await button(master, "Nebbia").click();
  await expect(button(master, "Mappa buia")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await button(master, "Mappa buia").click();
  await expect(button(master, "Mappa buia")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Under the lamp it is bright, further away it is dim, then there is nothing.
  for (const page of [elf, man]) {
    await expect.poll(() => tone(page, 0, 12)).toBeLessThan(night);
    await expect.poll(() => tone(page, 7, 6)).toBeGreaterThan(80);
    const dim = await tone(page, 5, 9);
    expect(dim).toBeGreaterThan(night);
    expect(dim).toBeLessThan(70);
    expect(await tone(page, 7, 1)).toBeLessThan(night);
    // The lamp past the closed door is not seen.
    expect(await tone(page, 12, 7)).toBeLessThan(night);
  }
  // Only who has darkvision sees the goblin and the companion in the dark.
  await expect(elf.locator(".pawn-piece")).toHaveCount(3);
  await expect(man.locator(".pawn-piece")).toHaveCount(1);
  expect(await tone(elf, 2, 6)).toBeGreaterThan(night);
  expect(await tone(man, 2, 6)).toBeLessThan(night);

  // The door opens: the other lamp lights what is behind it.
  await button(master, "Seleziona").click();
  await button(master, "Apri porta 2").click();
  for (const page of [elf, man])
    await expect.poll(() => tone(page, 12, 7)).toBeGreaterThan(80);
  if (process.env.DS_SHOTS)
    for (const [name, page] of Object.entries({ master, elf, man }))
      await page.screenshot({ path: `${process.env.DS_SHOTS}/${name}.png` });

  // The light is back, and the scene is as before.
  await button(master, "Nebbia").click();
  await button(master, "Mappa buia").click();
  await expect(man.locator(".pawn-piece")).toHaveCount(3);
  await expect.poll(() => tone(man, 0, 12)).toBeGreaterThan(80);

  // Another scene is made dark before anybody plays it.
  const later = await rpc(dm, "add_scene", {
    cid,
    mid: fog.map,
    heading: "Cripta di notte",
    version: 3,
  });
  await button(master, "Mappe").click();
  await button(master, "Allestisci Cripta di notte").click();
  // The fog of the live scene has the same button: this one is in its own section.
  await master
    .getByRole("region", { name: "Cripta di notte" })
    .getByRole("button", { name: "Mappa buia" })
    .click();
  await expect(master.getByText(/^Mappa buia: i giocatori/)).toBeVisible();
  expect(await rpc(dm, "read_scene", { cid, sid: later })).toMatchObject({
    dark: true,
  });
  if (process.env.DS_SHOTS)
    await master.screenshot({ path: process.env.DS_SHOTS + "/scene.png" });
  expect(errors).toEqual([]);
});

test("nel buio la torcia si muove con la pedina", async ({ browser }) => {
  test.setTimeout(90000);
  const table = await openDatabase();
  await prepare(table);
  const { cid, rpc } = table;
  const { dm, ivo } = people;
  type Board = {
    generation: number;
    fog: { scene: string };
    tokens: { position: { x: number } }[];
  };
  const read = async () => (await rpc(ivo, "read_board", { cid })) as Board;
  const board = (await rpc(dm, "read_board", { cid })) as Board;
  await rpc(dm, "set_dark", { cid, sid: board.fog.scene, dark: true });
  const borin = await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000002",
    clone: false,
  });
  await rpc(dm, "board_place", {
    cid,
    scene: board.generation,
    pieces: [borin],
    cx: 1,
    cy: 7,
  });
  async function open(uid: string) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await table.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto("/access");
    await expect(page.locator(".pawn-piece")).toHaveCount(1);
    return page;
  }
  // The page of the master cuts the map for the players.
  const [, man] = await Promise.all([dm, ivo].map(open));
  const press = async (x: number, y: number) => {
    const box = (await man.getByLabel("Mappa tattica").boundingBox())!;
    await man.mouse.click(
      box.x + ((x + 0.5) * box.width) / 20,
      box.y + ((y + 0.5) * box.height) / 15,
    );
  };
  await expect.poll(() => tone(man, 3, 7)).toBeLessThan(night);
  await press(1, 7);
  await button(man, "Accendi la torcia").click();
  await expect(man.locator(".pawn-torch")).toHaveCount(1);
  await expect.poll(() => tone(man, 3, 7)).toBeGreaterThan(80);
  await expect.poll(() => tone(man, 7, 7)).toBeGreaterThan(night);
  expect(await tone(man, 7, 7)).toBeLessThan(70);
  // Alone, without the master, towards what the torch shows.
  await press(6, 7);
  await expect.poll(async () => (await read()).tokens[0].position.x).toBe(6);
  await expect.poll(() => tone(man, 8, 7)).toBeGreaterThan(80);
  if (process.env.DS_SHOTS)
    await man.screenshot({ path: process.env.DS_SHOTS + "/torch.png" });
  await button(man, "Spegni la torcia").click();
  await expect.poll(() => tone(man, 8, 7)).toBeLessThan(night);
  await table.close();
});

test("ognuno vede con la sua torcia e le zone viste restano in grigio", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const table = await openDatabase();
  await prepare(table);
  const { cid, rpc } = table;
  const { dm, mara, ivo } = people;
  const board = (await rpc(dm, "read_board", { cid })) as {
    generation: number;
    fog: { scene: string };
  };
  const scene = board.generation;
  await rpc(dm, "set_dark", { cid, sid: board.fog.scene, dark: true });
  const pieces: unknown[] = [];
  for (const [n, cy] of [
    [1, 2],
    [2, 7],
  ]) {
    const piece = await rpc(dm, "place_piece", {
      cid,
      scene_name: "Tavolo",
      model: "44000000-0000-0000-0000-00000000000" + n,
      clone: false,
    });
    await rpc(dm, "board_place", { cid, scene, pieces: [piece], cx: 1, cy });
    pieces.push(piece);
  }
  await rpc(ivo, "set_torch", { cid, piece: pieces[1], lit: true });
  async function open(uid: string) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await table.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto("/access");
    await expect(page.locator(".pawn-piece").first()).toBeVisible();
    return page;
  }
  const [master, elf, man] = await Promise.all([dm, mara, ivo].map(open));
  for (const page of [elf, man])
    await expect.poll(() => tone(page, 3, 7)).toBeGreaterThan(80);

  // Each with its own: who carries none is in the dark.
  await button(master, "Nebbia").click();
  const own = button(master, "Ognuno con la sua torcia");
  await expect(own).toHaveAttribute("aria-pressed", "false");
  await own.click();
  await expect(own).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => tone(elf, 3, 7)).toBeLessThan(night);
  await expect(elf.locator(".pawn-piece")).toHaveCount(1);
  expect(await tone(man, 3, 7)).toBeGreaterThan(80);
  await expect(man.locator(".pawn-piece")).toHaveCount(2);

  // Gone elsewhere, the room stays in grey, without who is still there.
  const bright = await tone(man, 3, 7);
  await button(master, "Ricorda le zone viste").click();
  await expect(button(master, "Ricorda le zone viste")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await rpc(dm, "board_place", {
    cid,
    scene,
    pieces: [pieces[1]],
    cx: 17,
    cy: 7,
  });
  await expect.poll(() => tone(man, 15, 7)).toBeGreaterThan(80);
  await expect(man.locator(".pawn-piece")).toHaveCount(1);
  const grey = await tone(man, 3, 7);
  expect(grey).toBeGreaterThan(night + 20);
  expect(grey).toBeLessThan(bright - 20);
  // The other player has never seen where it is now.
  expect(await tone(elf, 15, 7)).toBeLessThan(night);
  if (process.env.DS_SHOTS)
    for (const [name, page] of Object.entries({ master, elf, man }))
      await page.screenshot({
        path: `${process.env.DS_SHOTS}/vision-${name}.png`,
      });
  // The master makes that piece forget, and the other still remembers.
  await expect.poll(() => tone(elf, 3, 7)).toBeGreaterThan(night + 20);
  await button(master, "Seleziona").click();
  const plan = (await master.getByLabel("Mappa tattica").boundingBox())!;
  master.on("dialog", (dialog) => void dialog.accept());
  await master.mouse.click(
    plan.x + (17.5 * plan.width) / 20,
    plan.y + (7.5 * plan.height) / 15,
    { button: "right" },
  );
  await master
    .getByRole("menuitem", { name: "Azzera le zone esplorate" })
    .click();
  await expect.poll(() => tone(man, 3, 7)).toBeLessThan(night);
  expect(await tone(man, 15, 7)).toBeGreaterThan(80);
  expect(await tone(elf, 3, 7)).toBeGreaterThan(night + 20);
  await table.close();
});

test("un personaggio del master entra nel gruppo, fa luce e vede", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const table = await openDatabase();
  await prepare(table);
  const { cid, rpc, db } = table;
  const { dm, ivo } = people;
  type Board = {
    generation: number;
    fog: { scene: string };
    tokens: { id: string; sheet: string }[];
  };
  const read = async () => (await rpc(dm, "read_board", { cid })) as Board;
  const { generation: scene, fog } = await read();
  const { rows } = await db.query<{ data: { fields: object } }>(
    "select data from ds_private.sheets where sheet_id='44000000-0000-0000-0000-000000000002'",
  );
  const guide = "44000000-0000-0000-0000-00000000000a";
  await rpc(dm, "save_sheet", {
    cid,
    sid: guide,
    expected: 0,
    assignee: dm,
    payload: {
      formula: "manual-v1",
      fields: { ...rows[0].data.fields, Nome: "Guida" },
    },
    motive: "Prova",
  });
  await rpc(dm, "set_dark", { cid, sid: fog.scene, dark: true });
  const put = async (model: string, cx: number, cy: number) => {
    const piece = await rpc(dm, "place_piece", {
      cid,
      scene_name: "Tavolo",
      model,
      clone: false,
    });
    await rpc(dm, "board_place", { cid, scene, pieces: [piece], cx, cy });
    return piece;
  };
  await put("44000000-0000-0000-0000-000000000002", 1, 2);
  const piece = await put(guide, 1, 7);
  await rpc(dm, "set_torch", { cid, piece, lit: true });
  async function open(uid: string) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await table.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto("/access");
    await expect(page.locator(".pawn-piece").first()).toBeVisible();
    return page;
  }
  const [master, man] = await Promise.all([dm, ivo].map(open));
  // As made, it is a hidden creature: no light and nobody sees it.
  await expect(man.locator(".pawn-piece")).toHaveCount(1);
  await expect.poll(() => tone(man, 3, 7)).toBeLessThan(night);

  await button(master, "Pedine").click();
  const row = master.getByRole("listitem").filter({ hasText: "Guida" });
  await expect(row).toContainText("PNG");
  await row.getByRole("button", { name: "Fai entrare nel gruppo" }).click();
  await expect(row).toContainText("PNG del gruppo");
  await expect(man.locator(".pawn-piece")).toHaveCount(2);
  await expect.poll(() => tone(man, 3, 7)).toBeGreaterThan(80);
  if (process.env.DS_SHOTS)
    for (const [name, page] of Object.entries({ master, man }))
      await page.screenshot({
        path: `${process.env.DS_SHOTS}/companion-${name}.png`,
      });

  // From its own bar it leaves again.
  const plan = (await master.getByLabel("Mappa tattica").boundingBox())!;
  await master.mouse.click(
    plan.x + (1.5 * plan.width) / 20,
    plan.y + (7.5 * plan.height) / 15,
    { button: "right" },
  );
  await master.getByRole("menuitem", { name: "Togli dal gruppo" }).click();
  await expect(row).not.toContainText("del gruppo");
  await table.close();
});
