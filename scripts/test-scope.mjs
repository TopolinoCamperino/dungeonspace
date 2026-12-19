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
  await master.getByText("Mappe private · master", { exact: true }).click();
  const form = master
    .locator("form")
    .filter({ has: master.locator('input[name="original"]') });
  const submit = form.getByRole("button", { name: "Salva mappa privata" });
  async function fillMap(original, title) {
    await form.locator('[name="title"]').fill(title);
    await form.locator('[name="rights"]').fill("Fixture locale");
    await form.locator('input[required][type="checkbox"]').check();
    await form.locator('[name="original"]').setInputFiles({
      name: "dm.png",
      mimeType: "image/png",
      buffer: Buffer.from(original, "base64"),
    });
  }
  await fillMap(images[0], "Piano");
  await form.locator('[name="variant"]').setInputFiles({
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
  master.once("dialog", (d) => d.accept());
  await master.getByRole("button", { name: "Pubblica revisione" }).click();
  await expect(master.getByText(/Revisione pubblicata/)).toBeVisible();
  const [{ generation }] = await rpc("scene_version", {});
  const model = (await rpc("sheets", {}, player)).find(
    (s) => s.data.fields.Nome === "Esploratrice",
  );
  await rpc("place_piece", { scene_name: "Navata", model: model.sheet_id });
  await rpc("share_board", {
    recipient: player.user.id,
    version: generation,
    png: images[1],
    visible_zones: Array.from({ length: 64 }, (_, i) => i),
  });
  for (const page of [master, guest])
    await page.getByRole("button", { name: "Mappa di campagna" }).click();
  await master.getByRole("button", { name: /Esploratrice.*Navata/ }).click();
  await master.getByLabel("Colonna").fill("3");
  await master.getByLabel("Riga", { exact: true }).fill("5");
  await master.getByRole("button", { name: "Colloca pedina" }).click();
  const hero = (page) =>
    page.locator(".board-token").filter({ hasText: "Esploratrice" });
  await expect(hero(guest)).toContainText("3 · 5", { timeout: 12000 });
  await hero(guest).click();
  await guest.getByRole("button", { name: "Destra" }).click();
  await expect(hero(master)).toContainText("4 · 5", { timeout: 12000 });
  await guest.reload();
  await expect(hero(guest)).toContainText("4 · 5");
  const sid = await rpc("schedule_session", {
    starts_at: new Date().toISOString(),
    tz: "UTC",
    meeting: "",
    memo: "",
  });
  const change = (previous, destination, recap = null) =>
    rpc("change_session", { sid, previous, destination, recap });
  await change("planned", "active");
  const rival = (await rpc("pieces", {})).find((p) => p.label === "Prova");
  const board = () => rpc("read_board", {});
  await rpc("board_action", {
    expected: (await board()).version,
    action: "move",
    piece: rival.id,
    cx: 6,
    cy: 5,
  });
  await rpc("board_combat", {
    expected: (await board()).version,
    action: "initiative",
    piece: rival.id,
    sid,
    points: 8,
    rid: crypto.randomUUID(),
  });
  await expect(
    master.getByRole("button", { name: "Inizia scontro" }),
  ).toBeVisible({ timeout: 12000 });
  await expect(
    master.locator(".board-token").filter({ hasText: "Prova" }),
  ).toContainText("7 · 6", { timeout: 12000 });
  const apply = async (kind, points) => {
    await master.getByLabel("Azione su Esploratrice").selectOption(kind);
    await master.getByLabel("Valore", { exact: true }).fill(String(points));
    await master
      .getByRole("button", { name: "Applica a Esploratrice" })
      .click();
  };
  await apply("initiative", 17);
  await master.getByRole("button", { name: "Inizia scontro" }).click();
  await expect(guest.getByText("Turno di Esploratrice")).toBeVisible({
    timeout: 12000,
  });
  await apply("damage", 2);
  const hp = Number(model.data.fields.PF) - 2 + " PF";
  await expect(hero(guest)).toContainText(hp, { timeout: 12000 });
  const next = master.getByRole("button", { name: "Turno successivo" });
  await next.click();
  await expect(guest.getByText("Turno di Prova")).toBeVisible({
    timeout: 12000,
  });
  await change("active", "paused");
  await expect(master.getByText("Sessione in pausa")).toBeVisible({
    timeout: 12000,
  });
  await change("paused", "active");
  await next.click({ timeout: 12000 });
  await expect(master.getByText("Round 2")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("Round 2")).toBeVisible();
  await expect(hero(guest)).toContainText(hp);
  await change("active", "closed", "Round completato");
  await rpc("share_view", {
    recipient: player.user.id,
    version: generation,
    png: null,
  });
  await expect(guest.getByLabel("Mappa tattica")).toHaveCount(0, {
    timeout: 12000,
  });
  for (const page of [master, guest])
    await page.getByRole("button", { name: "Campagne", exact: true }).click();
  console.log(
    "Revoca dopo ricarica, export filtrato e modifica mappa verificati",
  );
}
