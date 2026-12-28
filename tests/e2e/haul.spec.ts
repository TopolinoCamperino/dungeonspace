import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { libraryIndex } from "../support/library-index";
import {
  openDatabase,
  people,
  prepare,
  type TableDatabase,
} from "../support/table-database";

let base: TableDatabase;
test.beforeEach(async () => {
  test.setTimeout(90000);
  base = await openDatabase();
  await prepare(base);
});
test.afterEach(() => base?.close());

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
/** The middle of a cell, on a map of 20 by 15. */
async function at(page: Page, x: number, y: number) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  return [
    box.x + (box.width * (x + 0.5)) / 20,
    box.y + (box.height * (y + 0.5)) / 15,
  ] as const;
}
const places = async () =>
  Object.fromEntries(
    (
      (await base.rpc(people.dm, "read_board", { cid: base.cid })) as {
        tokens: { label: string; position: { x: number; y: number } | null }[];
      }
    ).tokens.map(({ label, position }) => [
      label,
      position && [position.x, position.y],
    ]),
  );
/** A creature of two squares, in the first volume. */
async function shelve(page: Page) {
  const index = libraryIndex();
  const ogre = {
    name: "Test Ogre",
    source: "XMM",
    size: ["L"],
    ac: [11],
    hp: { average: 59, formula: "7d10 + 21" },
    speed: { walk: 40 },
    str: 19,
    dex: 8,
    con: 16,
    int: 5,
    wis: 7,
    cha: 7,
    cr: "2",
  };
  const pack = JSON.stringify({ p0: { monster: [ogre] } });
  const hash = createHash("sha256").update(pack).digest("hex");
  index.packs.p0 = hash;
  Object.assign(
    index.rows.find((r) => r.source === "XMM" && r.category === "item")!,
    { category: "monster", index: 0, entry: "ogre", label: "Test Ogre" },
  );
  // The site has the manuals, the server of the tests does not.
  await page.route("**/static-catalog.ts*", async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    await route.fulfill({
      response,
      body: code.replace('import.meta.env.MODE === "preview"', "true"),
    });
  });
  await page.route("**/catalog.json", (route) =>
    route.fulfill({ json: index }),
  );
  await page.route("**/catalog-data/" + hash, (route) =>
    route.fulfill({ body: pack, contentType: "application/json" }),
  );
}

test("le pedine si trascinano dal pannello alla casella", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  await base.sit(context, people.dm);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await shelve(page);
  await page.goto("/access");
  await expect(page.getByLabel("Mappa tattica")).toBeVisible();
  await button(page, "Pedine").click();
  const row = (name: string) =>
    page.locator(".bestiary li").filter({ hasText: name });
  const landing = page.locator(".landing");
  const ghost = page.locator(".haul");
  async function take(from: ReturnType<Page["locator"]>) {
    await from.scrollIntoViewIfNeeded();
    const box = (await from.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
  }
  const over = async (x: number, y: number) =>
    page.mouse.move(...(await at(page, x, y)), { steps: 4 });

  // Left with Esc, or outside of the map, nothing is born.
  await take(row("Lira"));
  await over(4, 9);
  await expect(ghost).toContainText("Lira");
  await expect(landing).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ghost).toHaveCount(0);
  await page.mouse.up();
  await take(button(page, "Porta tutto il gruppo (2)"));
  await over(4, 9);
  await take(button(page, "Porta tutto il gruppo (2)"));
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect(page.getByText("Clicca dove collocare")).toHaveCount(0);
  expect(await places()).toEqual({});

  // A character, that then is one of the table.
  await take(row("Lira"));
  await over(4, 9);
  await page.mouse.up();
  await expect.poll(places).toEqual({ Lira: [4, 9] });
  await expect(row("Lira")).toContainText("già tra le pedine");
  await expect(row("Lira")).not.toHaveClass("liftable");

  // From the manual, with its size, without opening it.
  await page.getByLabel("Cerca una creatura").fill("ogre");
  await take(row("Test Ogre"));
  // Its middle is on the crossing of the four cells it takes.
  await over(8.5, 3.5);
  await expect
    .poll(async () => (await landing.boundingBox())!.width)
    .toBeGreaterThan(
      ((await page.getByLabel("Mappa tattica").boundingBox())!.width / 20) *
        1.9,
    );
  const middle = async (what: ReturnType<Page["locator"]>) => {
    const box = (await what.boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const near = async (
    what: ReturnType<Page["locator"]>,
    x: number,
    y: number,
  ) =>
    Math.hypot(
      ...(await Promise.all([middle(what), at(page, x, y)])).reduce((a, b) => [
        a[0] - b[0],
        a[1] - b[1],
      ]),
    );
  expect(await near(landing, 8.5, 3.5)).toBeLessThan(2);
  if (process.env.DS_SHOTS)
    await page.screenshot({ path: process.env.DS_SHOTS + "/trascina.png" });
  await page.mouse.up();
  await expect.poll(places).toMatchObject({ "Test Ogre": [8, 3] });

  // Pulled on the map, from any of its cells, it stops where its middle is.
  await expect(page.locator(".pawn-piece")).toHaveCount(2);
  await page.mouse.move(...(await at(page, 8, 3)));
  await page.mouse.down();
  await over(5.7, 6.3);
  const goal = page.locator(".trail-steps .goal");
  await expect(goal).toBeVisible();
  expect(await near(goal, 5.5, 6.5)).toBeLessThan(2);
  if (process.env.DS_SHOTS)
    await page.screenshot({ path: process.env.DS_SHOTS + "/centro.png" });
  await page.mouse.up();
  await expect.poll(places).toMatchObject({ "Test Ogre": [5, 6] });

  // Invented: as many as written, and only when the form is complete.
  const form = page.locator(".muster form").last();
  await form.getByLabel("Nome").fill("Goblin");
  await form.getByLabel("Quante").fill("2");
  const add = form.getByRole("button", { name: "Aggiungi e colloca" });
  await expect(add).toBeEnabled();
  await take(add);
  await over(12, 9);
  await expect(ghost).toContainText("Goblin ×2");
  await page.mouse.up();
  expect(Object.keys(await places())).toHaveLength(2);
  await form.getByLabel("PF", { exact: true }).fill("7");
  await take(add);
  await over(12, 9);
  await page.mouse.up();
  await expect.poll(places).toMatchObject({ "Goblin 1": [12, 9] });
  await expect.poll(async () => (await places())["Goblin 2"]).not.toBeFalsy();
  expect(errors).toEqual([]);
});

test("sul telefono il dito prende dal ritratto e altrove scorre", async ({
  browser,
  browserName,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await base.sit(context, people.dm);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto("/access");
  await expect(page.getByLabel("Mappa tattica")).toBeVisible();
  await button(page, "Pedine").click();
  // Only Chromium takes a real touch, with its scrolling. The others get its events.
  const touch =
    browserName === "chromium" ? await context.newCDPSession(page) : null;
  async function pull(
    from: ReturnType<Page["locator"]>,
    to: readonly [number, number],
  ) {
    const box = (await from.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const steps = Array.from({ length: 7 }, (_, i) => ({
      x: x + ((to[0] - x) * i) / 6,
      y: y + ((to[1] - y) * i) / 6,
    }));
    if (!touch) {
      const event = (i: number) => ({
        pointerType: "touch",
        pointerId: 7,
        bubbles: true,
        cancelable: true,
        clientX: steps[i].x,
        clientY: steps[i].y,
      });
      await from.dispatchEvent("pointerdown", event(0));
      for (let i = 1; i < 7; i++)
        await from.dispatchEvent("pointermove", event(i));
      await from.dispatchEvent("pointerup", event(6));
      return;
    }
    for (const [i, point] of steps.entries())
      await touch.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [point],
      });
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  const lira = page.locator(".bestiary li").filter({ hasText: "Lira" });
  await expect(lira).toHaveClass("liftable");
  await lira.scrollIntoViewIfNeeded();
  await pull(lira.locator("small"), await at(page, 5, 9));
  await lira.scrollIntoViewIfNeeded();
  await pull(lira.locator(".counter"), await at(page, 4, 9));
  await expect.poll(places).toEqual({ Lira: [4, 9] });
});
