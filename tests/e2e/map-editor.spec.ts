import { expect, test } from "@playwright/test";
import {
  openDatabase,
  people,
  type TableDatabase,
} from "../support/table-database";
import { dungeon } from "../support/dungeon";
import { edit, editor, upload } from "../support/map-editor";

let base: TableDatabase;
const map = dungeon();
test.beforeAll(async () => {
  test.setTimeout(60000);
  base = await openDatabase();
});
test.afterAll(() => base?.close());

test("il master disegna muri, porte, luci e note e li porta al tavolo", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const { dm } = people;
  const mid = await upload(base, dm, "La cripta", map);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await base.sit(context, dm);
  const errors: string[] = [];
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const { box, button, click, drag, walls, pixel } = await edit(
    page,
    "La cripta",
  );
  const draft = async () =>
    (
      await base.db.query<{ data: { edges: any[]; signs: any[] } }>(
        "select data from ds_private.plans where map_id=$1 order by revision desc limit 1",
        [mid],
      )
    ).rows[0].data;

  // Two rooms drawn by eye share the wall between them.
  await page.keyboard.press("r");
  await drag([2.1, 1.95], [8.1, 8.05]);
  expect(await walls()).toBe(4);
  await drag([8.05, 2.9], [14.1, 7.05]);
  await expect.poll(walls).toBe(9);
  // A door opens the wall it is laid on. A window lets the eyes through.
  await page.keyboard.press("p");
  await click(8, 5);
  await expect.poll(walls).toBe(11);
  await button("Finestra").click();
  await drag([4, 2], [5.5, 2]);
  await expect.poll(walls).toBe(13);
  // By hand, across the first room: it reaches the walls on both sides.
  await page.keyboard.press("f");
  await button("Muretto").click();
  await drag([2.05, 6], [4, 6.05], [6, 5.97], [7.95, 6.02]);
  await expect.poll(walls).toBe(16);
  await button("Annulla").click();
  await expect.poll(walls).toBe(13);
  // By points, closed on the first one.
  await page.keyboard.press("m");
  for (const [x, y] of [
    [10, 4],
    [12, 4],
    [12, 6],
    [10, 4],
  ])
    await click(x, y);
  await expect.poll(walls).toBe(16);
  await button("Annulla").click();
  await button("Annulla").click();
  await button("Annulla").click();
  await expect.poll(walls).toBe(13);

  // The eraser opens a gap, and the check closes it.
  await page.keyboard.press("e");
  await click(11, 7);
  await button("Controllo").click();
  await expect(box.getByRole("button", { name: /^Fessura 1/ })).toBeVisible();
  await button("Chiudi la fessura 1").click();
  await expect(box.getByText("Nessuna fessura fra i muri")).toBeVisible();
  await button("Controllo").click();

  await page.keyboard.press("l");
  await click(5, 3.5);
  await page.keyboard.press("t");
  await click(5, 7);
  await box.getByLabel("Testo della nota").fill("Trappola: CD 15");
  await page.keyboard.press("Enter");
  await page.keyboard.press("d");
  await button("Freccia").click();
  await button("Lo vedrai solo tu").click();
  await drag([10, 5], [12, 5]);

  // With the arrow: the menu of a wall, and a corner that is pulled.
  await click(14, 5, "right");
  await page.getByRole("menuitemcheckbox", { name: "Porta segreta" }).click();
  await page.keyboard.press("Escape");
  await drag([2, 8], [3, 8]);

  // Who tries the map sees nothing behind a wall or a closed door.
  await button("Prova come giocatore").click();
  const night = [14, 11, 19, 255];
  await click(5.5, 5.5);
  await expect.poll(() => pixel(11.5, 6.5)).toEqual(night);
  expect(await pixel(15.5, 9.5)).toEqual(night);
  expect(await pixel(3.5, 4.5)).not.toEqual(night);
  // The window shows what is out there, the door only once it is open.
  expect(await pixel(4.8, 1)).not.toEqual(night);
  await click(8, 5);
  await expect.poll(() => pixel(11.5, 5.3)).not.toEqual(night);
  await button("Torna all’editor").click();

  // From now on the campaigns can use it.
  await button("Salva ora").click();
  await expect(box.getByText(/Bozza salvata · v\d+/)).toBeVisible();
  const { edges, signs } = await draft();
  const kinds = edges.map((e) => (e.visual === false ? "-" : "") + e.kind);
  expect(new Set(kinds)).toEqual(
    new Set(["wall", "door", "secret", "-wall", "-light"]),
  );
  expect(signs.map((s) => [s.layer, s.body])).toEqual([
    ["master", "Trappola: CD 15"],
    ["map", "Freccia"],
  ]);
  // Closed and opened again, everything is where it was.
  const before = await walls();
  await button("Fatto: usala nelle campagne").click();
  await expect(box).toHaveCount(0);
  await expect(page.getByText("Pronta per le campagne")).toBeVisible();
  await page.getByRole("button", { name: "Muri e luci di La cripta" }).click();
  const again = await editor(page, "La cripta");
  await expect.poll(again.walls).toBe(before);
  await again.button("Chiudi l’editor").click();

  // The desk of the campaign brings it to the table.
  await page.getByRole("tab", { name: "Campagne" }).click();
  await page.locator(".adventures button").first().click();
  await page.locator("summary").getByText("Mappe", { exact: true }).click();
  await page
    .getByRole("button", { name: "Porta al tavolo La cripta" })
    .click();
  await expect(page.getByText("Al tavolo ora")).toBeVisible();
  const board = (uid: string) =>
    base.rpc(uid, "read_board", { cid: base.cid }) as Promise<{
      props: { body: string; layer: string }[];
    }>;
  expect((await board(dm)).props).toHaveLength(2);
  expect(JSON.stringify(await board(people.mara))).not.toContain("Trappola");

  expect(errors).toEqual([]);
  await context.close();
});

test("le modifiche non salvate restano sul dispositivo e due master non si sovrascrivono", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const { dm } = people;
  const mid = await upload(base, dm, "La torre", map);
  const context = await browser.newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
  });
  await base.sit(context, dm);
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  let { box, button, drag, walls } = await edit(page, "La torre");
  // On a phone everything stays on the screen.
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await button("Stanza").click();
  await drag([2, 2], [8, 8]);
  await expect.poll(walls).toBe(4);
  await expect(box.getByText("al sicuro su questo dispositivo")).toBeVisible();
  // The page goes away with the connection down.
  await context.route("**/rpc/save_plan", (route) => route.abort());
  await page.waitForTimeout(500);
  ({ box, button, drag, walls } = await edit(page, "La torre"));
  await expect.poll(walls).toBe(4);
  await expect(box.getByText("Riprese le modifiche")).toBeVisible();
  await context.unroute("**/rpc/save_plan");

  // Meanwhile another master saves.
  await base.rpc(dm, "save_plan", {
    cid: base.cid,
    mid,
    expected: 1,
    plan: { step: map.step, edges: [] },
  });
  await button("Salva ora").click();
  await expect(
    box.getByText("Un altro master ha cambiato la mappa"),
  ).toBeVisible();
  await button("Salva comunque la mia versione").click();
  await expect(box.getByText("Bozza salvata · v3")).toBeVisible();
  // The other version is still there.
  await button("Versioni e importazione").click();
  await box.getByLabel(/^Riprendi una versione/).fill("2");
  await box.getByRole("button", { name: "Riprendi", exact: true }).click();
  await expect.poll(walls).toBe(0);
  await context.close();
});
