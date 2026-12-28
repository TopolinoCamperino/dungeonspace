import { expect, test } from "@playwright/test";
import {
  openDatabase,
  people,
  png,
  type TableDatabase,
} from "../support/table-database";
import { dungeon } from "../support/dungeon";

let base: TableDatabase;
test.beforeAll(async () => {
  test.setTimeout(60000);
  base = await openDatabase();
});
test.afterAll(() => base?.close());

test("il master fa proporre i muri, li corregge e li salva", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const { cid, rpc, db, bucket } = base,
    { dm } = people;
  const map = dungeon();
  const mid = (await rpc(dm, "add_campaign_map", {
    cid,
    heading: "Due stanze",
    license_note: "Immagine di prova",
    image: {
      x: 0,
      y: 0,
      w: map.width,
      h: map.height,
      width: map.width,
      height: map.height,
    },
    step: map.step,
    variant: false,
  })) as string;
  for (const part of ["dm", "thumb"])
    bucket.set(
      ["campaign", cid, mid, part].join("/"),
      png(
        map.width,
        map.height,
        2,
        (i) => map.data[Math.floor(i / 3) * 4 + (i % 3)],
      ),
    );
  await rpc(dm, "finish_campaign_map", { cid, mid });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await base.sit(context, dm);
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Mappe", { exact: true }).click();
  await page.getByRole("button", { name: "Le tue" }).click();
  await page.getByRole("button", { name: "Prepara Due stanze" }).click();
  const drawing = page.getByLabel("Griglia di modifica della mappa");
  const lines = drawing.locator("line");
  const box = page.getByRole("region", { name: "Proponi i muri" });
  const button = (name: string) => box.getByRole("button", { name });
  const click = async (x: number, y: number) => {
    const { width, height } = (await drawing.boundingBox())!;
    await drawing.click({
      position: { x: (width * x) / 16, y: (height * y) / 10 },
    });
  };

  // A search can be left half way.
  await button("Proponi i muri").click();
  await button("Interrompi").click();
  await button("Proponi i muri").click();
  await expect(box.getByRole("status")).toContainText("e 1 porta.", {
    timeout: 60000,
  });
  // Nothing is on the map until the master wants it there.
  await expect(lines).toHaveCount(0);
  await button("Usa la proposta").click();
  const proposed = await lines.count();
  expect(proposed).toBeGreaterThan(8);

  // The right wall of the second room is not wanted: it goes with its zone.
  await page
    .getByRole("combobox", { name: /^Strumento/ })
    .selectOption({ label: "Cancella una zona" });
  await click(13.5, 3.5);
  await click(14.5, 6.5);
  await expect(page.getByText(/Tratti cancellati: \d+/)).toBeVisible();
  const kept = await lines.count();
  expect(kept).toBeLessThan(proposed);
  await page.getByRole("button", { name: "Annulla tratto" }).click();
  await expect(lines).toHaveCount(proposed);
  await page.getByRole("button", { name: "Ripeti" }).click();
  await expect(lines).toHaveCount(kept);
  await page.getByRole("button", { name: "Salva bozza" }).click();
  await expect(page.getByText("Bozza salvata · v2")).toBeVisible();

  // The proposal stays beside the draft as corrected.
  await expect
    .poll(async () => {
      const { rows } = await db.query(
        `select w.revision,w.step::int as step,w.clicks,jsonb_array_length(w.edges) as proposed,jsonb_array_length(p.data->'edges') as kept
         from ds_private.wall_proposals w join ds_private.plans p using(map_id,revision) where map_id=$1`,
        [mid],
      );
      return rows;
    })
    .toEqual([{ revision: 2, step: map.step, clicks: [], proposed, kept }]);

  // Coloured walls: a click on the map tells the colour.
  await button("I muri sono colorati").click();
  await expect(button("Cerca questo colore")).toBeDisabled();
  await click(4, 2);
  await expect(box.getByRole("status")).toContainText("Scelti: 1");
  await expect(lines).toHaveCount(kept);
  await button("Cerca questo colore").click();
  await expect(button("Aggiungi ai tratti")).toBeVisible({ timeout: 60000 });
  await button("Sostituisci i tratti").click();
  await expect.poll(() => lines.count()).toBeGreaterThan(8);
  await context.close();
});
