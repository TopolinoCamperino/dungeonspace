import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fetchBooks, revision } from "./beta-books.mjs";
import { indexRows } from "./catalog-index.mjs";
import { completeEntries, loadLore } from "./catalog-details.mjs";
import fluff from "./beta-fluff.json" with { type: "json" };
import { digest } from "./srd-projection.mjs";
import { prepare, rehearse, verifyPackage } from "./stage-beta.mjs";

export function supplement(rows, base, version, entries) {
  const keys = new Set(base.map((r) => r.entry));
  const extra = rows.filter((r) => !keys.has(r.entry));
  if (
    rows.length !== base.length + extra.length ||
    new Set(rows.map((r) => r.entry)).size !== rows.length ||
    !base.every((b) =>
      rows.some(
        (r) =>
          r.entry === b.entry &&
          r.source === b.source &&
          r.category === b.category &&
          r.label === b.label,
      ),
    )
  )
    throw Error("Indice incompatibile con la base");
  if (!/^[a-f0-9]{40}-[a-f0-9]{64}$/.test(version))
    throw Error("Versione non valida");
  const json = JSON.stringify(extra);
  const details = JSON.stringify(
    entries.map(({ source, id, detail }) => ({ source, entry: id, detail })),
  );
  const index = revision + "-" + digest(json + details);
  const encoded = Buffer.from(json).toString("base64");
  const sql = `begin;
do $index$
declare cid uuid:=current_setting('ds.beta_campaign')::uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if (select count(*) from ds_private.campaign_sources where campaign_id=cid
     and edition=2024 and version='${version}' and source in ('XPHB','XDMG','XMM'))<>3
 or (select count(*) from ds_private.catalog where version='${version}' and not withdrawn)<>${base.length}
 then raise exception 'Base SRD assente o ritirata'; end if;
 create temporary table staged_index on commit drop as
 select source,'${index}'::text as version,2024 as edition,entry,label,description,dm_only,false as withdrawn,category
 from jsonb_to_recordset(convert_from(decode('${encoded}','base64'),'UTF8')::jsonb)
 as r(source text,entry text,category text,dm_only boolean,label text,description text);
 insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,withdrawn,category)
 select * from staged_index on conflict do nothing;
 if exists(select * from staged_index except select source,version,edition,entry,label,description,dm_only,withdrawn,category from ds_private.catalog)
 or (select count(*) from ds_private.catalog where version='${index}')<>${extra.length}
 then raise exception 'Indice difforme o ritirato'; end if;
 create temporary table staged_details on commit drop as
 select '${index}'::text as index_version,source,entry,detail
 from jsonb_to_recordset(convert_from(decode('${Buffer.from(details).toString("base64")}','base64'),'UTF8')::jsonb)
 as r(source text,entry text,detail jsonb);
 insert into ds_private.catalog_details select * from staged_details on conflict do nothing;
 if exists(select * from staged_details except select * from ds_private.catalog_details where index_version='${index}')
 then raise exception 'Dettagli difformi'; end if;
 insert into ds_private.campaign_indexes values(cid,'${version}','${index}') on conflict do nothing;
 if not exists(select from ds_private.campaign_indexes where campaign_id=cid and base_version='${version}' and index_version='${index}')
 then raise exception 'Altro indice attivo'; end if;
end $index$;
commit;`;
  const disable = `delete from ds_private.campaign_indexes where campaign_id=current_setting('ds.beta_campaign')::uuid and index_version='${index}';`;
  return { sql, disable, index };
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) throw Error("Indicare la cartella SRD verificata");
  const base = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const version = revision + "-" + verifyPackage(dir);
  const library = await fetchBooks();
  const entries = completeEntries(library, await loadLore());
  const hashes = { ...library.hashes, ...fluff };
  const rows = indexRows(entries);
  const { sql, disable, index } = supplement(rows, base.rows, version, entries);
  await rehearse(prepare(base.rows, base.notice), base.rows, {
    sql,
    disable,
    index,
    all: rows,
  });
  const root = join(homedir(), ".dungeonspace", "review");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const out = await mkdtemp(join(root, "index-"));
  for (const [file, body] of Object.entries({
    "activate.sql": sql,
    "disable.sql": disable,
    "manifest.json": JSON.stringify(
      {
        version,
        index,
        hashes,
        activate: digest(sql),
        disable: digest(disable),
        entries: entries.map(({ id, path, kind, index, source, page }) => ({
          id,
          path,
          kind,
          index,
          source,
          page,
        })),
      },
      null,
      2,
    ),
  }))
    await writeFile(join(out, file), body, { mode: 0o600, flag: "wx" });
  console.log("Indice privato da revisionare", rows.length, "voci", out);
  console.log("SHA256 activate.sql", digest(sql));
}
