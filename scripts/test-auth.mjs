import { verifyMobileSave } from "./mobile-save.mjs";
import { login } from "./mailbox-login.mjs";
import { verifyScope } from "./test-scope.mjs";
import { playtest } from "./test-session.mjs";
// Only synthetic identities on the disposable local CLI stack.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const { ANON_KEY, SERVICE_ROLE_KEY, PUBLISHABLE_KEY } = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
);
assert.ok(ANON_KEY && SERVICE_ROLE_KEY);
async function call(path, body, jwt = ANON_KEY, expectFailure = false) {
  const res = await fetch("http://127.0.0.1:54321/" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    headers: {
      apikey: jwt === SERVICE_ROLE_KEY ? SERVICE_ROLE_KEY : ANON_KEY,
      Authorization: "Bearer " + jwt,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (expectFailure) {
    assert.ok(
      [400, 401, 403, 422].includes(res.status),
      path + " " + res.status,
    );
    return res.status;
  }
  if (!res.ok) throw Error(path + " HTTP " + res.status);
  const raw = await res.text();
  return raw ? JSON.parse(raw) : null;
}
async function account(email) {
  const link = await call(
    "auth/v1/admin/generate_link",
    { type: "invite", email },
    SERVICE_ROLE_KEY,
  );
  assert.ok(link.hashed_token);
  const session = await call("auth/v1/verify", {
    type: "invite",
    token_hash: link.hashed_token,
  });
  assert.ok(session.access_token && session.user.email_confirmed_at);
  return session;
}
const credentials = { email: "dm@mail.dungeonspace.dev", password: crypto.randomUUID() };
const registered = await call("auth/v1/signup", credentials);
assert.ok(registered.access_token && registered.user.email_confirmed_at);
const owner = await call("auth/v1/token?grant_type=password", credentials);
assert.equal(owner.user.id, registered.user.id);
const email = "guest@mail.dungeonspace.dev";
const player = await account(email);
const cid = await call("rest/v1/rpc/create_campaign", {title:"Access test"}, owner.access_token);
assert.match(cid, /^[a-f0-9-]{36}$/);
const list = "rest/v1/campaigns?select=id";
assert.equal((await call(list, null, player.access_token)).length, 0);
const [invite] = await call(
  "rest/v1/rpc/invite_member",
  { cid, email_address: email },
  owner.access_token,
);
const pending = (session) =>
  call("rest/v1/rpc/pending_invites", { cid }, session.access_token);
assert.deepEqual(await pending(player), []);
const [outstanding] = await pending(owner);
assert.deepEqual(Object.keys(outstanding).sort(), [
  "expires_at",
  "id",
  "recipient",
  "role",
]);
assert.equal(outstanding.id, invite.invite_id);
assert.equal(outstanding.recipient, email);
const redeem = () =>
  call("rest/v1/rpc/redeem_invite", { code: invite.code }, player.access_token);
assert.equal(await redeem(), cid);
assert.deepEqual(await pending(owner), []);
assert.deepEqual(await call(list, null, player.access_token), [{ id: cid }]);
await call(
  "rest/v1/rpc/redeem_invite",
  { code: invite.code },
  player.access_token,
  true,
);
const second = await playtest({ call, account, owner, player, cid });
console.log("Auth, invito e accesso PostgREST verificati");
function command(
  session,
  expected,
  payload,
  request = crypto.randomUUID(),
  fail = false,
) {
  return call(
    "rest/v1/rpc/table_command",
    { cid, expected, payload, request },
    session.access_token,
    fail,
  );
}
await command(owner, 0, { type: "assign", member: player.user.id });
await command(owner, 1, { type: "door" });
const request = crypto.randomUUID();
const move = { type: "move", x: 6, y: 4 };
const moved = await command(player, 2, move, request);
assert.deepEqual(moved.tokens[0], { x: 6, y: 4 });
await command(owner, 3, { type: "turn" });
assert.deepEqual(await command(player, 2, move, request), moved);
await command(player, 4, { type: "door" }, crypto.randomUUID(), true);
const resumed = await call(
  "rest/v1/rpc/read_table",
  { cid },
  player.access_token,
);
assert.equal(resumed.turn, 1);
assert.equal(resumed.revision, 4);
console.log("Ripresa del tavolo e deduplicazione verificate");
if (process.env.DS_BROWSER_RECOVERY === "1") {
  const { build, preview } = await import("vite");
  const { chromium, expect } = await import("@playwright/test");
  assert.ok(
    PUBLISHABLE_KEY?.startsWith("sb_publishable_"),
    "Chiave pubblicabile della CLI assente",
  );
  process.env.VITE_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  await build();
  const server = await preview({
    preview: { host: "127.0.0.1", port: 5191, strictPort: true },
  });
  const browser = await chromium.launch();
  try {
    await command(owner, 4, { type: "reset" });
    await command(owner, 5, { type: "assign", member: player.user.id });
    async function open(session, lobby = false) {
      const page = await login(browser, session.user.email);
      await page.locator(".adventures button").first().click();
      if (lobby) return page;
      await page.getByText("Apri tavolo").click({ timeout: 15000 });
      await expect(page.getByTestId("pos0")).toHaveText("F5", {
        timeout: 10000,
      });
      return page;
    }
    const desk = await open(owner, true);
    const invitations = desk.getByRole("button", { name: "Invita al tavolo" });
    await invitations.click();
    const recipient = "waiting@example.test";
    await desk.getByLabel("Email del destinatario").fill(recipient);
    await desk.getByRole("button", { name: "Genera codice" }).click();
    await expect(desk.getByLabel("Codice per " + recipient)).toBeVisible();
    await desk.reload();
    await invitations.click();
    await desk
      .getByRole("button", { name: "Revoca invito per " + recipient })
      .click();
    await expect(desk.getByLabel("Codice per " + recipient)).toHaveCount(0);
    await desk.getByRole("button", { name: "Conferma revoca" }).click();
    await expect(desk.getByText("Invito revocato.")).toBeVisible();
    assert.ok(
      !(await pending(owner)).some((row) => row.recipient === recipient),
    );
    await desk.close();
    console.log("Elenco privato e revoca dopo ricarica verificati");
    const master = await open(owner),
      guest = await open(player);
    const other = await open(second, true);
    await other.getByText("Diario e documenti", { exact: true }).click();
    await other.getByText("Vista giocatore", { exact: true }).click();
    await other
      .getByText(/^Sessioni/)
      .first()
      .click();
    await expect(other.getByText("Riepilogo", { exact: true })).toBeVisible();
    await expect(other.getByText("private-note", { exact: false })).toHaveCount(
      0,
    );
    await expect(other.getByText("Segno", { exact: true })).toHaveCount(0);
    await expect(other.getByAltText("Vista condivisa")).toHaveCount(0);
    await guest.context().setOffline(true);
    await master.getByText("Apri porta", { exact: true }).click();
    await expect(master.getByText("Porta aperta")).toBeVisible();
    const start = Date.now();
    await guest.context().setOffline(false);
    await expect(guest.getByText("Porta aperta")).toBeVisible({
      timeout: 22000,
    });
    console.log("Ripresa dopo rete assente in ms", Date.now() - start);
    await guest.getByText("→", { exact: true }).click();
    await expect(master.getByTestId("pos0")).toHaveText("G5", {
      timeout: 22000,
    });
    await master.getByText("Prossimo turno", { exact: false }).click();
    await expect(guest.getByText("Attendi il turno di Lira.")).toBeVisible({
      timeout: 22000,
    });
    await guest.reload();
    await expect(guest.getByTestId("pos0")).toHaveText("G5");
    await expect(guest.getByText("Attendi il turno di Lira.")).toBeVisible();
    await master.getByRole("button", { name: "Campagne" }).click();
    await master.getByText("Schede personaggio", { exact: true }).click();
    await master.getByRole("button", { name: "Nuova scheda" }).click();
    const advance=()=>master.getByRole("button",{name:"Continua",exact:true}).click();
    for(const [name,value] of [["Classe","Guerriero"],["Specie","Nano"],["Background","Soldato"]]){
      await master.getByLabel(name+" di base",{exact:true}).selectOption(value);
      await advance();
    }
    await advance();
    await master.getByLabel("Competenza Percezione",{exact:true}).selectOption("1");
    await master.getByLabel("Competenza Acrobazia",{exact:true}).selectOption("1");
    await master.getByRole("combobox",{name:"Lingua 1",exact:true}).selectOption("Elfico");
    await master.getByRole("combobox",{name:"Lingua 2",exact:true}).selectOption("Nanico");
    await advance();
    await master.getByRole("combobox",{name:"Stile di combattimento",exact:true}).selectOption("Tiro");
    await advance();
    await master.getByRole("button",{name:/Usa l’oro iniziale/}).click();
    await advance();
    await master.getByLabel("Nome",{exact:true}).fill("Esploratrice");
    await master
      .getByLabel("Assegnazione", { exact: true })
      .selectOption(player.user.id);
    await master.getByRole("button", { name: "Continua", exact: true }).click();
    await master.getByRole("button", { name: "Salva scheda" }).click();
    await master.getByRole("button", { name: "Chiudi scheda" }).click();
    await expect(master.getByText("Esploratrice · v1")).toBeVisible();
    await guest.getByRole("button", { name: "Campagne" }).click();
    await guest.getByText("Schede personaggio", { exact: true }).click();
    await guest.getByRole("button",{name:"Modifica Esploratrice · v1"}).click();
    await guest.getByText("Avanza al livello 2").click();
    await expect(guest.getByLabel("Scelte pendenti")).toHaveValue(/Livello 2/);
    await guest.getByLabel("Motivo della modifica").fill("Livello 2");
    await guest.getByRole("button", { name: "Salva scheda" }).click();
    await expect(guest.getByText("Esploratrice · v2")).toBeVisible();
    await guest.getByText("Diario e documenti", { exact: true }).click();
    await expect(guest.getByText("Segno", { exact: true })).toBeVisible();
    await guest.getByText("Vista giocatore", { exact: true }).click();
    await expect(guest.getByAltText("Vista condivisa")).toBeAttached();
    await verifyScope({
      master,
      guest,
      other,
      owner,
      player,
      second,
      cid,
      call,
      expect,
      open,
    });
    await verifyMobileSave({ guest, player, second, cid, call, expect });
    const manage = (page) =>
      page.getByText("Gestisci campagna", { exact: true });
    const memberRow = (page, id) =>
      page
        .locator(".campaign details > div")
        .filter({ has: page.locator("p").filter({ hasText: id }) });
    await expect(manage(guest)).toHaveCount(0);
    await manage(master).click();
    master.once("dialog", (d) => d.accept());
    await memberRow(master, player.user.id)
      .getByText("Trasferisci proprietà")
      .click();
    await expect(manage(master)).toHaveCount(0);
    await expect(master.locator(".campaign > small")).toHaveText("Master");
    await guest.reload();
    await manage(guest).click();
    guest.once("dialog", (d) => d.accept());
    await memberRow(guest, second.user.id)
      .getByText("Rimuovi", { exact: true })
      .click();
    await expect(memberRow(guest, second.user.id)).toHaveCount(0);
    await other.evaluate(() => dispatchEvent(new Event("focus")));
    await expect(other.locator(".campaign")).toHaveCount(0);
    await other.reload();
    await expect(other.locator("#campagne")).toBeVisible();
    await expect(other.locator(".campaign")).toHaveCount(0);
    await call("rest/v1/rpc/read_board", { cid }, second.access_token, true);
    assert.deepEqual(await call(list, null, second.access_token), []);
    assert.deepEqual(await call(list, null, owner.access_token), [{ id: cid }]);
    console.log("Trasferimento, rimozione e ruoli verificati");
    const otherCampaign = await call(
      "rest/v1/rpc/create_campaign",
      { title: "Seconda prova" },
      player.access_token,
    );
    assert.deepEqual(await call(list, null, owner.access_token), [{ id: cid }]);
    const [access] = await call(
      "rest/v1/rpc/invite_member",
      { cid: otherCampaign, email_address: credentials.email },
      player.access_token,
    );
    assert.equal(
      await call("rest/v1/rpc/redeem_invite", { code: access.code }, owner.access_token),
      otherCampaign,
    );
    for (const width of [1440, 360]) {
      const page = await browser.newPage({
        viewport: { width, height: 800 },
        hasTouch: width === 360,
      });
      await page.goto("http://127.0.0.1:5191/access");
      await page.locator('input[name="email"]').fill(credentials.email);
      await page.locator('input[name="password"]').fill(credentials.password);
      const click = (name) => page.getByRole("button", { name, exact: true }).click();
      await click("Accedi");
      for (const [name, role] of [["Access test", "Master"], ["Seconda prova", "Giocatore"]]) {
        const card = page.locator(".adventures .place").filter({ hasText: name });
        await expect(card).toContainText(role);
        const choose = card.locator(".choose");
        if (await choose.count()) await choose.click();
        await card.getByRole("button", { name: "Apri la campagna" }).click();
        await expect(page.locator("#scelta")).toHaveText(name);
        await expect(page.locator(".campaign > small")).toHaveText(role);
        await click("Le mie campagne");
      }
      await click("Il tuo account");
      await click("Esci");
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await page.close();
    }
    console.log("Rientro con password e cambio di ruolo a 1440 e 360 px verificati");
    console.log(
      "Tre browser autenticati, PG, vista individuale e diario verificati",
    );
  } finally {
    await browser.close();
    await server.close();
  }
}
