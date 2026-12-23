-- Supplement the published index without changing the catalog references used by sheets.
create table ds_private.compendium_details (
  source text not null,
  version text not null,
  edition int not null,
  entry text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  primary key (source, version, edition, entry),
  foreign key (source, version, edition, entry)
    references ds_private.catalog (source, version, edition, entry) on delete cascade
);
revoke all on ds_private.compendium_details from public, anon, authenticated;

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
          to_jsonb(p) || case when d.data is null then '{}'::jsonb
            else jsonb_build_object('details',d.data) end
          order by p.label,p.source,p.edition,p.entry
        )
        from portion p
        left join ds_private.compendium_details d using(source,version,edition,entry)
      ),'[]')
    )
  );
end $$;
revoke all on function public.compendium_page from public,anon;
grant execute on function public.compendium_page to authenticated;
