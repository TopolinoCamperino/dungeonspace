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
/** The middle of a cell, on a map of 20 by 15. */
async function at(page: Page, x: number, y: number) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  return [
    box.x + (box.width * (x + 0.5)) / 20,
    box.y + (box.height * (y + 0.5)) / 15,
  ] as const;
}

test("la barra in alto, i disegni condivisi e i PF senza sessione", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const { dm, mara, ivo } = people;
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
    return page;
  }
  const master = await open(dm);
  await expect(master.getByLabel("Mappa tattica")).toBeVisible();

  // A portrait on a sheet, a group of copies and one creature left out.
  const face = await master.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#4a7f6b";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#f0d3b0";
    ctx.arc(32, 30, 17, 0, 7);
    ctx.fill();
    return canvas.toDataURL("image/webp");
  });
  // Only Chromium writes this format.
  const drawn = face.startsWith("data:image/webp");
  const [sheet] = (await rpc(mara, "sheets", { cid })) as {
    sheet_id: string;
    revision: number;
    data: { fields: Record<string, string> };
  }[];
  if (drawn)
    await rpc(mara, "save_sheet", {
      cid,
      sid: sheet.sheet_id,
      expected: sheet.revision,
      assignee: mara,
      payload: {
        ...sheet.data,
        fields: { ...sheet.data.fields, Ritratto: face },
      },
      motive: "Ritratto",
    });
  const { generation: scene } = (await rpc(dm, "read_board", { cid })) as {
    generation: number;
  };
  const make = async (name: string, copies: number) =>
    (await rpc(dm, "add_creatures", {
      cid,
      name,
      copies,
      hits: 20,
      footprint: 1,
      sheet: {
        kin: crypto.randomUUID(),
        ac: 1,
        block: {
          scores: [10, 10, 10, 10, 10, 10],
          saves: [null, null, null, null, null, null],
          skills: "",
          legendary: 0,
          moves: [{ group: "Azioni", name: "Morso", hit: 9, harm: "1d8+4" }],
        },
      },
    })) as string[];
  const put = (pieces: string[], cx: number, cy: number) =>
    rpc(dm, "board_place", { cid, scene, pieces, cx, cy });
  const lira = (await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: sheet.sheet_id,
    clone: false,
  })) as string;
  const wolves = await make("Lupo", 4);
  await make("Ogre", 1);
  await put([lira], 4, 7);
  await put(wolves, 7, 3);

  // Only what is on the scene, copies together, the rest one press away.
  await expect(row(master, "Lira")).toBeVisible();
  await expect(row(master, "Lupo")).toHaveCount(1);
  await expect(row(master, "Lupo")).toContainText("4 pedine");
  await expect(row(master, "Ogre")).toHaveCount(0);
  await button(master, "1 da collocare").click();
  await line(master, "Ogre").click();
  await expect(master.getByText("Clicca dove collocare Ogre")).toBeVisible();
  await master.mouse.click(...(await at(master, 6, 10)));
  await expect(row(master, "Ogre")).toBeVisible();
  await expect(button(master, /da collocare/)).toHaveCount(0);

  // Hit points, and a strike, without a session.
  await expect(button(master, "Inizia la sessione")).toBeVisible();
  await row(master, "Lupo").click();
  await master.getByRole("menuitemcheckbox", { name: "Lupo 2" }).click();
  const points = master.locator(".piece-card .points");
  await points.getByLabel("Punti ferita").fill("4");
  await points.getByRole("button", { name: "Danno" }).click();
  await expect(master.locator(".piece-card")).toContainText("16/20 PF");
  await button(master, "Attacca…").click();
  await expect(master.getByText("Scegli chi attacca Lupo 2")).toBeVisible();
  await master.mouse.click(...(await at(master, 4, 7)));
  await button(master, "Attacca con Morso").click();
  await expect(master.getByRole("log")).toContainText(
    "Lupo 2 · Morso contro Lira",
  );
  // The menu is short: the rest is in the bar of the chosen piece.
  await row(master, "Ogre").click({ button: "right" });
  await expect(line(master, "Punti ferita")).toBeVisible();
  await expect(line(master, /agli altri$/)).toBeVisible();
  await expect(
    line(master, /^(Condizioni|Cambia layer|Elimina pedina)/),
  ).toHaveCount(0);
  await master.keyboard.press("Escape");
  await row(master, "Ogre").click();
  await expect(button(master, "Elimina pedina")).toBeVisible();

  // The players see the portrait, not the name of the scene.
  const player = await open(mara),
    friend = await open(ivo);
  await expect(row(friend, "Lira")).toBeVisible();
  if (drawn) {
    for (const page of [master, player, friend]) {
      await expect(row(page, "Lira").locator("img")).toHaveAttribute(
        "src",
        face,
      );
      await expect(page.locator(`[data-pawn="${lira}"] image`)).toHaveAttribute(
        "href",
        face,
      );
    }
  }
  await expect(friend.locator(".scene-name")).toHaveCount(0);

  // One choice for the dice: it holds while one looks at another panel.
  await button(player, "Vantaggio").click();
  await button(player, "Scheda").click();
  await button(player, "Chat").click();
  await expect(button(player, "Vantaggio")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(player, "d8").click();
  await expect(player.getByRole("log")).toContainText("/r 1d8");
  await expect(button(player, "Vantaggio")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(player, "d20").click();
  await expect(player.getByRole("log")).toContainText("Vantaggio");
  await expect(button(player, "Vantaggio")).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // Areas and measures reach the others, stay if fixed, or remain private.
  const theirs = friend.locator(".drawn.theirs");
  await button(master, "Area").click();
  await master.mouse.click(...(await at(master, 8, 8)));
  await expect(theirs).toHaveCount(1);
  await button(master, "Visibile a tutti").click();
  await expect(theirs).toHaveCount(0);
  await button(master, "Fissa sulla mappa").click();
  const fixed = friend.locator(".drawn.fixed");
  await expect(fixed).toHaveCount(1);
  await button(player, "Misura").click();
  await player.mouse.click(...(await at(player, 2, 2)));
  await player.mouse.move(...(await at(player, 6, 2)));
  await expect(theirs).toContainText("4 caselle · 20 ft");
  // Every press adds a point to the same line, and the total goes on.
  const bar = player.locator(".context-bar");
  await player.mouse.click(...(await at(player, 6, 2)));
  await player.mouse.click(...(await at(player, 6, 7)));
  await player.mouse.move(...(await at(player, 12, 7)));
  await expect(theirs.locator("line")).toHaveCount(3);
  await expect(theirs).toContainText("15 caselle · 75 ft");
  await expect(theirs.locator(".leg")).toHaveText(["20 ft", "25 ft", "30 ft"]);
  await player.mouse.click(...(await at(player, 12, 7)));
  await player.keyboard.press("Backspace");
  await expect(bar).toContainText("9 caselle · 45 ft");
  // Again on the last point the line ends, and stays so while the pointer moves.
  await player.mouse.click(...(await at(player, 12, 7)));
  await player.mouse.click(...(await at(player, 12, 7)));
  await expect(button(player, "Termina la linea")).toBeDisabled();
  await player.mouse.move(...(await at(player, 15, 12)));
  await expect(player.locator(".drawn:not(.fixed) line")).toHaveCount(3);
  await expect(bar).toContainText("15 caselle · 75 ft");
  await button(player, "Fissa sulla mappa").click();
  await expect(fixed.locator(".ruler line")).toHaveCount(3);
  await expect(fixed).toHaveCount(2);
  await expect(theirs).toHaveCount(0);
  // Each takes away one's own, a master those of everyone.
  await button(player, "Togli i disegni fissati (1)").click();
  await expect(fixed).toHaveCount(1);
  await master.mouse.click(...(await at(master, 8, 8)), { button: "right" });
  await line(master, "Togli i disegni qui").click();
  await expect(fixed).toHaveCount(0);

  // The scene changes from its name.
  const { rows } = await base.db.query<{ map_id: string }>(
    "select map_id from ds_private.scenes where campaign_id=$1",
    [cid],
  );
  await rpc(dm, "add_scene", {
    cid,
    mid: rows[0].map_id,
    heading: "Il ponte",
    version: 2,
  });
  await master.reload();
  await button(master, "Scena al tavolo: La cripta").click();
  await master.getByRole("menuitemcheckbox", { name: "Il ponte" }).click();
  await expect(button(master, "Scena al tavolo: Il ponte")).toBeVisible();
  await expect(row(master, "Lupo")).toHaveCount(0);
  await button(master, "6 da collocare").click();
  await line(master, "Lupo").click();
  await expect(line(master, "Lupo 4")).toBeVisible();
  expect(errors).toEqual([]);
});
