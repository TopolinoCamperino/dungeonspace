import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import manifest from "../sources.lock.json" with { type: "json" };
import labels from "../packages/domain/catalog-kinds.json" with { type: "json" };
import {
  fetchBooks,
  revision,
  hashes as expectedHashes,
} from "./beta-books.mjs";
import { credit, digest, project } from "./srd-projection.mjs";

function describe({ category, fields: f }) {
  switch (category) {
    case "class":
      return "Dado vita d" + f.die;
    case "monster":
      return "CA " + f.ac + " · PF " + f.hp + " · GS " + f.cr;
    case "race":
      return "Velocità " + f.speed + " ft";
    case "spell":
      return "Livello " + f.level + " · " + f.school;
    case "item":
      return "Rarità " + f.rarity;
    case "feat":
      return f.type;
    case "background":
      return "Origine";
    default:
      throw Error("Categoria non verificata");
  }
}

export function prepare(rows, notice, lock = manifest.beta) {
  if (
    lock.scope !== "private-beta" ||
    lock.revoked !== false ||
    lock.adapter !== "srd521-index-v1" ||
    lock.revision !== revision ||
    !lock.holder ||
    !lock.changes?.trim() ||
    !lock.license ||
    !lock.evidence ||
    lock.expires !== null ||
    digest(notice) !== lock.attributionSha256 ||
    lock.count !== rows.length ||
    digest(JSON.stringify(rows)) !== lock.projectionSha256
  )
    throw Error("Permessi, attribuzione o dati divergenti dal manifesto");
  const data = rows.map((r) => ({
    source: r.source,
    entry: r.entry,
    category: r.category,
    dm_only: r.dm_only,
    label: r.label,
    description:
      labels[r.category] +
      " · " +
      describe(r) +
      "\nSRD 5.2.1 · p. " +
      r.page +
      "\n" +
      notice +
      "\n" +
      lock.changes,
  }));
  const hash = digest(JSON.stringify({ lock, data }));
  const version = revision + "-" + hash;
  // The SQL file is generated locally. No credentials, connection or user-supplied SQL.
  const encoded = Buffer.from(JSON.stringify(data)).toString("base64");
  const sql = `begin;
do $stage$
declare cid uuid:=current_setting('ds.beta_campaign')::uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if not found then raise exception 'Campagna assente'; end if;
 create temporary table staged_beta on commit drop as
 select source,'${version}'::text as version,2024 as edition,entry,label,description,dm_only,false as withdrawn,category
 from jsonb_to_recordset(convert_from(decode('${encoded}','base64'),'UTF8')::jsonb)
 as r(source text,entry text,category text,dm_only boolean,label text,description text);
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,withdrawn,category)
 select * from staged_beta on conflict do nothing;
 if exists(select * from staged_beta except select source,version,edition,entry,label,description,dm_only,withdrawn,category from ds_private.catalog)
 or (select count(*) from ds_private.catalog where version='${version}')<>${data.length}
 then raise exception 'Versione difforme o ritirata'; end if;
 if exists(select from ds_private.campaign_sources where campaign_id=cid and edition=2024
   and source in ('XPHB','XDMG','XMM') and version<>'${version}')
 then raise exception 'Verificare le dipendenze prima di cambiare versione'; end if;
 insert into ds_private.campaign_sources(campaign_id,source,version,edition)
 select distinct cid,source,version,edition from staged_beta on conflict do nothing;
end $stage$;
commit;`;
  const withdraw = `update ds_private.catalog set withdrawn=true where version='${version}';`;
  return { sql, withdraw, version, hash };
}

export async function rehearse(bundle, rows, extension) {
  const db = new PGlite();
  const owner = "11000000-0000-0000-0000-000000000001",
    player = "11000000-0000-0000-0000-000000000002";
  try {
    await db.exec(readFileSync("scripts/supabase-fixture.sql", "utf8"));
    for (const f of readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
    await db.exec(`
      insert into auth.users(id,email,email_confirmed_at) values
      ('${owner}','owner@example.test',now()),('${player}','player@example.test',now());
      insert into public.profiles(id) values ('${player}');
      select set_config('ds.beta_campaign',ds_private.bootstrap('${owner}','Test')::text,false);
      insert into public.memberships values(current_setting('ds.beta_campaign')::uuid,'${player}','player');`);
    await db.exec(bundle.sql);
    await db.exec(bundle.sql);
    async function check(id, expected) {
      await db.exec(
        `set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`,
      );
      const {
        rows: [{ data, spells, choices }],
      } = await db.query(`select
        public.sheet_origins(current_setting('ds.beta_campaign')::uuid) as choices,
        public.compendium_page(current_setting('ds.beta_campaign')::uuid,download=>true) as data,
        (select count(*)::int from public.available_spells(current_setting('ds.beta_campaign')::uuid)) as spells`);
      assert.equal(data.total, expected.length);
      const options = expected.filter(
        (r) =>
          r.source === "XPHB" &&
          !r.dm_only &&
          ["class", "race", "background", "feat"].includes(r.category),
      );
      assert.equal(choices.length, options.length);
      for (const { ref, category } of choices) {
        assert(
          options.some(
            (r) =>
              r.entry === ref.entry &&
              r.category === category &&
              r.label === ref.label,
          ),
        );
        assert.equal(ref.version, bundle.version);
      }
      if (id === player && choices.length) {
        const origins = Object.fromEntries(
          choices.map((c) => [c.category, c.ref]),
        );
        const payload = {
          formula: "manual-v1",
          fields: { Nome: "Prova" },
          origins,
          spellbook: spells
            ? {
                [bundle.version]: Object.fromEntries(
                  expected
                    .filter((r) => r.category === "spell")
                    .map((r) => [r.entry, r.label]),
                ),
              }
            : {},
        };
        const {
          rows: [{ sid }],
        } = await db.query("select gen_random_uuid() as sid");
        await db.query(
          "select public.save_sheet(current_setting('ds.beta_campaign')::uuid,$1,0,$2,$3,'Test')",
          [sid, player, JSON.stringify(payload)],
        );
        const saved = await db.query(
          "select data from public.sheets(current_setting('ds.beta_campaign')::uuid) where sheet_id=$1",
          [sid],
        );
        assert.deepEqual(saved.rows[0].data.origins, origins);
        assert.deepEqual(saved.rows[0].data.spellbook, payload.spellbook);
        console.log(
          "Opzioni PG verificate",
          choices.length,
          "categorie salvate",
          Object.keys(origins).length,
        );
      }
      assert.equal(
        spells,
        expected.filter((r) => r.category === "spell").length,
      );
      assert.deepEqual(
        new Set(data.rows.map((r) => r.entry)),
        new Set(expected.map((r) => r.entry)),
      );
      assert(
        data.rows.every(
          (r) =>
            r.version === bundle.version && r.description.includes("SRD 5.2.1"),
        ),
      );
      await db.exec("reset role");
    }
    await check(owner, rows);
    await check(
      player,
      rows.filter((r) => !r.dm_only),
    );
    if (extension) {
      const { sql, disable, index, all } = extension;
      await db.exec(sql);
      await db.exec(sql);
      const original = new Set(rows.map((r) => r.entry));
      for (const id of [owner, player]) {
        await db.exec(
          `set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`,
        );
        const {
          rows: [{ data }],
        } = await db.query(
          "select public.compendium_page(current_setting('ds.beta_campaign')::uuid,download=>true) as data",
        );
        const visible = all.filter((r) => id === owner || !r.dm_only);
        assert.equal(data.details, true);
        const detail = async (r) =>
          (
            await db.query(
              "select public.compendium_detail(current_setting('ds.beta_campaign')::uuid,$1,$2,$3) as body",
              [
                r.source,
                original.has(r.entry) ? bundle.version : index,
                r.entry,
              ],
            )
          ).rows[0].body;
        const subclass = await detail(
          all.find((r) => r.category === "subclass"),
        );
        assert(
          subclass.features.length && subclass.record.subclassFeatures.length,
        );
        assert(
          (await detail(rows.find((r) => r.category === "spell"))).record
            .entries.length,
        );
        const chapter = await detail(
          all.find((r) => r.source === "XDMG" && r.category === "chapter"),
        );
        if (id === player) assert.equal(chapter, null);
        else assert(chapter.record.entries.length);
        assert.equal(data.total, visible.length);
        assert.deepEqual(
          new Set(data.rows.map((r) => r.entry)),
          new Set(visible.map((r) => r.entry)),
        );
        assert.equal(
          data.rows.filter((r) => r.category === "subclass").length,
          48,
        );
        for (const r of data.rows)
          assert.equal(
            r.version,
            original.has(r.entry) ? bundle.version : index,
          );
        await db.exec("reset role");
      }
      await db.exec(disable);
      await check(owner, rows);
      await db.exec(sql);
    }
    await db.exec(bundle.withdraw);
    await assert.rejects(db.exec(bundle.sql), /Versione difforme o ritirata/);
    await db.exec("rollback");
    await check(owner, []);
    await check(player, []);
  } finally {
    await db.close();
  }
}

export function verifyPackage(dir) {
  const read = (name) => readFileSync(join(dir, name), "utf8");
  const info = JSON.parse(read("manifest.json"));
  const bundle = prepare(info.rows, info.notice);
  if (
    JSON.stringify(info.lock) !== JSON.stringify(manifest.beta) ||
    // Packages staged before the additional index files remain verifiable.
    (JSON.stringify(info.hashes) !== JSON.stringify(expectedHashes) &&
      digest(JSON.stringify(info.hashes)) !==
        "ce705b30f55b1b6b282a562aef4a27eb755e341a7346c896a8ff5b2aa5949cc1") ||
    info.version !== bundle.version ||
    info.activate !== digest(bundle.sql) ||
    info.withdraw !== digest(bundle.withdraw) ||
    read("activate.sql") !== bundle.sql ||
    read("withdraw.sql") !== bundle.withdraw
  )
    throw Error("Pacchetto modificato");
  return bundle.hash;
}

async function stage() {
  if (process.argv[2] === "--verify") {
    if (!process.argv[3]) throw Error("Indicare la cartella di staging");
    console.log("Pacchetto conforme", verifyPackage(process.argv[3]));
    return;
  }
  const lock = manifest.beta;
  const response = await fetch(lock.evidence, {
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw Error("SRD HTTP " + response.status);
  const pdf = Buffer.from(await response.arrayBuffer());
  if (digest(pdf) !== lock.sha256)
    throw Error("PDF diverso dalla revisione attesa");
  const pages = JSON.parse(
    execFileSync(
      process.env.DS_PYTHON || "python",
      [
        fileURLToPath(new URL("./srd-extract.py", import.meta.url)),
        lock.sha256,
      ],
      { input: pdf, maxBuffer: 16000000, encoding: "utf8" },
    ),
  );
  const { entries, hashes } = await fetchBooks();
  const { rows, excluded } = project(entries, pages);
  const notice = credit(pages[0]);
  const bundle = prepare(rows, notice);
  await rehearse(bundle, rows);
  const root = join(homedir(), ".dungeonspace", "staging");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(root, "srd-"));
  const save = (file, raw) =>
    writeFile(join(dir, file), raw, { mode: 0o600, flag: "wx" });
  await save("activate.sql", bundle.sql);
  await save("withdraw.sql", bundle.withdraw);
  await save(
    "manifest.json",
    JSON.stringify(
      {
        lock,
        notice,
        hashes,
        version: bundle.version,
        activate: digest(bundle.sql),
        withdraw: digest(bundle.withdraw),
        excluded,
        rows,
      },
      null,
      2,
    ),
  );
  verifyPackage(dir);
  console.log("Pacchetto privato verificato", rows.length, "voci", dir);
  console.log("Impronta", bundle.hash);
}
if (import.meta.main)
  await stage().catch((error) => {
    console.error(
      "Preparazione interrotta",
      error.message.split("\n")[0].slice(0, 120),
    );
    process.exitCode = 1;
  });
