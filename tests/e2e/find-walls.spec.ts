import { expect, test } from "@playwright/test";
import {
  openDatabase,
  people,
  type TableDatabase,
} from "../support/table-database";
import { dungeon } from "../support/dungeon";
import { edit, upload } from "../support/map-editor";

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
  const { dm } = people;
  const map = dungeon();
  const mid = await upload(base, dm, "Due stanze", map);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await base.sit(context, dm);
  await context.addInitScript(() => sessionStorage.clear());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const { box, button, click, drag, walls, offered } = await edit(
    page,
    "Due stanze",
  );

  // A search can be left half way.
  await button("Automatismi").click();
  await button("Trova i muri di tutta la mappa").click();
  await button("Interrompi").click();
  await expect(box.getByText("Cerco muri e porte")).toHaveCount(0);
  await button("Trova i muri di tutta la mappa").click();
  await expect(button("Usa la proposta")).toBeVisible({ timeout: 60000 });
  // Nothing is on the map until the master wants it there.
  expect(await walls()).toBe(0);
  const all = (await offered())!;
  expect(all).toBeGreaterThan(8);
  // One is not wanted.
  await click(4, 2);
  await expect.poll(offered).toBe(all - 1);
  await button("Usa la proposta").click();
  await expect.poll(walls).toBeGreaterThan(8);
  const taken = await walls();

  // The right wall of the second room goes too: a frame, then Delete.
  await drag([13.5, 2.5], [14.5, 7.5]);
  await page.keyboard.press("Delete");
  await expect.poll(walls).toBeLessThan(taken);
  const kept = await walls();
  await button("Annulla").click();
  await expect.poll(walls).toBe(taken);
  await button("Ripeti").click();
  await expect.poll(walls).toBe(kept);
  await button("Salva ora").click();
  await expect(box.getByText("Bozza salvata · v2")).toBeVisible();

  // The proposal stays beside the draft as corrected.
  await expect
    .poll(async () => {
      const { rows } = await base.db.query(
        `select w.revision,w.step::int as step,w.clicks,jsonb_array_length(w.edges)>=$2 as proposed,jsonb_array_length(p.data->'edges') as kept
         from ds_private.wall_proposals w join ds_private.plans p using(map_id,revision) where map_id=$1`,
        [mid, all],
      );
      return rows;
    })
    .toEqual([
      { revision: 2, step: map.step, clicks: [], proposed: true, kept },
    ]);

  // Coloured walls: a click on the map tells the colour.
  await button("Automatismi").click();
  await button("I muri sono colorati").click();
  await expect(button("Cerca questo colore")).toBeDisabled();
  await click(4, 2);
  await expect(box.getByText("Scelti: 1")).toBeVisible();
  expect(await walls()).toBe(kept);
  await button("Cerca questo colore").click();
  // Only what is missing is proposed: what was taken away comes back.
  await expect(button("Usa la proposta")).toBeVisible({ timeout: 60000 });
  await button("Usa la proposta").click();
  await expect.poll(walls).toBeGreaterThan(kept);
  await context.close();
});
