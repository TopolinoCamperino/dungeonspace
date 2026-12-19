import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
export async function playtest({ call, account, owner, player, cid }) {
  const started = performance.now();
  const rpc = (name, args = {}, who = owner) =>
    call("rest/v1/rpc/" + name, { cid, ...args }, who.access_token);
  const second = await account("second@example.com");
  const [invite] = await rpc("invite_member", {
    email_address: "second@example.com",
  });
  await call(
    "rest/v1/rpc/redeem_invite",
    { code: invite.code },
    second.access_token,
  );
  const schedule = () =>
    rpc("schedule_session", {
      starts_at: new Date().toISOString(),
      tz: "Europe/Rome",
      meeting: "",
      memo: "private-note",
    });
  const candidates = await Promise.all([schedule(), schedule()]);
  const starts = await Promise.allSettled(
    candidates.map((sid) =>
      rpc("change_session", {
        sid,
        previous: "planned",
        destination: "active",
      }),
    ),
  );
  assert.equal(starts.filter((s) => s.status === "fulfilled").length, 1);
  const sid = candidates[starts.findIndex((s) => s.status === "fulfilled")];
  assert.equal(
    (await rpc("session_list")).filter((s) => s.status === "active").length,
    1,
  );
  const change = (previous, destination, recap = null) =>
    rpc("change_session", { sid, previous, destination, recap });

  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const safe =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
  const mid = await rpc("save_map", {
    heading: "Synthetic",
    license_note: "Fixture locale",
    png,
    player_png: safe,
  });
  await rpc("save_plan", { mid, expected: 0, plan: { step: 1, edges: [] } });
  await rpc("publish_plan", { mid, version: 1, expected: 0 });
  await rpc("share_view", { recipient: player.user.id, version: 1, png: safe });
  assert.equal((await rpc("player_view", {}, player)).replace(/\s/g, ""), safe);
  assert.ok(!(await rpc("player_view", {}, second)));
  await rpc("write_journal", {
    category: "document",
    heading: "Indizio",
    content: "Segno",
    everyone: false,
    viewer: player.user.id,
  });
  assert.equal((await rpc("read_journal", {}, player)).length, 1);
  assert.deepEqual(await rpc("read_journal", {}, second), []);
  const model = crypto.randomUUID();
  await rpc("save_sheet", {
    sid: model,
    expected: 0,
    assignee: player.user.id,
    payload: { formula: "manual-v1", fields: { Nome: "Prova", PF: "12" } },
    motive: "Inizio",
  });
  const piece = await rpc("place_piece", { scene_name: "A", model });
  const hit = {
    sid,
    piece,
    rid: crypto.randomUUID(),
    kind: "damage",
    points: 2,
    reason: "Prova",
  };
  assert.equal(
    await rpc("combat_command", hit),
    await rpc("combat_command", hit),
  );
  await change("active", "paused");
  await change("paused", "active");
  assert.equal((await rpc("pieces", {}, player))[0].hp, "10");
  await change("active", "closed", "Riepilogo");
  const dates = await rpc("session_list", {}, second);
  assert.equal(dates.length, 2);
  assert.ok(dates.every((s) => s.notes === null));
  assert.ok(dates.some((s) => s.summary === "Riepilogo"));
  assert.ok(dates.some((s) => s.status === "planned"));
  console.log(
    "Sessione sintetica con due giocatori completata in ms",
    Math.round(performance.now() - started),
  );
  if (process.env.GITHUB_ACTIONS === "true") {
    execFileSync("bash", ["scripts/test-restore.sh"], { stdio: "inherit" });
  }
  return second;
}
