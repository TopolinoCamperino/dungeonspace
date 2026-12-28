import { expect, test } from "@playwright/test";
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

for (const size of [2, 3])
  test(`una pedina di ${size} caselle per lato si sposta anche di una sola`, async ({
    browser,
  }) => {
    test.setTimeout(60000);
    const { cid, rpc } = base;
    const { dm } = people;
    type Board = {
      generation: number;
      tokens: { id: string; position: { x: number; y: number } | null }[];
    };
    const read = async () => (await rpc(dm, "read_board", { cid })) as Board;
    const [piece] = (await rpc(dm, "add_creatures", {
      cid,
      name: "Gigante " + size,
      copies: 1,
      hits: 50,
      footprint: size,
      sheet: { kin: "55000000-0000-0000-0000-000000000003", ac: 12 },
    })) as string[];
    const { generation: scene } = await read();
    await rpc(dm, "board_place", {
      cid,
      scene,
      pieces: [piece],
      cx: 3,
      cy: size === 2 ? 2 : 8,
    });
    const place = async () => {
      const { x, y } = (await read()).tokens.find(
        (t) => t.id === piece,
      )!.position!;
      return [x, y];
    };
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await base.sit(context, dm);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto("/access");
    const pawn = page.locator(`[data-pawn="${piece}"]`);
    await expect(pawn).toBeVisible();
    const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
    /** A point of the map, in squares. */
    const at = (x: number, y: number) =>
      [box.x + (box.width * x) / 20, box.y + (box.height * y) / 15] as const;
    /** The page has drawn the last place, and takes another move. */
    async function settled([x, y]: number[]) {
      await expect.poll(place).toEqual([x, y]);
      await expect
        .poll(() =>
          pawn.evaluate((node) => (node as SVGElement).style.transform),
        )
        .toContain(
          `translate(${(x + size / 2) * 40}px, ${(y + size / 2) * 40}px)`,
        );
      await expect(
        page.getByRole("button", { name: "Mostra agli altri", exact: true }),
      ).toBeEnabled();
    }

    // From any of its squares, a pull of one square is a step of one square.
    const far = size - 0.2;
    for (const [grabX, grabY, dx, dy] of [
      [far, far, 1, 0],
      [0.2, 0.2, -1, 0],
      [far, 0.2, 0, 1],
      [0.2, far, 0, -1],
      [size / 2, size / 2, 1, 1],
    ]) {
      const [x, y] = await place();
      await page.mouse.move(...at(x + grabX, y + grabY));
      await page.mouse.down();
      await page.mouse.move(...at(x + grabX + dx, y + grabY + dy), {
        steps: 5,
      });
      await expect(page.locator(".trail-steps")).toContainText("1 casella");
      await page.mouse.up();
      await settled([x + dx, y + dy]);
    }

    // A press anywhere on a square beside it does the same.
    for (const [pressX, pressY, dx, dy] of [
      [size + 0.9, 0.5, 1, 0],
      [-0.9, 0.5, -1, 0],
      [0.5, size + 0.9, 0, 1],
      [0.5, -0.9, 0, -1],
      [size + 0.9, -0.9, 1, -1],
    ]) {
      const [x, y] = await place();
      await page.mouse.move(...at(x + pressX, y + pressY));
      await expect(page.locator(".trail-steps")).toContainText("1 casella");
      await page.mouse.click(...at(x + pressX, y + pressY));
      await settled([x + dx, y + dy]);
    }
    await context.close();
  });
