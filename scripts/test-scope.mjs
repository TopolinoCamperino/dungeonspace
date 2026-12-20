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
 ('XPHB','1',2014,'old','Lume','Archivio',false),
 ('XPHB','1',2024,'new','Lume','Aggiornato',false),
 ('XPHB','1',2024,'hidden','Lume','Riservato al master',true);
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
 select 'XPHB','1',2024,'bulk-'||n,'Indice sintetico','Fixture',false,'skill' from generate_series(1,1020) n;
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
 select 'XPHB','1',2024,k,'Prova '||k,'Fixture',false,k from unnest(array['class','race','background','feat','spell']) as t(k);
 insert into ds_private.campaign_sources values('${cid}','XPHB','1',2024);`,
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
    JSON.parse(raw).map(({ category, ...row }) => {
      assert.equal(category, "reference");
      return row;
    }),
    await rpc("compendium", { query: "Lume" }, player),
  );
  await guest.getByLabel("Cerca per nome").fill("Indice sintetico");
  await expect(guest.getByText("1020 voci · Pagina 1 di 41")).toBeVisible();
  await guest.getByLabel("Vai alla pagina").selectOption("41");
  await expect(guest.locator(".catalog li")).toHaveCount(20);
  const all = guest.waitForEvent("download");
  await guest.getByText(/Esporta risultati/).click();
  const exported = await (await all).createReadStream();
  const chunks = [];
  for await (const chunk of exported) chunks.push(chunk);
  const records = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.equal(records.length, 1020);
  assert.equal(new Set(records.map((r) => r.entry)).size, 1020);
  assert.ok(records.every((r) => r.category === "skill" && r.source === "XPHB"));
  console.log("Esportazione autenticata di 1020 voci verificata");
  await guest.getByText("Schede personaggio", { exact: true }).click();
  await guest.getByText("Esploratrice · v2").click();
  const slots = { Classe: "class", Specie: "race", Background: "background", Talento: "feat" };
  for (const [name, kind] of Object.entries(slots))
    await guest.getByRole("combobox", { name, exact: true }).selectOption({ label: "Prova " + kind });
  await guest.getByLabel("Cerca incantesimo").fill("prova spell");
  await guest.getByRole("checkbox", { name: "Prova spell" }).check();
  await guest.getByLabel("Motivo della modifica").fill("Origini e incantesimi 2024");
  await guest.getByRole("button", { name: "Salva scheda" }).click();
  await expect(guest.getByText("Esploratrice · v3")).toBeVisible();
  const [saved] = await rpc("sheets", {}, player);
  assert.deepEqual(saved.data.spellbook, { "1": { spell: "Prova spell" } });
  assert.equal(saved.data.fields["Incantesimi appresi"], "Prova spell");
  for (const kind of Object.values(slots))
    assert.equal(saved.data.origins[kind].label, "Prova " + kind);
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
  await master.getByText("Mappe private · master", { exact: true }).click();
  const form = master
    .locator("form")
    .filter({ has: master.locator('input[name="original"]') });
  const submit = form.getByRole("button", { name: "Salva mappa privata" });
  async function fillMap(original, title) {
    await form.locator('[name="title"]').fill(title);
    await form.locator('[name="rights"]').fill("Fixture locale");
    await form.locator('input[required][type="checkbox"]').check();
    await form
      .locator('[name="original"]')
      .setInputFiles({
        name: "dm.png",
        mimeType: "image/png",
        buffer: Buffer.from(original, "base64"),
      });
  }
  await fillMap(images[0], "Piano");
  await form
    .locator('[name="variant"]')
    .setInputFiles({
      name: "player.png",
      mimeType: "image/png",
      buffer: Buffer.from(images[1], "base64"),
    });
  await submit.click();
  await expect(master.getByText("Piano · originale")).toBeVisible();
  await fillMap(images[0], "Duplicato");
  await submit.click();
  await expect(
    master.getByText(/Questo originale è già presente/),
  ).toBeVisible();
  const large = await master.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 900;
    const ctx = c.getContext("2d");
    const frame = ctx.createImageData(c.width, c.height);
    let state = 123;
    for (let i = 0; i < frame.data.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      frame.data[i] = i % 4 === 3 ? 255 : state >>> 24;
    }
    ctx.putImageData(frame, 0, 0);
    return c.toDataURL().split(",")[1];
  });
  await fillMap(large, "Ridotta");
  await submit.click();
  await expect(master.getByText(/oltre il limite di 2 MiB/)).toBeVisible();
  await form.locator('[name="reduce"]').check();
  await submit.click();
  await expect(master.getByText("Ridotta · originale")).toBeVisible({
    timeout: 15000,
  });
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
