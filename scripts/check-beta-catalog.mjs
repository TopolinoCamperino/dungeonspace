// Private rehearsal only. No database URL, filesystem persistence or remote writes.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { fetchBooks, revision } from "./beta-books.mjs";

const owner = "10000000-0000-0000-0000-000000000001";
const player = "10000000-0000-0000-0000-000000000002";
const sheet = "10000000-0000-0000-0000-000000000003";
const kinds = { spell: "Incantesimo", monster: "Mostro", item: "Oggetto" };

const { entries } = await fetchBooks();
const rows = entries.map(({ kind, source, index, record }) => {
  assert(Number.isInteger(record.page) && record.page > 0);
  assert(!record._copy);
  const fields = [kinds[kind], "p. " + record.page];
  if (kind === "spell") fields.push("Livello " + record.level);
  if (kind === "monster" && record.cr != null)
    fields.push("GS " + (record.cr.cr ?? record.cr));
  return {
    source,
    entry: kind + "-" + index,
    label: record.name,
    description: fields.join(" · "),
    category: kind,
  };
});
const db = new PGlite();
try {
  await db.exec(readFileSync("scripts/supabase-fixture.sql", "utf8"));
  for (const file of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`
    insert into auth.users(id,email,email_confirmed_at) values
      ('${owner}','owner@example.test',now()), ('${player}','player@example.test',now());
    insert into public.profiles(id) values ('${player}');
  `);
  const query = async (sql, ...params) => (await db.query(sql, params)).rows;
  const [{ cid }] = await query(
    "select ds_private.bootstrap($1,'Beta') as cid",
    owner,
  );
  await query(
    "insert into public.memberships values ($1,$2,'player')",
    cid,
    player,
  );
  await query(
    `insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
    select source,$1,2024,entry,label,description,source<>'XPHB',category
    from jsonb_to_recordset($2::jsonb) as r(source text,entry text,label text,description text,category text)`,
    revision,
    JSON.stringify(rows),
  );
  await query(
    "insert into ds_private.campaign_sources select distinct $1::uuid,source,version,edition from ds_private.catalog",
    cid,
  );
  await db.exec("set role authenticated");
  const login = (id) =>
    query("select set_config('request.jwt.claim.sub',$1,false)", id);
  await login(owner);
  assert.equal(
    (await query("select * from public.session_options($1)", cid)).length,
    3,
  );
  for (const source of ["XPHB", "XDMG", "XMM"]) {
    const sample = rows.find((r) => r.source === source);
    const matches = await query(
      "select * from public.compendium($1,$2,$3)",
      cid,
      sample.label,
      sample.entry,
    );
    assert(matches.some((r) => r.source === source && r.version === revision));
  }
  await login(player);
  for (const source of ["XMM", "XDMG"]) {
    const sample = rows.find((r) => r.source === source);
    assert.equal(
      (
        await query(
          "select * from public.compendium($1,'',$2)",
          cid,
          sample.entry,
        )
      ).length,
      0,
    );
  }
  const spells = await query("select * from public.available_spells($1)", cid);
  assert.equal(spells.length, 391);
  const spell = spells[0];
  await query(
    "select public.save_sheet($1,$2,0,$3,$4,'Beta')",
    cid,
    sheet,
    player,
    JSON.stringify({ formula: "manual-v1", fields: { Nome: "Lira" } }),
  );
  await query(
    "select public.learn_spell($1,$2,1,$3,$4,$5)",
    cid,
    sheet,
    spell.source,
    spell.version,
    spell.entry,
  );
  const [saved] = await query("select data from public.sheets($1)", cid);
  assert(saved.data.fields.Incantesimi.includes(spell.label));
  console.log(
    "OK",
    rows.length,
    "voci in memoria, tre fonti, isolamento giocatore e incantesimo su scheda",
  );
} finally {
  await db.close();
}
