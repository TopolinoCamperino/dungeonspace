-- An extension of the assigned Player’s Handbook, with independent entry IDs.
-- Keep it outside the original package so its version, count and sheet references stay valid.
create table ds_private.compendium_equipment (
  source text not null check (source = 'XPHB'),
  version text not null,
  edition int not null check (edition = 2024),
  entry text not null check (entry like 'srd-equipment-%'),
  category text not null check (category in ('weapon','armor','baseitem','tool')),
  label text not null,
  description text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  primary key (source,version,edition,entry)
);
revoke all on ds_private.compendium_equipment from public,anon,authenticated;

create or replace function ds_private.visible_catalog(cid uuid)
returns table(source text, version text, edition int, entry text, label text,
              description text, category text)
language sql stable set search_path='' as $$
  with visible as materialized (
    select c.source,c.version,c.edition,c.entry,c.label,c.description,c.category
    from ds_private.beta_entries c
    where c.campaign_id=cid and (
      (select ds_private.campaign_role(cid)) in ('owner','dm')
      or ((select ds_private.campaign_role(cid))='player' and c.source='XPHB' and not c.dm_only)
    )
  )
  select * from visible
  union all
  select e.source,e.version,e.edition,e.entry,e.label,e.description,e.category
  from ds_private.compendium_equipment e
  where exists (
    select from visible v
    where (v.source,v.version,v.edition) = (e.source,e.version,e.edition)
  )
$$;
revoke all on function ds_private.visible_catalog(uuid) from public,anon,authenticated;

create or replace function public.compendium_page(cid uuid, query text default '',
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
      'rows',coalesce((
        select jsonb_agg(
          to_jsonb(p) || case when coalesce(d.data,e.data) is null then '{}'::jsonb
            else jsonb_build_object('details',coalesce(d.data,e.data)) end
          order by p.label,p.source,p.edition,p.entry
        )
        from portion p
        left join ds_private.compendium_details d using(source,version,edition,entry)
        left join ds_private.compendium_equipment e using(source,version,edition,entry)
      ),'[]')
    )
  );
end $$;
revoke all on function public.compendium_page from public,anon;
grant execute on function public.compendium_page to authenticated;
