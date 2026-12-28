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
  page.getByRole("button", { name, exact: typeof name === "string" });
const line = (page: Page, name: string | RegExp) =>
  page.getByRole("menuitem", { name });
const row = (page: Page, name: string) =>
  page.locator(".board-token").filter({ hasText: name });
/** Windows asks for the menu after the button is released, the others before. */
async function released(page: Page, x: number, y: number) {
  await page.evaluate(
    ([clientX, clientY]) =>
      document.elementFromPoint(clientX, clientY)!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX,
          clientY,
        }),
      ),
    [x, y],
  );
}
async function windows(page: Page, x: number, y: number, slip = 0) {
  await page.evaluate(() =>
    addEventListener("contextmenu", (e) => e.stopImmediatePropagation(), {
      capture: true,
      once: true,
    }),
  );
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  if (slip) await page.mouse.move(x + slip, y);
  await page.mouse.up({ button: "right" });
  await released(page, x + slip, y);
}
/** The middle of a cell, on a map of 20 by 15. */
async function at(page: Page, x: number, y: number) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  return [
    box.x + (box.width * (x + 0.5)) / 20,
    box.y + (box.height * (y + 0.5)) / 15,
  ] as const;
}

test("il tasto destro apre le azioni di pedine, porte e caselle", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  // A session is open and the pieces are in place.
  const sid = await rpc(dm, "schedule_session", {
    cid,
    starts_at: new Date().toISOString(),
    tz: "Europe/Rome",
    meeting: "",
    memo: "",
  });
  await rpc(dm, "change_session", {
    cid,
    sid,
    previous: "planned",
    destination: "active",
    recap: null,
  });
  const lira = await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  });
  const [foe] = (await rpc(dm, "add_creatures", {
    cid,
    name: "Bruto",
    copies: 1,
    hits: 20,
    footprint: 1,
    sheet: {
      kin: "55000000-0000-0000-0000-000000000001",
      ac: 1,
      block: {
        scores: [10, 10, 10, 10, 10, 10],
        saves: [null, null, null, null, null, null],
        skills: "",
        legendary: 0,
        moves: [{ group: "Azioni", name: "Mazza", hit: 9, harm: "1d8+4" }],
      },
    },
  })) as string[];
  const board = async () =>
    (await rpc(dm, "read_board", { cid })) as {
      version: string;
      generation: number;
    };
  const { generation: scene } = await board();
  await rpc(dm, "board_place", { cid, scene, pieces: [lira], cx: 4, cy: 7 });
  await rpc(dm, "board_place", { cid, scene, pieces: [foe], cx: 6, cy: 7 });
  await rpc(dm, "board_action", {
    cid,
    expected: (await board()).version,
    action: "share",
    piece: foe,
  });

  const errors: string[] = [];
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
    await expect(row(page, "Bruto")).toBeVisible();
    return page;
  }
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  const log = player.getByRole("log");

  // Where the menu is asked for after the release, it stays open.
  const menu = player.getByRole("menu");
  const settled = async (name: string) => {
    await player.waitForTimeout(100);
    await expect(player.getByRole("menu", { name })).toBeVisible();
  };
  await windows(player, ...(await at(player, 6, 7)));
  await settled("Bruto");
  // Again at once, elsewhere: the menu of what is there.
  await windows(player, ...(await at(player, 4, 7)));
  await settled("Lira");
  await player.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  // The whole map is in sight: a hand that slips is still a press.
  await windows(player, ...(await at(player, 6, 7)), 9);
  await settled("Bruto");
  await player.keyboard.press("Escape");
  // Beside the map there is something to choose too.
  const edge = (await player.locator(".board-scroll").boundingBox())!;
  await windows(player, edge.x + 3, edge.y + 3);
  await player.waitForTimeout(100);
  await expect(line(player, "Mappa intera")).toBeVisible();
  await player.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // A player strikes with one's own weapon the piece under the pointer.
  await player.mouse.click(...(await at(player, 6, 7)), { button: "right" });
  await expect(player.getByRole("menu", { name: "Bruto" })).toBeVisible();
  await expect(line(player, "Elimina pedina")).toHaveCount(0);
  await expect(line(player, "Punti ferita")).toHaveCount(0);
  await line(player, "Attacca con Lira").click();
  await button(player, "Attacca con Arco lungo").click();
  await expect(player.getByRole("menu")).toHaveCount(0);
  await expect(log).toContainText("Lira · Arco lungo contro Bruto");
  await expect(row(player, "Lira")).toHaveAttribute("aria-pressed", "false");

  // From a square: how far it is, then the walk.
  await row(player, "Lira").click();
  await player.mouse.click(...(await at(player, 4, 10)), { button: "right" });
  await expect(line(player, "Sposta qui Lira")).toContainText("15 ft");
  await expect(line(player, "Nebbia")).toHaveCount(0);
  await line(player, "Sposta qui Lira").click();
  await expect(row(player, "Lira")).toContainText("5 · 11");

  // The bar shows every action of the piece, in sections.
  await expect(player.getByLabel("Pedina Lira")).toBeVisible();
  await expect(button(player, "Elimina pedina")).toHaveCount(0);
  await row(master, "Bruto").click();
  const bar = master.getByLabel("Pedina Bruto");
  const section = (name: string) => bar.getByRole("group", { name });
  await expect(
    section("Stato e scheda").getByRole("button", {
      name: "Modifica creatura",
    }),
  ).toBeVisible();
  await expect(
    section("Rimozione").getByRole("button", { name: "Elimina pedina" }),
  ).toBeVisible();
  await expect(button(master, "Altre azioni")).toHaveCount(0);
  // Beside the open panel too, nothing is cut off.
  expect(
    await master
      .locator(".context-bar")
      .evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBe(0);
  await section("Posizione")
    .getByRole("button", { name: "Casella precisa" })
    .click();
  const square = master.getByRole("dialog", {
    name: "Casella precisa · Bruto",
  });
  await expect(square.getByLabel("Colonna")).toHaveValue("7");
  await master.keyboard.press("Escape");
  await expect(square).toHaveCount(0);

  // The master: the strike of a creature, hit points, conditions and the door.
  await row(master, "Bruto").click();
  await row(master, "Lira").click({ button: "right" });
  await line(master, "Attacca con Bruto").hover();
  await button(master, "Attacca con Mazza").click();
  await expect(log).toContainText("Bruto · Mazza contro Lira");
  await row(master, "Lira").click({ button: "right" });
  await line(master, "Punti ferita").click();
  const points = master.getByRole("dialog", { name: "Punti ferita" });
  await points.getByLabel("Punti ferita").fill("4");
  await points.getByRole("button", { name: "Danno" }).click();
  await expect(row(player, "Lira")).toContainText("20/24 PF");
  await master.keyboard.press("Escape");
  await master.keyboard.press("Escape");
  await expect(master.getByRole("menu")).toHaveCount(0);
  await master.mouse.click(...(await at(master, 9.5, 6.5)), {
    button: "right",
  });
  // The menu of a square holds only what regards that square.
  await expect(line(master, "Scopri qui")).toBeVisible();
  await expect(line(master, "Mappa intera")).toHaveCount(0);
  await line(master, "Apri porta 2").click();
  await expect(button(master, "Chiudi porta 2")).toBeVisible();

  // A submenu with the keys, and the tool it takes in hand.
  await master.mouse.click(...(await at(master, 2, 2)), { button: "right" });
  await line(master, "Area da qui").focus();
  await master.keyboard.press("ArrowRight");
  await expect(line(master, "Raggio")).toBeFocused();
  await master.keyboard.press("ArrowDown");
  await master.keyboard.press("ArrowDown");
  await master.keyboard.press("Enter");
  await expect(button(master, "Cono")).toHaveAttribute("aria-pressed", "true");
  // With an area on the map too, the right button opens the menu.
  await master.mouse.click(...(await at(master, 2, 2)), { button: "right" });
  await expect(line(master, "Indica a tutti")).toBeVisible();
  // One step back at a time: the menu, the area, the tool.
  for (let i = 0; i < 3; i++) await master.keyboard.press("Escape");
  await expect(master.getByRole("menu")).toHaveCount(0);
  await expect(button(master, "Seleziona")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await master.keyboard.press("m");
  await expect(button(master, "Misura")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await master.keyboard.press("s");

  // Pulling with the right button moves the map and opens nothing.
  for (let i = 0; i < 4; i++) await master.keyboard.press("+");
  const area = master.locator(".board-scroll");
  await area.evaluate((element) => element.scrollTo(300, 300));
  const [x, y] = [600, 450];
  await master.mouse.move(x, y);
  await master.mouse.down({ button: "right" });
  await master.mouse.move(x - 120, y - 80, { steps: 4 });
  await master.mouse.up({ button: "right" });
  expect(
    await area.evaluate((element) => [element.scrollLeft, element.scrollTop]),
  ).toEqual([420, 380]);
  await expect(master.getByRole("menu")).toHaveCount(0);

  // The menu follows the table: a piece gone elsewhere closes it.
  await master.keyboard.press("0");
  await row(master, "Bruto").click({ button: "right" });
  await expect(master.getByRole("menu", { name: "Bruto" })).toBeVisible();
  await rpc(dm, "remove_piece", { cid, piece: foe });
  await expect(master.getByRole("menu")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("un dito fermo sulla mappa apre lo stesso menù", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await base.sit(context, people.dm);
  const page = await context.newPage();
  await page.goto("/access");
  await expect(row(page, "Lira")).toBeVisible();
  const [clientX, clientY] = await at(page, 4, 10);
  const map = page.getByLabel("Mappa tattica");
  const finger = {
    clientX,
    clientY,
    pointerId: 7,
    pointerType: "touch",
    bubbles: true,
  };
  await map.dispatchEvent("pointerdown", finger);
  await expect(page.getByRole("menu", { name: "Lira" })).toBeVisible();
  await map.dispatchEvent("pointerup", finger);
  await page.getByRole("menuitem", { name: "Punti ferita" }).click();
  // The form covers the lines it comes from, and goes back to them.
  await button(page, "Indietro").click();
  await expect(
    page.getByRole("menuitem", { name: "Punti ferita" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  // What the menu leaves out is in the bar, reached by scrolling it.
  await row(page, "Lira").click();
  await button(page, "Condizioni").click();
  await button(page, "Prono").click();
  await expect(row(page, "Lira")).toContainText("Prono");
  await page.keyboard.press("Escape");
  await button(page, "Elimina pedina").scrollIntoViewIfNeeded();
  await expect(button(page, "Elimina pedina")).toBeInViewport({ ratio: 1 });
});
