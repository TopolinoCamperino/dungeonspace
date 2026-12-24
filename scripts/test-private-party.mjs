import { scoreFixture } from "./score-fixture.mjs";
// Run only in the assembled snapshot. The database and all three identities are disposable.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { inspectParty } from "./party-browser.mjs";

const read = (file) => readFileSync(file, "utf8");
const id = () => crypto.randomUUID();
const owner = id(),
  players = [id(), id()];
const slots = ["class", "race", "background", "feat"];
let phase = "pacchetto";
async function run(dir) {
  const synthetic = dir === "--synthetic";
  let bundle;
  if (!synthetic) {
    const { prepare, verifyPackage } = await import("./stage-beta.mjs");
    const hash = verifyPackage(dir);
    const { rows, notice } = JSON.parse(read(join(dir, "manifest.json")));
    bundle = prepare(rows, notice);
    assert.equal(bundle.hash, hash);
  }
  phase = "migrazioni";
  await db.exec(read("scripts/supabase-fixture.sql"));
  for (const f of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(read("supabase/migrations/" + f));
  const query = async (sql, ...args) => (await db.query(sql, args)).rows;
  const one = async (sql, ...args) => {
    const rows = await query(sql, ...args);
    assert.equal(rows.length, 1);
    return rows[0];
  };
  for (const uid of [owner, ...players]) {
    await query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      uid,
      uid + "@example.test",
    );
    await query("insert into public.profiles(id) values($1)", uid);
  }
  const { cid } = await one(
    "select ds_private.bootstrap($1,'Prova privata') as cid",
    owner,
  );
  for (const uid of players)
    await query(
      "insert into public.memberships values($1,$2,'player')",
      cid,
      uid,
    );
  phase = "attivazione";
  await query("select set_config('ds.beta_campaign',$1,false)", cid);
  if (synthetic) {
    for (const kind of [...slots, "spell", "monster", "item"]) {
      const book =
        kind === "monster" ? "XMM" : kind === "item" ? "XDMG" : "XPHB";
      await query(
        "insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category) values($1,'fixture',2024,$2,$2,$3,$4,$2)",
        book,
        kind,
        kind === "monster" ? "CA 11 · PF 16 · GS 1" : "Prova",
        book !== "XPHB",
      );
    }
    await query(
      "insert into ds_private.campaign_sources select distinct $1::uuid,source,version,edition from ds_private.catalog",
      cid,
    );
  } else await db.exec(bundle.sql);
  const version = bundle?.version ?? "fixture";
  const as = async (uid) => {
    await db.exec("set role authenticated");
    await query("select set_config('request.jwt.claim.sub',$1,false)", uid);
  };
  const rpc = async (expr, ...args) =>
    (await one("select public." + expr + " as result", cid, ...args)).result;
  const board = () => rpc("read_board($1)");
  const inventory = () => rpc("compendium_page($1,download=>true)");
  const sheet = async (sid) =>
    one(
      "select data,revision from public.sheets($1) where sheet_id=$2",
      cid,
      sid,
    );
  phase = "inventario del master";
  await as(owner);
  const all = await inventory();
  assert.deepEqual(all.books, ["XDMG", "XMM", "XPHB"]);
  assert.equal(all.rows.length, synthetic ? 7 : 865);
  assert(all.rows.every((r) => r.version === version && r.edition === 2024));
  const monster = all.rows.find(
    (r) => r.source === "XMM" && r.category === "monster",
  );
  const item = all.rows.find(
    (r) => r.source === "XDMG" && r.category === "item",
  );
  const [, ac, hp] = monster.description.match(/CA (\d+) · PF (\d+)/);
  const sid = await rpc("schedule_session($1,now(),'UTC','','')");
  const sources = all.books.map((source) => ({ source, version }));
  assert.deepEqual(
    (await one("select sources from public.session_list($1)", cid)).sources,
    sources,
  );
  // Simulate the master's manual entry from the restricted compendium.
  const foe = id();
  await rpc(
    "save_sheet($1,$2,0,$3,$4,'Avversario')",
    foe,
    owner,
    JSON.stringify({
      formula: "manual-v1",
      fields: { Nome: monster.label, CA: ac, PF: hp },
    }),
  );
  await rpc(
    "write_journal($1,'document',$2,$3,false)",
    item.label,
    item.description,
  );
  assert.equal(
    (await one("select body from public.read_journal($1)", cid)).body,
    item.description,
  );
  const heroes = [];
  const allowed = all.rows.filter((r) => r.source === "XPHB");
  assert.equal(allowed.length, synthetic ? 5 : 360);
  for (const [index, uid] of players.entries()) {
    phase = "catalogo e scheda del giocatore " + (index + 1);
    await as(uid);
    const visible = await inventory();
    assert.deepEqual(visible.books, ["XPHB"]);
    assert.deepEqual(visible.rows, allowed);
    assert.equal(
      (await query("select * from public.read_journal($1)", cid)).length,
      0,
    );
    for (const r of [monster, item])
      assert.equal(
        (
          await query(
            "select * from public.compendium($1,target=>$2)",
            cid,
            r.entry,
          )
        ).length,
        0,
      );
    const choices = await rpc("sheet_origins($1)");
    const origins = Object.fromEntries(
      slots.map((k) => {
        const options = choices.filter((c) => c.category === k);
        return [k, options[index % options.length].ref];
      }),
    );
    const scores = scoreFixture(origins.background?.label);
    const model = id();
    await rpc(
      "save_sheet($1,$2,0,$3,$4,'Creazione')",
      model,
      uid,
      JSON.stringify({
        formula: "manual-v1",
        abilities: scores.abilities,
        fields: { ...scores.fields, Nome: "Eroe " + index, PF: "12", Incantesimi: "Nota manuale" },
        origins,
      }),
    );
    const spells = await query(
      "select * from public.available_spells($1)",
      cid,
    );
    const spell = spells[index % spells.length];
    assert.equal(spell.source, "XPHB");
    await rpc(
      "learn_spell($1,$2,1,$3,$4,$5)",
      model,
      spell.source,
      version,
      spell.entry,
    );
    const saved = await sheet(model);
    assert.equal(saved.revision, 2);
    assert.deepEqual(saved.data.origins, origins);
    assert.equal(saved.data.fields.Incantesimi, "Nota manuale");
    assert.equal(saved.data.fields["Incantesimi appresi"], spell.label);
    assert.deepEqual(saved.data.spellbook, {
      [version]: { [spell.entry]: spell.label },
    });
    heroes.push({ uid, model, saved, spell });
  }
  phase = "pubblicazione e pedine";
  await as(owner);
  const images = read("supabase/tests/board.sql");
  const original = images.match(/original text:='([^']+)'/)[1];
  const safe = images.match(/safe text:='([^']+)'/)[1];
  const mid = await rpc(
    "save_map($1,'Prova','Originale',$2,$3)",
    original,
    safe,
  );
  await rpc(
    "save_plan($1,$2,0,$3)",
    mid,
    JSON.stringify({ step: 8, edges: [] }),
  );
  await rpc("publish_plan($1,$2,1,0)", mid);
  await rpc("change_session($1,$2,'planned','active')", sid);
  const combat = async (action, piece = null, amount = null, request = id()) =>
    rpc(
      "board_combat($1,$2,$3,$4,$5,$6,$7)",
      sid,
      (await board()).version,
      action,
      piece,
      amount,
      request,
    );
  const actors = [...heroes, { model: foe }];
  for (const [i, actor] of actors.entries()) {
    actor.piece = await rpc("place_piece($1,'Sala',$2)", actor.model);
    await rpc(
      "board_action($1,$2,'move',$3,$4,0)",
      (await board()).version,
      actor.piece,
      i,
    );
    if (actor.uid) {
      await rpc("share_board($1,$2,1,$3,array[0,1,2])", actor.uid, safe);
      await rpc(
        "board_action($1,$2,'share',$3)",
        (await board()).version,
        actor.piece,
      );
    }
    await combat("initiative", actor.piece, 18 - i);
  }
  await combat("start");
  phase = "danno e ritrasmissione";
  const request = id();
  await combat("damage", heroes[0].piece, 3, request);
  for (const actor of actors) {
    assert.equal((await board()).combat.current, actor.piece);
    await combat("next");
  }
  assert.equal((await board()).combat.round, 2);
  assert.equal((await sheet(foe)).data.fields.PF, hp);
  phase = "ripristino e ritrasmissione";
  const before = await board();
  const note = await rpc(
    "write_journal($1,'diary','Segreto','Solo per il primo',false,$2)",
    players[0],
  );
  await as(players[0]);
  const { other } = await one("select public.create_campaign('Seconda prova') as other");
  await db.exec("reset role");
  await query(
    "insert into ds_private.campaign_sources select $1,source,version,edition from ds_private.campaign_sources where campaign_id=$2 on conflict do nothing",
    other, cid,
  );
  await db.exec("reset role");
  const snapshot = await db.dumpDataDir();
  // Simulate a bad update in the disposable copy and roll back to the snapshot.
  phase = "rollback della copia isolata";
  await as(owner);
  await rpc("remove_member($1,$2)", players[0]);
  await as(players[0]);
  assert.deepEqual(await query("select * from public.read_journal($1)", cid), []);
  assert.equal((await query("select id from public.campaigns where id=$1",cid)).length, 0);
  // Access ends at once, the character stays on the board until the fight is over.
  const [fighter] = await query("select sheet_id,campaign_id from public.my_characters()");
  assert.equal(fighter.campaign_id, cid);
  await assert.rejects(rpc("release_character($1,$2)", fighter.sheet_id), { code: "PT409" });
  await db.close();
  db = new PGlite({ loadDataDir: snapshot });
  await as(owner);
  assert.equal((await rpc("map_image($1,$2)",mid)).replace(/\s/g,""), original);
  assert.equal((await rpc("map_image($1,$2,true)",mid)).replace(/\s/g,""), safe);
  assert.equal((await query("select id from public.campaigns where id=$1",other)).length,0);
  assert.deepEqual(await board(), before);
  assert.deepEqual(await inventory(), all);
  await combat("damage", heroes[0].piece, 3, request);
  assert.deepEqual(await board(), before);
  for (const hero of heroes) {
    await as(hero.uid);
    assert.deepEqual((await inventory()).rows, allowed);
    assert.equal(await rpc("map_image($1,$2)",mid), null);
    assert.deepEqual(
      await query("select id from public.read_journal($1)",cid),
      hero.uid === players[0] ? [{id:note}] : [],
    );
  }
  await as(players[0]);
  assert.deepEqual((await one("select public.compendium_page($1,download=>true) as page",other)).page, all);
  assert.deepEqual((await one("select public.pending_invites($1) as invites", other)).invites, []);
  for (const fn of ["sheets","map_list","read_journal"])
    assert.deepEqual(await query("select * from public."+fn+"($1)",other),[]);
  assert.deepEqual((await inventory()).rows, allowed);
  console.log("Rollback isolato, mappe, diario individuale e doppio ruolo verificati");
  phase = "browser";
  await inspectParty({
    cid,
    owner,
    heroes,
    as,
    query,
    rpc,
    all,
    allowed,
    monster,
    item,
  });
  phase = "ritiro e rientro";
  await db.exec("reset role");
  if (synthetic) await db.exec("update ds_private.catalog set withdrawn=true");
  else await db.exec(bundle.withdraw);
  for (const [index, hero] of heroes.entries()) {
    await as(hero.uid);
    assert.equal((await inventory()).total, 0);
    const state = await board();
    assert.equal(state.combat.round, 2);
    assert.equal(state.tokens.length, 2);
    assert.equal(state.combat.order.length, 2);
    assert(!JSON.stringify(state).includes(actors[2].piece));
    assert.equal(state.tokens.find((t) => t.id !== hero.piece).hp, null);
    assert.equal(
      (await query("select * from public.sheets($1)", cid)).length,
      1,
    );
    const current = await sheet(hero.model);
    assert.equal(current.revision, index === 0 ? 3 : 2);
    assert.equal(current.data.fields.PF, index === 0 ? "9" : "12");
    assert.deepEqual(current.data.origins, hero.saved.data.origins);
    assert.deepEqual(current.data.spellbook, hero.saved.data.spellbook);
    assert.equal(current.data.fields["Incantesimi appresi"], hero.spell.label);
    assert.equal(
      current.data.fields.Incantesimi,
      hero.saved.data.fields.Incantesimi,
    );
    await assert.rejects(
      rpc(
        "learn_spell($1,$2,$3,'XPHB',$4,$5)",
        hero.model,
        current.revision,
        version,
        hero.spell.entry,
      ),
      { code: "42501" },
    );
  }
  phase = "chiusura";
  await as(owner);
  await rpc("change_session($1,$2,'active','closed','Fine')", sid);
  await rpc("schedule_session($1,now()+interval '7 days','UTC','','')");
  const sessions = await query(
    "select status,sources,summary from public.session_list($1)",
    cid,
  );
  assert.deepEqual(sessions, [
    { status: "closed", sources, summary: "Fine" },
    { status: "planned", sources: [], summary: null },
  ]);
  console.log(
    synthetic ? "Sintetico" : "Privato",
    all.total,
    "voci master,",
    allowed.length,
    "voci giocatore. Due PG, incantesimi, nemico, diario riservato, round, danno unico, ritiro e nuova sessione verificati.",
  );
}

let db = new PGlite();
try {
  if (process.argv.length !== 3) throw Error();
  await run(process.argv[2]);
} catch (error) {
  // Assertions and database errors may contain source text or SQL. Never log them.
  console.error("Prova interrotta:", phase, error.name, error.code ?? "");
  process.exitCode = 1;
} finally {
  await db.close();
}
