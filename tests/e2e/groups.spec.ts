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
/** The middle of a cell, on a map of 20 by 15. */
async function at(page: Page, x: number, y: number) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  return [
    box.x + (box.width * (x + 0.5)) / 20,
    box.y + (box.height * (y + 0.5)) / 15,
  ] as const;
}

test("più pedine insieme e un attacco ad area con le salvezze", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  const errors: string[] = [];
  const { generation: scene } = (await rpc(dm, "read_board", { cid })) as {
    generation: number;
  };
  const lira = (await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  })) as string;
  const wolves = (await rpc(dm, "add_creatures", {
    cid,
    name: "Lupo",
    copies: 3,
    hits: 40,
    footprint: 1,
    sheet: {
      kin: "55000000-0000-0000-0000-000000000002",
      ac: 1,
      block: {
        scores: [10, 10, 10, 10, 10, 10],
        saves: [null, null, null, null, null, null],
        skills: "",
        legendary: 0,
        moves: [
          {
            group: "Azioni",
            name: "Soffio",
            harm: "2d6+3 freddo",
            ability: "Destrezza",
            dc: 13,
            uses: 1,
            per: "giorno",
            text: "Un cono di 15 ft. Metà danno se riesce.",
          },
        ],
      },
    },
  })) as string[];
  const pieces = async () =>
    Object.fromEntries(
      (
        (await rpc(dm, "read_board", { cid })) as {
          tokens: {
            id: string;
            label: string;
            hp: string;
            position: { x: number; y: number } | null;
            conditions: { name: string }[];
            monster?: { used?: Record<string, number> };
          }[];
        }
      ).tokens.map((t) => [t.label, t]),
    );
  const put = (piece: string, cx: number, cy: number) =>
    rpc(dm, "board_place", { cid, scene, pieces: [piece], cx, cy });
  await put(lira, 4, 9);
  for (const [i, wolf] of wolves.entries()) await put(wolf, 5 + i, 3);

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
    await expect(
      page.locator(".board-token").filter({ hasText: "Lira" }),
    ).toBeVisible();
    return page;
  }
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  const bar = master.locator(".piece-card");

  // A rectangle takes who is inside, Shift adds and takes away.
  await master.keyboard.down("Shift");
  await master.mouse.move(...(await at(master, 4, 2)));
  await master.mouse.down();
  await master.mouse.move(...(await at(master, 8, 4)), { steps: 3 });
  await master.mouse.up();
  await expect(bar).toContainText("3 pedine");
  await expect(bar).toContainText("Lupo ×3");
  await master.mouse.click(...(await at(master, 4, 9)));
  await expect(bar).toContainText("4 pedine");
  await master.mouse.click(...(await at(master, 4, 9)));
  await expect(bar).toContainText("3 pedine");
  await master.keyboard.up("Shift");

  // They walk together, with the mouse and with the arrows.
  await master.mouse.move(...(await at(master, 6, 3)));
  await master.mouse.down();
  await master.mouse.move(...(await at(master, 6, 6)), { steps: 4 });
  await master.mouse.up();
  await expect
    .poll(async () => {
      const now = await pieces();
      return [1, 2, 3].map((n) => {
        const { x, y } = now["Lupo " + n].position!;
        return [x, y];
      });
    })
    .toEqual([
      [5, 6],
      [6, 6],
      [7, 6],
    ]);
  await expect(bar).toContainText("3 pedine");
  // The database knows before the page does: a key waits for the answer.
  await expect(button(master, "Mostra agli altri")).toBeEnabled();
  await master.keyboard.press("ArrowDown");
  await expect.poll(async () => (await pieces())["Lupo 3"].position!.y).toBe(7);

  // Hit points, conditions, sight.
  await bar.getByLabel("Punti ferita").fill("4");
  await bar.getByRole("button", { name: "Danno" }).click();
  await expect
    .poll(async () => {
      const now = await pieces();
      return [1, 2, 3].map((n) => now["Lupo " + n].hp);
    })
    .toEqual(["36", "36", "36"]);
  await button(master, "Condizioni").click();
  await button(master, "Prono").click();
  await expect(button(master, "Prono")).toHaveAttribute("aria-pressed", "true");
  await master.keyboard.press("Escape");
  expect((await pieces())["Lupo 2"].conditions[0].name).toBe("Prono");
  await button(master, "Cambia layer").click();
  await master.getByRole("menuitemcheckbox", { name: "Pedine" }).click();
  await expect(player.locator(".board-token.pack")).toContainText("3 pedine");
  await master.mouse.click(...(await at(master, 6, 7)), { button: "right" });
  await expect(master.getByRole("menu", { name: "3 pedine" })).toBeVisible();
  await master.keyboard.press("Escape");
  await master.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await master.locator(".board-token.pack").click();
  await master.getByRole("menuitem", { name: "Seleziona tutte" }).click();
  await expect(bar).toContainText("3 pedine");
  await button(master, "Lascia le pedine").click();

  // The breath of a wolf: the move, its cone on the map, who is inside.
  await master.mouse.click(...(await at(master, 5, 7)));
  await button(master, "Attacca…").click();
  await button(master, "Attacco ad area").click();
  await button(master, "Usa Soffio").click();
  await expect(button(master, "Cono")).toHaveAttribute("aria-pressed", "true");
  await master.mouse.click(...(await at(master, 4.5, 7.5)));
  await master.mouse.click(...(await at(master, 3.75, 10.5)));
  await button(master, /^Attacca chi è dentro \(\d\)$/).click();
  await button(master, "Tira contro Lira").click();
  const card = (page: Page) => page.locator(".area-result").first();
  await expect(card(player)).toContainText("Salvezza da tirare");
  await expect
    .poll(async () => (await pieces())["Lupo 1"].monster!.used)
    .toEqual({ Soffio: 1 });
  // The player rolls the save, the master gives the damage.
  await button(player, "Tira la salvezza di Lira").click();
  await expect(card(player)).toContainText(
    /\[\d+\] \+\d+ = \d+ · (Riuscito|Fallito)/,
  );
  await button(master, "Applica i danni (1)").click();
  await expect(card(player)).toContainText(/−\d+ PF/);
  const hurt = Number(/−(\d+) PF/.exec(await card(player).innerText())![1]);
  await expect
    .poll(async () => Number((await pieces()).Lira.hp))
    .toBe(24 - hurt);

  // A spell of a player on two creatures: the master rolls their saves.
  await button(player, "Area").click();
  await button(player, "Dimensioni e regole").click();
  const radius = player.getByRole("spinbutton", { name: "Raggio (ft)" });
  await radius.fill("10");
  await radius.press("Enter");
  await expect(radius).toHaveValue("10");
  await player.keyboard.press("Escape");
  await player.mouse.click(...(await at(player, 5.5, 7.5)));
  await button(player, /^Attacca chi è dentro \(3\)$/).click();
  await player
    .getByRole("group", { name: "Bersagli" })
    .getByText("Lupo 3")
    .click();
  await player.getByLabel("Nome", { exact: true }).fill("Palla di fuoco");
  await player.getByLabel("Danni", { exact: true }).fill("2d6 fuoco");
  await player.getByLabel("CD", { exact: true }).fill("12");
  await button(player, "Tira contro 2 bersagli").click();
  await expect(card(master)).toContainText("Lupo 1");
  await expect(card(master)).not.toContainText("Lupo 3");
  await button(master, "Tira le salvezze (2)").click();
  await expect(card(player)).toContainText(/Riuscito|Fallito/);
  // The bonus of a creature is not told.
  await expect(card(player)).not.toContainText("[");
  // The master has the last word on each target.
  const share = card(master).getByRole("button", { name: /^Danno a Lupo 1/ });
  while (!(await share.getAttribute("aria-label"))!.includes("nessuno"))
    await share.click();
  await button(master, "Applica i danni (2)").click();
  await expect(card(master)).toContainText("−0 PF");
  expect((await pieces())["Lupo 1"].hp).toBe("36");
  expect((await pieces())["Lupo 3"].hp).toBe("36");
  // An emanation fixed by a player follows the piece on both clients.
  await button(player, "Area").click();
  await button(player, "Emanazione").click();
  await player.mouse.click(...(await at(player, 4, 9)));
  await button(player, "Fissa sulla mappa").click();
  const source = (page: Page) =>
    page.locator(".drawn.fixed .area .excluded-origin");
  await expect(source(master)).toHaveAttribute("x", "4");
  await put(lira, 3, 9);
  await expect(source(master)).toHaveAttribute("x", "3");
  await expect(source(player)).toHaveAttribute("x", "3");
  expect(errors).toEqual([]);
});
