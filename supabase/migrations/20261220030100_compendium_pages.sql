-- Filter before building counts, options or downloads. All consumers use
-- the same projection, including the legacy lookup by entry ID.
create function ds_private.visible_catalog(cid uuid)
returns table(source text, version text, edition int, entry text, label text,
              description text, category text)
language sql stable set search_path='' as $$
  select c.source,c.version,c.edition,c.entry,c.label,c.description,c.category
  from ds_private.beta_entries c
  where c.campaign_id=cid and (
    (select ds_private.campaign_role(cid)) in ('owner','dm')
    or ((select ds_private.campaign_role(cid))='player' and c.source='XPHB' and not c.dm_only)
  )
$$;
revoke all on function ds_private.visible_catalog(uuid) from public,anon,authenticated;

create or replace function public.compendium(cid uuid,query text default '',target text default null)
returns table(source text,version text,edition int,entry text,label text,description text)
language sql stable security definer set search_path='' as $$
 select c.source,c.version,c.edition,c.entry,c.label,c.description
 from ds_private.visible_catalog(cid) c
 where (target is null or c.entry=target)
 and length(query)<=100 and strpos(lower(c.label),lower(query))>0
 order by c.label,c.source,c.edition,c.entry limit 100
$$;

-- A scalar JSON result avoids transport row limits. Download is one database
-- snapshot, even if assignments change between browsing and export.
create function public.compendium_page(cid uuid, query text default '',
  book text default null, kind text default null, page int default 1,
  download boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if page is null or page < 1 or query is null or length(query)>100
    or download is null then raise invalid_parameter_value; end if;
  return (
    with visible as materialized (select * from ds_private.visible_catalog(cid)),
    matches as materialized (
      select * from visible
      where (book is null or source=book) and (kind is null or category=kind)
        and strpos(lower(label),lower(btrim(query)))>0
    ), portion as (
      select * from matches order by label,source,edition,entry
      offset case when download then 0 else (page::bigint-1)*25 end
      limit case when download then null else 25 end
    )
    select jsonb_build_object(
      'books',array(select distinct source from visible order by source),
      'kinds',array(select distinct category from visible order by category),
      'total',(select count(*) from matches),
      'size',25,
      'rows',coalesce((select jsonb_agg(p order by label,source,edition,entry) from portion p),'[]')
    )
  );
end $$;
revoke all on function public.compendium_page from public,anon;
grant execute on function public.compendium_page to authenticated;
