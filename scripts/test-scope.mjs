import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
export async function verifyScope({
  master,
  guest,
  owner,
  player,
  cid,
  call,
  expect,
}) {
  const rpc = (name, args, who = owner) =>
    call("rest/v1/rpc/" + name, { cid, ...args }, who.access_token);
  const [doc] = await rpc("read_journal", {}, player);
  await rpc("hide_journal", { doc: doc.id });
  await rpc("share_view", { recipient: player.user.id, version: 1, png: null });
  const journal = guest.waitForResponse((r) =>
    r.url().endsWith("/rpc/read_journal"),
  );
  const view = guest.waitForResponse((r) =>
    r.url().endsWith("/rpc/player_view"),
  );
  await guest.reload();
  for (const title of ["Diario e documenti", "Vista giocatore"]) {
    const summary = guest.getByText(title, { exact: true });
    if (!(await summary.evaluate((e) => e.parentElement.open)))
      await summary.click();
  }
  assert.deepEqual(await (await journal).json(), []);
  assert.ok(!(await (await view).json()));
  await expect(guest.getByAltText("Vista condivisa")).toHaveCount(0);
  await expect(guest.getByText("Segno", { exact: true })).toHaveCount(0);
  assert.match(cid, /^[a-f0-9-]{36}$/);
  execFileSync(
    "psql",
    [
      "-Xq",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only) values
 ('demo','1',2014,'old','Lume','Archivio',false),
 ('demo','1',2024,'new','Lume','Aggiornato',false),
 ('demo','1',2024,'hidden','Lume','Riservato al master',true);
 insert into ds_private.campaign_sources values('${cid}','demo','1',2024);`,
    ],
    {
      env: {
        ...process.env,
        PGHOST: "127.0.0.1",
        PGPORT: "54322",
        PGUSER: "postgres",
        PGDATABASE: "postgres",
        PGPASSWORD: "postgres",
      },
    },
  );
  for (const page of [master, guest]) {
    await page.getByText("Compendio", { exact: true }).click();
    await page.getByLabel("Cerca per nome").fill("Lume");
    await expect(page.getByText("Aggiornato", { exact: true })).toBeVisible();
    await expect(page.getByText("Archivio", { exact: true })).toHaveCount(0);
    await expect(
      page.getByText("Riservato al master", { exact: true }),
    ).toHaveCount(page === master ? 1 : 0);
  }
  const download = guest.waitForEvent("download");
  await guest.getByText(/Esporta risultati/).click();
  const stream = await (await download).createReadStream();
  let raw = "";
  for await (const part of stream) raw += part.toString();
  assert.deepEqual(
    JSON.parse(raw),
    await rpc("compendium", { query: "Lume" }, player),
  );
  const images = await master.evaluate(() =>
    ["#123456", "#abcdef"].map((color) => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 480;
      const ctx = c.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 640, 480);
      return c.toDataURL().split(",")[1];
    }),
  );
  await rpc("save_map", {
    heading: "Piano",
    license_note: "Fixture locale",
    png: images[0],
    player_png: images[1],
  });
  await master.getByText("Mappe private · master", { exact: true }).click();
  await master.getByText("Piano · originale").click();
  const svg = master.locator(".portal svg").first();
  await expect(svg).toBeVisible();
  await expect(master.getByText("Salva bozza")).toBeEnabled();
  const box = await svg.boundingBox();
  const click = async (x, y) =>
    svg.click({ position: { x: box.width * x, y: box.height * y } });
  await master.getByLabel(/Strumento/).selectOption("measure");
  await click(0.1, 0.1);
  await click(0.6, 0.1);
  await expect(master.getByText(/32.00 px per casella/)).toBeVisible();
  await master.getByLabel(/Strumento/).selectOption("wall");
  await click(0.2, 0.2);
  await click(0.7, 0.2);
  await master.getByText("Dividi a metà").click();
  await expect(svg.locator("line")).toHaveCount(2);
  await master.getByText("Unisci muro contiguo").click();
  await expect(svg.locator("line")).toHaveCount(1);
  await master.getByText("Annulla tratto").click();
  await expect(svg.locator("line")).toHaveCount(2);
  await master.getByText("Ripeti", { exact: true }).click();
  await expect(svg.locator("line")).toHaveCount(1);
  await master.getByText("Salva bozza").click();
  await expect(master.getByText(/Bozza salvata/)).toBeVisible();
  console.log(
    "Revoca dopo ricarica, export filtrato e modifica mappa verificati",
  );
}
