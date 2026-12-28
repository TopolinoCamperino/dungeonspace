import { expect, test, type Page } from "@playwright/test";
import {
  floor,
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
/** The middle of a square of the map, on the page. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  return [
    box.x + ((x + 0.5) * box.width) / 20,
    box.y + ((y + 0.5) * box.height) / 15,
  ];
}

test("il master divide il tavolo in layer e i giocatori vedono solo i loro", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  const errors: string[] = [];
  type Board = {
    generation: number;
    props: { id: string; layer: string; body: string; x: number; w: number }[];
    marks: { shape: string; layer: string }[];
  };
  const read = async (uid = dm) =>
    (await rpc(uid, "read_board", { cid })) as Board;
  const { generation: scene } = await read();
  const lira = await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  });
  const [goblin] = (await rpc(dm, "add_creatures", {
    cid,
    name: "Goblin",
    copies: 1,
    hits: 12,
    footprint: 1,
    sheet: { ac: 12 },
  })) as string[];
  for (const [piece, cx] of [
    [lira, 4],
    [goblin, 7],
  ])
    await rpc(dm, "board_place", { cid, scene, pieces: [piece], cx, cy: 9 });

  async function open(uid: string, touch = false) {
    const context = await browser.newContext({
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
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
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  const layer = async (page: Page, name: string) => {
    await button(page, /^Layer: /).click();
    await page
      .locator(".layer")
      .filter({ hasText: new RegExp("^" + name) })
      .click();
    await page.keyboard.press("Escape");
    await expect(button(page, "Layer: " + name)).toBeVisible();
  };
  const props = (page: Page) => page.locator("[data-prop]");

  // A hidden creature is on the layer of the master, and is chosen from both.
  await expect(player.locator(".pawn-piece")).toHaveCount(1);
  await expect(master.locator(".pawn-piece.faded")).toHaveCount(1);
  await master.mouse.click(...(await at(master, 7, 9)));
  await expect(master.locator(".pawn-piece.faded")).toHaveCount(0);
  await expect(button(master, "Layer: Pedine")).toBeVisible();
  await master.keyboard.press("Escape");
  await layer(master, "Master");

  // A note is only for the master, until it changes layer.
  await button(master, "Aggiungi testo").click();
  await master.locator(".flyout textarea").fill("Trappola\nCD 15");
  await button(master, "Aggiungi alla mappa").click();
  await expect(props(master)).toHaveCount(1);
  const bar = master.locator(".piece-card");
  await expect(bar).toContainText("Lo vedi solo tu".toLowerCase());
  expect((await read(mara)).props).toEqual([]);

  // Pulled with the mouse, then with the arrows.
  await expect(button(master, "Elimina")).toBeEnabled();
  const from = (await props(master).boundingBox())!;
  const [x, y] = await at(master, 4, 6);
  await master.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await master.mouse.down();
  await master.mouse.move(x, y, { steps: 4 });
  await master.mouse.up();
  await expect.poll(async () => (await read()).props[0].x).toBeLessThan(4);
  const put = (await read()).props[0].x;
  await expect(button(master, "Elimina")).toBeEnabled();
  await master.keyboard.press("ArrowRight");
  await expect.poll(async () => (await read()).props[0].x).toBe(put + 0.5);
  await expect(props(player)).toHaveCount(0);

  // A pull so quick that nothing is drawn before the release counts too.
  await expect(button(master, "Elimina")).toBeEnabled();
  const now = (await props(master).boundingBox())!;
  await master.evaluate(
    ([startX, startY, endX, endY]) => {
      const map = document.elementFromPoint(startX, startY)!;
      const send = (type: string, x: number, y: number, buttons: number) =>
        map.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: x,
            clientY: y,
            buttons,
            pointerId: 1,
            pointerType: "mouse",
          }),
        );
      // Not every browser captures a pointer that is not a real one.
      const capture = Element.prototype.setPointerCapture;
      Element.prototype.setPointerCapture = () => {};
      send("pointerdown", startX, startY, 1);
      send("pointermove", endX, endY, 1);
      send("pointerup", endX, endY, 0);
      Element.prototype.setPointerCapture = capture;
    },
    [
      now.x + now.width / 2,
      now.y + now.height / 2,
      from.x + from.width / 2,
      from.y + from.height / 2,
    ],
  );
  await expect.poll(async () => (await read()).props[0].x).toBeGreaterThan(5);

  await button(master, "Cambia layer").click();
  await master.getByRole("menuitemcheckbox", { name: "Mappa" }).click();
  await expect(props(player)).toContainText("Trappola");
  await expect(button(master, "Layer: Mappa")).toBeVisible();
  await button(master, "Modifica testo").click();
  await master.locator(".flyout textarea").fill("Benvenuti");
  await button(master, "Salva testo").click();
  await expect(props(player)).toHaveText("Benvenuti");

  // On the layer of the map the pieces are not in the way.
  await master.keyboard.press("Escape");
  await master.mouse.click(...(await at(master, 4, 9)));
  await expect(bar).toHaveCount(0);

  // A drawing on the layer of the master is shown to nobody.
  await layer(master, "Master");
  await button(master, "Area").click();
  await master.mouse.click(...(await at(master, 3, 3)));
  await expect(button(master, "Visibile a tutti")).toBeDisabled();
  await button(master, "Fissa sulla mappa").click();
  await expect(master.locator(".drawn.fixed")).toHaveCount(1);
  expect((await read()).marks[0].layer).toBe("master");
  expect((await read(mara)).marks).toEqual([]);
  await expect(player.locator(".drawn")).toHaveCount(0);
  await button(master, "Seleziona").click();

  // A roof covers the pieces, but not one's own.
  await layer(master, "Sopra");
  await button(master, "Aggiungi immagine").click();
  await master.getByLabel("Immagine", { exact: true }).setInputFiles({
    name: "Tetto.png",
    mimeType: "image/png",
    buffer: Buffer.from(floor(200, 100, 160), "base64"),
  });
  await button(master, "Aggiungi alla mappa").click();
  await expect(bar).toContainText("Tetto");
  await button(master, "Più grande").click();
  await expect
    .poll(async () => (await read()).props.find((p) => p.body === "Tetto")?.w)
    .toBe(5);
  const { id } = (await read()).props.find((p) => p.body === "Tetto")!;
  await rpc(dm, "edit_prop", { cid, prop: id, x: 5, y: 8 });
  const roof = player.locator(`[data-prop="${id}"]`);
  await expect(roof.locator("image")).toHaveAttribute("href", /^data:image/);
  await expect(roof).toHaveAttribute("opacity", "1");
  await rpc(dm, "edit_prop", { cid, prop: id, x: 2 });
  await expect(roof).toHaveAttribute("opacity", "0.35");

  // The eye takes a layer off this screen alone.
  await button(master, "Layer: Sopra").click();
  await button(master, "Mostra il layer Sopra sul tuo schermo").click();
  await expect(master.locator(`[data-prop="${id}"]`)).toHaveCount(0);
  await expect(roof).toBeVisible();
  await button(master, "Mostra il layer Sopra sul tuo schermo").click();

  // As the group does: no goblin, no secret area.
  await expect(master.locator(".pawn-piece")).toHaveCount(2);
  await button(master, "Guarda come il gruppo").click();
  await expect(master.locator(".pawn-piece")).toHaveCount(1);
  await expect(master.locator(".drawn")).toHaveCount(0);
  await expect(master.locator(".door-ring")).toHaveCount(0);
  await button(master, "Torna alla vista del master").click();
  await expect(master.locator(".pawn-piece")).toHaveCount(2);

  // Of two drawings on the same squares, only the chosen one moves.
  await rpc(dm, "pin_on_layer", {
    cid,
    sketch: {
      shape: "Misura",
      length: 4,
      from: { x: 1.5, y: 3.5 },
      to: { x: 6.5, y: 3.5 },
    },
    layer: "master",
  });
  await expect(master.locator(".drawn.fixed")).toHaveCount(2);
  await layer(master, "Master");
  await master.mouse.click(...(await at(master, 5, 3)));
  await expect(bar).toContainText("Misura 25 ft");
  await expect(master.locator(".chosen .ruler")).toHaveCount(1);
  await button(master, "Cambia layer").click();
  await master.getByRole("menuitemcheckbox", { name: "Pedine" }).click();
  await expect(player.locator(".drawn.fixed .ruler")).toHaveCount(1);
  await expect(player.locator(".drawn.fixed .area")).toHaveCount(0);
  await expect(button(master, "Layer: Pedine")).toBeVisible();

  // From the menu of a square, whatever the layer in hand.
  await master.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await master.mouse.click(...(await at(master, 5, 3)), { button: "right" });
  await master.getByRole("menuitem", { name: "Scegli un disegno" }).click();
  await expect(
    master.getByRole("menuitem", { name: /^Misura 25/ }),
  ).toBeVisible();
  await master.getByRole("menuitem", { name: /^Raggio/ }).click();
  await expect(bar).toContainText("Raggio");
  await expect(button(master, "Layer: Master")).toBeVisible();
  await button(master, "Cambia layer").click();
  await master.getByRole("menuitemcheckbox", { name: "Sopra" }).click();
  await expect(player.locator(".drawn.fixed .area")).toHaveCount(1);
  await button(master, "Togli il disegno").click();
  await expect(player.locator(".drawn.fixed .area")).toHaveCount(0);
  await expect(player.locator(".drawn.fixed .ruler")).toHaveCount(1);

  // The same command for a piece.
  await layer(master, "Pedine");
  await master.mouse.click(...(await at(master, 7, 9)));
  await button(master, "Cambia layer").click();
  await master.getByRole("menuitemcheckbox", { name: "Pedine" }).click();
  await expect(player.locator(".pawn-piece")).toHaveCount(2);
  await master.keyboard.press("Escape");

  // The same on a phone, and nothing of this for the players.
  const phone = await open(dm, true);
  await expect(button(phone, "Griglia")).toBeInViewport({ ratio: 1 });
  await layer(phone, "Master");
  await button(phone, "Aggiungi testo").click();
  await phone.locator(".flyout textarea").fill("Agguato");
  await button(phone, "Aggiungi alla mappa").click();
  await expect(phone.locator(".piece-card")).toContainText("Agguato");
  await expect(props(master)).toHaveCount(3);
  await expect(props(player)).toHaveCount(2);
  await expect(button(player, /^Layer/)).toHaveCount(0);

  phone.on("dialog", (dialog) => void dialog.accept());
  await button(phone, "Elimina").click();
  await expect(props(master)).toHaveCount(2);
  expect(errors).toEqual([]);
});
