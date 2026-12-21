create table ds_private.catalog_details (
  index_version text not null,
  source text not null check(source in ('XPHB','XDMG','XMM')),
  entry text not null,
  detail jsonb not null,
  primary key(index_version,source,entry)
);
alter table ds_private.catalog_details enable row level security;
revoke all on ds_private.catalog_details from public,anon,authenticated;

-- Recheck membership, assigned versions and visibility on each read.
create function public.compendium_detail(cid uuid, book text, release_id text, target text)
returns jsonb language sql stable security definer set search_path='' as $$
 select d.detail from ds_private.visible_catalog(cid) v
 join ds_private.campaign_indexes i on i.campaign_id=cid and v.version in (i.base_version,i.index_version)
 join ds_private.catalog_details d on d.index_version=i.index_version and d.source=v.source and d.entry=v.entry
 where v.entry=target and v.source=book and v.version=release_id
$$;
revoke all on function public.compendium_detail from public,anon;
grant execute on function public.compendium_detail to authenticated;

-- Keep pagination and JSON exports lightweight. Fetch only the open record.
alter function public.compendium_page(uuid,text,text,text,int,boolean) set schema ds_private;
revoke all on function ds_private.compendium_page from public,anon,authenticated;
create function public.compendium_page(cid uuid, query text default '',
  book text default null, kind text default null, page int default 1,
  download boolean default false) returns jsonb
language sql stable security definer set search_path='' as $$
  select ds_private.compendium_page(cid,query,book,kind,page,download) ||
    jsonb_build_object('details',exists(
      select from ds_private.campaign_indexes i
      join ds_private.catalog_details d on d.index_version=i.index_version
      join ds_private.visible_catalog(cid) v on v.entry=d.entry and v.source=d.source
        and v.version in (i.base_version,i.index_version)
      where i.campaign_id=cid
    ))
$$;
revoke all on function public.compendium_page from public,anon;
grant execute on function public.compendium_page to authenticated;
