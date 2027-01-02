import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { books } from "./books-worker.mjs";
export async function verifyScope({
  master,
  guest,
  other,
  second,
  open,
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
  await guest.reload();
  const summary = guest.getByText("Diario e documenti", { exact: true });
  if (!(await summary.evaluate((e) => e.parentElement.open)))
    await summary.click();
  assert.deepEqual(await (await journal).json(), []);
  assert.ok(!(await rpc("player_view", {}, player)));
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
 select 'XPHB','1',2024,k,case when k='feat' then 'Alert' when k='background' then 'Soldier' else 'Prova '||k end,'Fixture',false,k from unnest(array['class','race','background','feat','spell']) as t(k);
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
 values ('XPHB','1',2024,'feat-4','Great Weapon Master','Fixture',false,'feat');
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
    await page.locator("#catalogo > summary").click();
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
  await guest.getByRole("button",{name:"Modifica Esploratrice"}).click();
  const slots = { Classe: "class", Specie: "race", Background: "background", Talento: "feat" };
  const fixture = (kind) => kind === "feat" ? "Alert" : kind === "background" ? "Soldier" : "Prova " + kind;
  for (const [name, kind] of Object.entries(slots)) {
    const menu = guest.getByRole("combobox", { name, exact: true });
    await menu.selectOption({ label: fixture(kind) });
    if (kind === "feat")
      await expect(menu.locator("option").filter({ hasText: "Great Weapon Master" })).toHaveCount(0);
  }
  await guest.getByLabel("Cerca incantesimo").fill("prova spell");
  await guest.getByRole("checkbox", { name: "Prova spell" }).check();
  await guest.getByLabel("Motivo della modifica").fill("Origini e incantesimi 2024");
  await guest.getByRole("button", { name: "Salva scheda" }).click();
  await expect(guest.getByRole("button", { name: "Esploratrice", exact: true })).toBeVisible();
  const [saved] = await rpc("sheets", {}, player);
  assert.deepEqual(saved.data.spellbook, { "1": { spell: "Prova spell" } });
  assert.equal(saved.data.fields["Incantesimi appresi"], "Prova spell");
  for (const kind of Object.values(slots))
    assert.equal(saved.data.origins[kind].label, fixture(kind));
  const images = await master.evaluate(() =>
    ["#123456", "#abcdef", "#000000"].map((color, i) => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 480;
      const ctx = c.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 640, 480);
      if (i === 2) {
        ctx.fillStyle = "#abcdef";
        ctx.fillRect(80, 120, 160, 60);
      }
      return c.toDataURL().split(",")[1];
    }),
  );
  // The real worker and the real database, with a bucket in memory.
  const files = new Map();
  const worker = books(
    { url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_PUBLISHABLE_KEY, ids: [] },
  );
  const BOOKS = {
    get: async (name) => {
      const file = files.get(name);
      return file ? { ...file, arrayBuffer: async () => file.body } : null;
    },
    put: async (name, body, options) => void files.set(name, { body, ...options }),
    delete: async (names) => names.forEach((name) => files.delete(name)),
  };
  const bucket = async (route) => {
    const request = route.request();
    const answer = await worker.fetch(
      new Request(request.url(), {
        method: request.method(),
        headers: { Authorization: await request.headerValue("authorization") },
        body: request.postDataBuffer() ?? undefined,
      }),
      { BOOKS },
    );
    await route.fulfill({
      status: answer.status,
      headers: Object.fromEntries(answer.headers),
      body: Buffer.from(await answer.arrayBuffer()),
    });
  };
  for (const page of [master, guest, other])
    await page.route("**/campaign-maps/**", bucket);
  await master.getByRole("button", { name: "Le mie campagne" }).click();
  await master.getByRole("tab", { name: "Mappe" }).click();
  await master.getByRole("button", { name: "Le tue", exact: true }).click();
  // There is a map already: the form waits under its title.
  await expect(master.locator(".library-maps .map-cards li").first()).toBeVisible();
  await master.locator("summary").getByText("Carica una mappa", { exact: true }).click();
  const form = master
    .locator("form")
    .filter({ has: master.locator('input[name="original"]') });
  for (const [i, name] of ["original", "variant"].entries())
    await form.locator('[name="' + name + '"]').setInputFiles({
      name: "Piano 20x15.png",
      mimeType: "image/png",
      buffer: Buffer.from(images[i], "base64"),
    });
  await form.locator('[name="title"]').fill("Piano");
  await form.locator('input[required][type="checkbox"]').check();
  await form.getByRole("button", { name: "Carica la mappa" }).click();
  await master.setViewportSize({ width: 1440, height: 1160 });
  const editor = master.getByRole("dialog", { name: "Editor di Piano" });
  const canvas = editor.getByLabel("Mappa di Piano");
  await expect(canvas).toBeVisible();
  await expect(editor.locator("[data-magnet]")).toBeAttached();
  const button = (name) => editor.getByRole("button", { name, exact: true });
  // Points in squares: the whole map stays inside the canvas.
  const at = async (x, y) => {
    const box = await canvas.boundingBox();
    const side = Math.min(box.width / 20, box.height / 15) * 0.97;
    return [
      box.x + box.width / 2 + (x - 10) * side,
      box.y + box.height / 2 + (y - 7.5) * side,
    ];
  };
  const walls = (count) =>
    expect(editor.locator("[data-walls]")).toHaveAttribute(
      "data-walls",
      String(count),
    );
  await button("Griglia").click();
  await expect(editor.getByLabel("Caselle in larghezza")).toHaveValue("20");
  await button("Griglia").click();
  await button("Muro a punti").click();
  await master.mouse.click(...(await at(4, 3)));
  await master.mouse.click(...(await at(14, 3)));
  await master.keyboard.press("Enter");
  await walls(1);
  await button("Annulla").click();
  await walls(0);
  await button("Ripeti").click();
  await walls(1);
  // A second wall, that becomes a door from the menu of the right button.
  await master.mouse.click(...(await at(4, 4)));
  await master.mouse.click(...(await at(4, 6)));
  await master.keyboard.press("Enter");
  await walls(2);
  await master.mouse.click(...(await at(4, 5)), { button: "right" });
  await master
    .getByRole("menuitemcheckbox", { name: "Porta", exact: true })
    .click();
  await master.keyboard.press("Escape");
  await button("Salva ora").click();
  await expect(editor.getByText(/Bozza salvata/)).toBeVisible();
  assert.deepEqual([...files.keys()].map((name) => name.split("/").pop()).sort(), ["dm", "player", "thumb"]);
  const [stored] = await rpc("library_maps", {});
  for (const who of [player, second])
    assert.equal(
      await rpc("campaign_map_access", { cid: owner.user.id, mid: stored.id, part: "dm" }, who),
      false,
    );
  await button("Fatto: usala nelle campagne").click();
  await expect(editor).toHaveCount(0);
  // The map is of the account: the campaign finds it ready.
  await master.getByRole("tab", { name: "Campagne" }).click();
  await master.locator(".adventures button").first().click();
  await master.locator("summary").getByText("Mappe", { exact: true }).click();
  await master
    .getByRole("button", { name: "Porta al tavolo Piano", exact: true })
    .click();
  await expect(
    master.locator(".map-cards li").filter({ hasText: "Piano" }),
  ).toContainText("Al tavolo ora");
  const [{ generation }] = await rpc("scene_version", {});
  const model = (await rpc("sheets", {}, player)).find(
    (s) => s.data.fields.Nome === "Esploratrice",
  );
  const heroId = await rpc("place_piece", {
    scene_name: "Navata",
    model: model.sheet_id,
  });
  async function addPiece(name, assignee) {
    const sheet = crypto.randomUUID();
    await rpc("save_sheet", {
      sid: sheet,
      expected: 0,
      assignee: assignee.user.id,
      payload: { formula: "manual-v1", fields: { Nome: name, PF: "12" } },
      motive: "Prova di gruppo",
    });
    return rpc("place_piece", { scene_name: "Navata", model: sheet });
  }
  const scout = await addPiece("Vedetta", second);
  const enemy = await addPiece("Custode", owner);
  // The master decides what is discovered: the second player knows less.
  const reveal = (who, spots, shown) =>
    rpc("reveal", { scene: generation, who, spots, shown });
  await rpc("set_sight", { scene: generation, squares: 0 });
  await reveal(null, null, true);
  await reveal(second.user.id, null, false);
  await reveal(
    second.user.id,
    [3, 4, 5].flatMap((y) => [2, 3, 4, 5, 6].map((x) => y * 20 + x)),
    true,
  );
  const enter = (page) =>
    page.getByRole("button", { name: "Vai al tavolo" }).click();
  for (const page of [master, guest, other]) await enter(page);
  const row = (page, name) =>
    page.locator(".board-token").filter({ hasText: name });
  // The arrows move the piece that one has chosen.
  const step = async (page, name, arrow) => {
    await row(page, name).click();
    await expect(page.getByLabel("Pedina " + name)).toBeVisible();
    await row(page, name).press(arrow);
  };
  // A piece that is not on the scene waits at the end of the row.
  await master.getByRole("button", { name: /da collocare/ }).click();
  await master.getByRole("menuitem", { name: "Esploratrice" }).click();
  await master.getByRole("button", { name: "Annulla", exact: true }).click();
  await master.getByRole("button", { name: "Casella precisa" }).click();
  await master.getByLabel("Colonna").fill("3");
  await master.getByLabel("Riga", { exact: true }).fill("5");
  await master.getByRole("button", { name: "Colloca pedina" }).click();
  const hero = (page) => row(page, "Esploratrice");
  await expect(hero(guest)).toContainText("3 · 5", { timeout: 12000 });
  // Cut by the page of the master, given in part by the bucket.
  await expect(guest.locator(".board-scroll image")).toHaveAttribute(
    "href",
    /^blob:/,
    { timeout: 20000 },
  );
  assert.ok([...files.keys()].some((name) => name.endsWith("/tiles")));
  await step(guest, "Esploratrice", "ArrowRight");
  await expect(hero(master)).toContainText("4 · 5", { timeout: 12000 });
  await guest.reload();
  await expect(hero(guest)).toContainText("4 · 5");
  // A client without network catches up by itself, and its commands still count.
  await guest.context().setOffline(true);
  await expect(guest.getByText("Vista non disponibile")).toBeVisible();
  await step(master, "Esploratrice", "ArrowLeft");
  await expect(hero(master)).toContainText("3 · 5", { timeout: 12000 });
  await guest.context().setOffline(false);
  await expect(hero(guest)).toContainText("3 · 5", { timeout: 12000 });
  await step(guest, "Esploratrice", "ArrowRight");
  await expect(hero(master)).toContainText("4 · 5", { timeout: 12000 });
  console.log("Ripresa della mappa dopo rete assente verificata");
  const sid = await rpc("schedule_session", {
    starts_at: new Date().toISOString(),
    tz: "UTC",
    meeting: "",
    memo: "",
  });
  const change = (previous, destination, recap = null) =>
    rpc("change_session", { sid, previous, destination, recap });
  await change("planned", "active");
  const board = (who = owner) => rpc("read_board", {}, who);
  const action = async (piece, action, coords = {}) =>
    rpc("board_action", {
      expected: (await board()).version,
      action,
      piece,
      ...coords,
    });
  await action(scout, "move", { cx: 6, cy: 5 });
  await action(enemy, "move", { cx: 7, cy: 5 });
  await action(enemy, "share");
  assert.ok((await board(player)).tokens.some((t) => t.id === enemy));
  const known = (await board(second)).tokens.map((t) => t.id);
  assert.ok(known.includes(scout) && !known.includes(enemy));
  await action(enemy, "share");
  for (const piece of [scout, heroId]) {
    const { tokens } = await board();
    if (!tokens.find((t) => t.id === piece).position.shared)
      await action(piece, "share");
  }
  for (const [piece, points] of [
    [scout, 8],
    [enemy, 4],
    [heroId, 17],
  ])
    await rpc("board_combat", {
      expected: (await board()).version,
      action: "initiative",
      piece,
      sid,
      points,
      rid: crypto.randomUUID(),
    });
  const wait = { timeout: 12000 };
  const scoutRow = (page) => row(page, "Vedetta");
  await expect(
    master.getByRole("button", { name: "Inizia scontro" }),
  ).toBeVisible({ timeout: 12000 });
  await expect(scoutRow(master)).toContainText("7 · 6", wait);
  // The last roll changes the table again: an earlier click is refused.
  await expect(hero(master).locator("strong")).toHaveText("17", wait);
  await expect(
    master.getByRole("button", { name: "Inizia scontro" }),
  ).toBeEnabled(wait);
  await master.getByRole("button", { name: "Inizia scontro" }).click();
  await expect(guest.getByText("Turno di Esploratrice")).toBeVisible({
    timeout: 12000,
  });
  await expect(other.getByText("Turno di Esploratrice")).toBeVisible(wait);
  await expect(scoutRow(other)).toContainText("12 PF");
  await expect(hero(other)).not.toContainText("PF");
  await expect(scoutRow(guest)).not.toContainText("PF");
  const rejectedMove = async (who, piece, cx, cy) =>
    call(
      "rest/v1/rpc/board_action",
      {
        cid,
        expected: (await board(who)).version,
        action: "move",
        piece,
        cx,
        cy,
      },
      who.access_token,
      true,
    );
  await rejectedMove(second, scout, 5, 5);
  await rejectedMove(second, heroId, 2, 4);
  await rejectedMove(player, heroId, 4, 4);
  await master.getByRole("button", { name: "Apri porta 2" }).click();
  await expect(
    master.getByRole("button", { name: "Chiudi porta 2" }),
  ).toBeEnabled();
  await guest.reload();
  await step(guest, "Esploratrice", "ArrowRight");
  await expect(hero(other)).toContainText("5 · 5", wait);
  await expect(hero(master)).toContainText("5 · 5", wait);
  // Forward the real POST, drop its acknowledgement and replay the identical request.
  async function lostAck(name, send) {
    const statuses = [];
    await master.route(
      "**/rpc/" + name,
      async (route) => {
        statuses.push((await route.fetch()).status());
        statuses.push((await route.fetch()).status());
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await send();
    await expect.poll(() => statuses.length, wait).toBe(2);
    assert.ok([200, 204].includes(statuses[0]));
    return statuses[1];
  }
  // The page repeats the damage by itself, and the database counts it once.
  const again = await lostAck("table_points", async () => {
    await master.getByLabel("Punti ferita").fill("2");
    await master.getByRole("button", { name: "Danno", exact: true }).click();
  });
  assert.ok([200, 204].includes(again));
  const left = Number(model.data.fields.PF) - 2;
  const hp = new RegExp("(^|\\D)" + left + "(/\\d+)? PF");
  await expect(hero(guest)).toContainText(hp, { timeout: 12000 });
  const next = master.getByRole("button", { name: "Turno successivo" });
  await expect(hero(master)).toContainText(hp);
  assert.equal(await lostAck("end_turn", () => next.click()), 409);
  await expect(master.locator(".board [role=alert]")).toBeVisible(wait);
  await master.reload();
  await expect(guest.getByText("Turno di Vedetta")).toBeVisible({
    timeout: 12000,
  });
  await expect(other.getByText("Turno di Vedetta")).toBeVisible(wait);
  await step(other, "Vedetta", "ArrowLeft");
  await expect(scoutRow(guest)).toContainText("6 · 6", wait);
  await expect(scoutRow(master)).toContainText("6 · 6", wait);
  await change("active", "paused");
  await expect(master.getByText("Sessione in pausa")).toBeVisible({
    timeout: 12000,
  });
  await change("paused", "active");
  await next.click({ timeout: 12000 });
  await expect(master.getByText("Turno di Custode")).toBeVisible();
  for (const who of [player, second]) {
    const snapshot = await board(who);
    assert.equal(snapshot.combat.current, null);
    assert.equal(snapshot.combat.order.length, 2);
    assert.ok(!JSON.stringify(snapshot).includes(enemy));
    assert.ok(snapshot.tokens.find((t) => !t.control).hp == null);
  }
  await expect(other.getByText("Attendi il prossimo turno")).toBeVisible(wait);
  await next.click();
  await expect(master.getByText("Round 2")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("Round 2")).toBeVisible();
  await expect(hero(guest)).toContainText(hp);
  const panel = (page, name) =>
    page.getByRole("button", { name, exact: true }).click();
  const restored = (await rpc("sheets", {}, player)).find(row => row.sheet_id === model.sheet_id);
  assert.deepEqual(restored.data.origins, saved.data.origins);
  assert.deepEqual(restored.data.spellbook, saved.data.spellbook);
  assert.equal(Number(restored.data.fields.PF), Number(model.data.fields.PF) - 2);
  assert.equal(restored.revision, model.revision + 1);
  if (process.env.GITHUB_ACTIONS === "true") {
    const project = process.env.DS_CI_PROJECT;
    assert.equal(project, `dungeonspace-ci-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`);
    execFileSync("bash", ["scripts/test-restore.sh"], { stdio: "inherit" });
    const snapshot = JSON.parse(execFileSync("docker", [
      "exec", "supabase_db_" + project, "psql", "-XqAt", "-U", "postgres",
      "-d", "check_restore", "-v", "ON_ERROR_STOP=1", "-c",
      "select jsonb_build_object('round', b.encounter->'round', 'pieces', b.positions, " +
      "'data', s.data, 'revision', s.revision) from ds_private.published b " +
      "join ds_private.sheets s using(campaign_id) where s.data#>>'{fields,Nome}'='Esploratrice' " +
      "order by s.revision desc limit 1"
    ], {encoding:"utf8"}));
    assert.equal(snapshot.round, 2);
    assert.equal(snapshot.revision, restored.revision);
    assert.deepEqual(snapshot.data, restored.data);
    // Stored coordinates start at zero. The board displays 5 · 5 and 6 · 6.
    for (const [id, point] of [[heroId, 4], [scout, 5]]) {
      assert.equal(snapshot.pieces[id].x, point);
      assert.equal(snapshot.pieces[id].y, point);
    }
    console.log("Ripristino del secondo round, posizioni, scheda e origini verificato");
  }
  await panel(guest, "Scheda");
  const opening = guest.waitForEvent("popup");
  await guest
    .getByRole("list", { name: "Personaggi" })
    .getByRole("button", { name: "Esploratrice" })
    .click();
  const sheet = await opening;
  await expect(sheet.locator(".field-sheet .hp strong")).toHaveText(
    String(left),
  );
  await sheet.close();
  await panel(other, "Scheda");
  // The own character comes first, those of the others can only be read.
  await expect(other.locator(".roster button").first()).toContainText(
    "Vedetta",
  );
  await panel(guest, "Chat");
  await panel(other, "Chat");
  const send = async (text) => {
    await guest.getByLabel("Messaggio o tiro").fill(text);
    await panel(guest, "Invia");
  };
  await send("/r 1d20+3");
  const roll = (page) =>
    page
      .getByRole("log")
      .locator("section")
      .filter({ hasText: "/r 1d20+3" })
      .first()
      .locator("strong");
  await expect(roll(guest)).toHaveText(/^\d+$/, wait);
  const total = await roll(guest).innerText();
  assert.ok(Number(total) >= 4 && Number(total) <= 23);
  for (const client of [other, master])
    await expect(roll(client)).toHaveText(total, wait);
  await panel(guest, "Segreto");
  await send("Messaggio privato della Vedetta");
  await expect(master.getByRole("log")).toContainText(
    "Messaggio privato della Vedetta",
    wait,
  );
  assert.ok(
    !(await rpc("messages", {}, second)).some(
      (m) => m.content === "Messaggio privato della Vedetta",
    ),
  );
  await panel(master, "Diario");
  await master.getByLabel("Titolo", { exact: true }).fill("Il passaggio");
  await master.getByLabel("Testo", { exact: true }).fill("La porta è aperta.");
  await master
    .getByRole("combobox", { name: "Visibilità", exact: true })
    .selectOption(second.user.id);
  await panel(master, "Registra voce");
  await expect(master.getByText("Il passaggio", { exact: true })).toBeVisible();
  await panel(other, "Diario");
  await expect(other.getByText("Il passaggio", { exact: true })).toBeVisible();
  assert.ok(
    !(await rpc("read_journal", {}, player)).some(
      (d) => d.title === "Il passaggio",
    ),
  );
  console.log(
    "Schede, tiro condiviso, messaggio riservato e diario individuale verificati",
  );
  const fresh = await open(second);
  await enter(fresh);
  await expect(fresh.getByText("Round 2")).toBeVisible(wait);
  await expect(fresh.getByText("Turno di Esploratrice")).toBeVisible();
  await expect(scoutRow(fresh)).toContainText("6 · 6");
  await expect(hero(fresh)).toContainText("5 · 5");
  await expect(hero(fresh)).not.toContainText("PF");
  await fresh.close();
  console.log(
    "Tre account, porta, turni, PF privati e ritrasmissione dopo conferma persa verificati",
  );
  await change("active", "closed", "Round completato");
  await reveal(player.user.id, null, false);
  await expect(hero(guest)).toHaveCount(0, { timeout: 12000 });
  await expect(hero(other)).toBeVisible();
  for (const page of [master, guest, other])
    await page.getByRole("button", { name: "Campagne", exact: true }).click();
  console.log(
    "Revoca dopo ricarica, export filtrato e modifica mappa verificati",
  );
}
