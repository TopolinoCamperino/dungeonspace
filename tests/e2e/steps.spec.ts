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

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("il master annulla, ripete e trascina l’ordine dei turni", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  const errors: string[] = [];
  type Board = {
    version: string;
    generation: number;
    combat?: { current: string; order: { id: string }[] };
    tokens: { id: string; label: string; hp: string; position: object }[];
  };
  const read = async () => (await rpc(dm, "read_board", { cid })) as Board;
  const { generation: scene } = await read();
  const lira = (await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  })) as string;
  const goblins = (await rpc(dm, "add_creatures", {
    cid,
    name: "Goblin",
    copies: 2,
    hits: 12,
    footprint: 1,
    sheet: { kin: "55000000-0000-0000-0000-000000000003", ac: 12 },
  })) as string[];
  for (const [i, piece] of [lira, ...goblins].entries())
    await rpc(dm, "board_place", {
      cid,
      scene,
      pieces: [piece],
      cx: 3 + i,
      cy: 3,
    });
  const sid = (await rpc(dm, "schedule_session", {
    cid,
    starts_at: new Date().toISOString(),
    tz: "Europe/Rome",
    meeting: "",
    memo: "",
  })) as string;
  await rpc(dm, "change_session", {
    cid,
    sid,
    previous: "planned",
    destination: "active",
  });
  const combat = async (action: string, more: object = {}) =>
    rpc(dm, "board_combat", {
      cid,
      sid,
      expected: (await read()).version,
      action,
      piece: null,
      ...more,
    });
  for (const [i, piece] of [lira, ...goblins].entries())
    await combat("initiative", {
      piece,
      points: 20 - i,
      rid: crypto.randomUUID(),
    });
  await combat("start");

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
    await expect(
      page.locator(".board-token").filter({ hasText: "Lira" }),
    ).toBeVisible();
    return page;
  }
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  const hits = async (label: string) =>
    (await read()).tokens.find((t) => t.label === label)?.hp;
  const names = { [lira]: "L", [goblins[0]]: "1", [goblins[1]]: "2" };
  const order = async () =>
    (await read()).combat?.order.map((row) => names[row.id]).join("");
  const undo = button(master, "Annulla l’ultima azione");
  const token = (page: Page, name: string) =>
    page.locator(".board-token").filter({ hasText: name });

  // Damage, back with the button, again with the keys.
  await token(master, "Goblin 1").click();
  await master.locator(".piece-card").getByLabel("Punti ferita").fill("5");
  await button(master, "Danno").click();
  await expect(undo).toHaveAttribute("data-tip", /punti ferita di Goblin 1/);
  await expect.poll(() => hits("Goblin 1")).toBe("7");
  await undo.click();
  await expect(master.getByRole("alert")).toHaveText(
    "Annullato: punti ferita di Goblin 1.",
  );
  expect(await hits("Goblin 1")).toBe("12");
  await expect(button(master, "Ripeti l’azione annullata")).toBeEnabled();
  await master.locator("body").press("Control+y");
  await expect.poll(() => hits("Goblin 1")).toBe("7");
  await expect(undo).toBeEnabled();
  // While one writes the keys belong to the text.
  await master.getByLabel("Messaggio o tiro").press("Control+z");
  await expect(button(master, "Ripeti l’azione annullata")).toHaveCount(0);
  await master
    .locator(".piece-card")
    .getByLabel("Punti ferita")
    .press("Control+z");
  await expect.poll(() => hits("Goblin 1")).toBe("12");

  // The first goes last, and goes on acting.
  await expect(undo).toBeEnabled();
  const from = (await token(master, "Lira").boundingBox())!;
  const last = (await token(master, "Goblin 2").boundingBox())!;
  await master.mouse.move(from.x + 30, from.y + 20);
  await master.mouse.down();
  await master.mouse.move(last.x + last.width - 6, last.y + 20, { steps: 5 });
  await expect(token(master, "Goblin 2")).toHaveAttribute("data-gap", "after");
  await master.mouse.up();
  await expect.poll(order).toBe("12L");
  expect((await read()).combat?.current).toBe(lira);
  await expect(token(player, "Lira")).toHaveAttribute("aria-current", "step");
  await expect(player.locator(".board-token").last()).toContainText("Lira");
  await expect(undo).toHaveAttribute("data-tip", /ordine dei turni/);
  await expect(undo).toBeEnabled();

  // With the keys, keeping the focus on the piece.
  await token(master, "Lira").focus();
  await master.keyboard.press("Shift+ArrowLeft");
  await expect.poll(order).toBe("1L2");
  await expect(token(master, "Lira")).toBeFocused();
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect.poll(order).toBe("12L");

  // The turn goes back too.
  await expect(undo).toBeEnabled();
  await button(master, "Turno successivo").click();
  await expect
    .poll(async () => (await read()).combat?.current)
    .toBe(goblins[0]);
  await expect(undo).toHaveAttribute("data-tip", /cambio di turno/);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect.poll(async () => (await read()).combat?.current).toBe(lira);

  // On a phone the menu of the piece moves it. Players have none of this.
  const phone = await open(dm, true);
  await expect(button(phone, "Annulla l’ultima azione")).toBeInViewport({
    ratio: 1,
  });
  await expect(button(phone, "Ripeti l’azione annullata")).toBeInViewport({
    ratio: 1,
  });
  await token(phone, "Goblin 2").click({ button: "right" });
  await phone.getByRole("menuitem", { name: "Gestisci" }).click();
  await phone.getByRole("menuitem", { name: "Posticipa nell’ordine" }).click();
  await expect.poll(order).toBe("1L2");
  await expect(button(player, "Annulla l’ultima azione")).toHaveCount(0);
  await player.locator("body").press("Control+z");
  expect(await order()).toBe("1L2");
  expect(errors).toEqual([]);
});
