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
    return;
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
await call(
  "auth/v1/signup",
  { email: "outside@example.com", password: crypto.randomUUID() },
  ANON_KEY,
  true,
);
const owner = await account("dm@example.com");
const email = "guest@example.com";
const player = await account(email);
assert.match(owner.user.id, /^[a-f0-9-]{36}$/);
const cid = execFileSync(
  "psql",
  [
    "-XqAt",
    "-c",
    "select ds_private.bootstrap('" + owner.user.id + "','Access test')",
  ],
  {
    encoding: "utf8",
    env: {
      ...process.env,
      PGHOST: "127.0.0.1",
      PGPORT: "54322",
      PGUSER: "postgres",
      PGDATABASE: "postgres",
      PGPASSWORD: "postgres",
    },
  },
).trim();
const list = "rest/v1/campaigns?select=id";
assert.equal((await call(list, null, player.access_token)).length, 0);
const [invite] = await call(
  "rest/v1/rpc/invite_member",
  { cid, email_address: email },
  owner.access_token,
);
const redeem = () =>
  call("rest/v1/rpc/redeem_invite", { code: invite.code }, player.access_token);
assert.equal(await redeem(), cid);
assert.deepEqual(await call(list, null, player.access_token), [{ id: cid }]);
await call(
  "rest/v1/rpc/redeem_invite",
  { code: invite.code },
  player.access_token,
  true,
);
await playtest({ call, account, owner, player, cid });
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
  const { createServer } = await import("vite");
  const { chromium, expect } = await import("@playwright/test");
  assert.ok(
    PUBLISHABLE_KEY?.startsWith("sb_publishable_"),
    "Chiave pubblicabile della CLI assente",
  );
  process.env.VITE_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5191, strictPort: true },
  });
  const browser = await chromium.launch();
  try {
    await server.listen();
    await command(owner, 4, { type: "reset" });
    await command(owner, 5, { type: "assign", member: player.user.id });
    async function open(session) {
      const page = await browser.newPage();
      await page.addInitScript(
        (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
        { ...session, expires_at: Math.floor(Date.now() / 1000) + 1800 },
      );
      await page.goto("http://127.0.0.1:5191/access");
      await page.getByText("Apri tavolo").click({ timeout: 15000 });
      await expect(page.getByTestId("pos0")).toHaveText("F5", {
        timeout: 10000,
      });
      return page;
    }
    const master = await open(owner),
      guest = await open(player);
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
  } finally {
    await browser.close();
    await server.close();
  }
}
