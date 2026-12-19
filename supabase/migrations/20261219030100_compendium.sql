create table ds_private.catalog (
 source text, version text, edition int check(edition in (2014,2024)), entry text,
 label text not null, description text not null, dm_only boolean not null default false,
 withdrawn boolean not null default false,
 primary key(source,version,edition,entry)
);
create table ds_private.campaign_sources (
 campaign_id uuid references public.campaigns on delete cascade, source text, version text,
 edition int check(edition in (2014,2024)),primary key(campaign_id,source,edition)
);
alter table ds_private.catalog enable row level security;
alter table ds_private.campaign_sources enable row level security;
revoke all on ds_private.catalog,ds_private.campaign_sources from public,anon,authenticated;

create function public.compendium(cid uuid,query text default '',target text default null)
returns table(source text,version text,edition int,entry text,label text,description text)
language sql stable security definer set search_path = '' as $$
 select c.source,c.version,c.edition,c.entry,c.label,c.description
 from ds_private.campaign_sources s join ds_private.catalog c using(source,version,edition)
 where s.campaign_id=cid and ds_private.campaign_role(cid) is not null
 and not c.withdrawn and (not c.dm_only or ds_private.campaign_role(cid) in ('owner','dm'))
 and (target is null or c.entry=target)
 and length(query)<=100 and strpos(lower(c.label),lower(query))>0
 order by c.label,c.source,c.edition,c.entry
 limit 100
$$;
revoke execute on function public.compendium from public,anon;
grant execute on function public.compendium to authenticated;
