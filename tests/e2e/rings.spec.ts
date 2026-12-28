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

test("i PF sono un cerchio sulla pedina e il turno una fiammella", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const { cid, rpc } = base;
  const { dm, mara } = people;
  const errors: string[] = [];
  const read = async () =>
    (await rpc(dm, "read_board", { cid })) as {
      version: string;
      generation: number;
    };
  const { generation: scene } = await read();
  const lira = (await rpc(dm, "place_piece", {
    cid,
    scene_name: "Tavolo",
    model: "44000000-0000-0000-0000-000000000001",
    clone: false,
  })) as string;
  const make = async (name: string, copies: number, footprint: number) =>
    (await rpc(dm, "add_creatures", {
      cid,
      name,
      copies,
      hits: 20,
      footprint,
      sheet: { ac: 12 },
    })) as string[];
  const goblins = await make("Goblin", 4, 1);
  const [ogre] = await make("Ogre", 1, 2);
  const all = [lira, ...goblins, ogre];
  const cells = [
    [4, 7],
    [5, 7],
    [6, 7],
    [7, 7],
    [8, 7],
    [5, 9],
  ];
  for (const [i, piece] of all.entries()) {
    const [cx, cy] = cells[i];
    await rpc(dm, "board_place", { cid, scene, pieces: [piece], cx, cy });
    if (piece !== lira)
      await rpc(dm, "board_action", {
        cid,
        expected: (await read()).version,
        action: "share",
        piece,
      });
  }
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
  const hurt = (piece: string, points: number) =>
    rpc(dm, "group_points", {
      cid,
      sid,
      rid: crypto.randomUUID(),
      pieces: [piece],
      kind: "damage",
      points,
    });
  // Untouched, wounded, nearly gone, down.
  await hurt(goblins[1], 10);
  await hurt(goblins[2], 17);
  await hurt(goblins[3], 20);
  await hurt(ogre, 7);
  const combat = async (action: string, more: object = {}) =>
    rpc(dm, "board_combat", {
      cid,
      sid,
      expected: (await read()).version,
      action,
      piece: null,
      ...more,
    });
  for (const [i, piece] of all.entries())
    await combat("initiative", {
      piece,
      points: 20 - i,
      rid: crypto.randomUUID(),
    });
  await combat("start");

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
    await expect(page.locator(`[data-pawn="${ogre}"]`)).toBeVisible();
    return page;
  }
  const [master, player] = await Promise.all([open(dm), open(mara)]);
  const pawn = (page: Page, id: string) => page.locator(`[data-pawn="${id}"]`);
  /** How much of the ring is left, from 0 to 1. */
  const left = (page: Page, id: string) =>
    pawn(page, id)
      .locator(".pawn-health:not(.guessed) .left")
      .evaluate((ring) =>
        parseFloat((ring as SVGElement).style.strokeDasharray),
      );

  expect(await left(master, goblins[0])).toBe(1);
  expect(await left(master, goblins[1])).toBe(0.5);
  expect(await left(master, goblins[2])).toBeCloseTo(0.15);
  expect(await left(master, goblins[3])).toBe(0);
  expect(await left(master, ogre)).toBeCloseTo(0.65);
  await expect(pawn(master, goblins[2]).locator(".dying")).toHaveCount(1);

  // A player measures only one's own: of the others, whole or wounded.
  expect(await left(player, lira)).toBe(1);
  await expect(player.locator(".pawn-health:not(.guessed)")).toHaveCount(1);
  await expect(pawn(player, goblins[0]).locator(".guessed.fine")).toHaveCount(
    1,
  );
  for (const id of [goblins[1], goblins[2]])
    await expect(pawn(player, id).locator(".guessed.bloodied")).toHaveCount(1);

  // One flame, which passes on with the turn.
  for (const page of [master, player]) {
    await expect(page.locator(".turn-mark")).toHaveCount(1);
    await expect(pawn(page, lira).locator(".turn-mark")).toHaveCount(1);
  }
  // SHOT1
  await hurt(goblins[0], 5);
  await expect.poll(() => left(master, goblins[0])).toBe(0.75);
  await combat("next");
  await expect(pawn(player, goblins[0]).locator(".turn-mark")).toHaveCount(1);
  await expect(player.locator(".turn-mark")).toHaveCount(1);
  // SHOT2
  expect(errors).toEqual([]);
});
