-- Keep legacy assignments for rollback, but never offer them to the beta.
create view ds_private.beta_entries as
select s.campaign_id,c.*
from ds_private.campaign_sources s
join ds_private.catalog c using(source,version,edition)
where c.edition=2024 and c.source in ('XPHB','XDMG','XMM') and not c.withdrawn;
revoke all on ds_private.beta_entries from public,anon,authenticated;

create or replace function public.compendium(cid uuid,query text default '',target text default null)
returns table(source text,version text,edition int,entry text,label text,description text)
language sql stable security definer set search_path='' as $$
 select c.source,c.version,c.edition,c.entry,c.label,c.description
 from ds_private.beta_entries c
 where c.campaign_id=cid and ds_private.campaign_role(cid) is not null
 and ((c.source='XPHB' and not c.dm_only) or ds_private.campaign_role(cid) in ('owner','dm'))
 and (target is null or c.entry=target)
 and length(query)<=100 and strpos(lower(c.label),lower(query))>0
 order by c.label,c.source,c.edition,c.entry limit 100
$$;

create or replace function public.available_spells(cid uuid)
returns table(entry text,label text,source text,version text)
language sql stable security definer set search_path='' as $$
 select c.entry,c.label,c.source,c.version from ds_private.beta_entries c
 where c.campaign_id=cid and ds_private.campaign_role(cid) is not null
 and c.category='spell' and c.source='XPHB' and not c.dm_only
 order by c.label,c.source,c.entry
$$;

create or replace function public.session_options(cid uuid)
returns table(source text,version text)
language sql stable security definer set search_path='' as $$
 select distinct c.source,c.version from ds_private.beta_entries c
 where c.campaign_id=cid and ds_private.campaign_role(cid) in ('owner','dm')
 order by c.source,c.version
$$;

create or replace function public.schedule_session(cid uuid,starts_at timestamptz,tz text,meeting text,memo text) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege; end if;
 if not exists(select from pg_catalog.pg_timezone_names where name=tz) or not isfinite(starts_at) then raise invalid_parameter_value; end if;
 insert into ds_private.sessions(campaign_id,starts,zone,link,notes,sources)
 values(cid,starts_at,tz,nullif(meeting,''),memo,coalesce((select jsonb_agg(to_jsonb(s) order by s.source)
 from public.session_options(cid) s),'[]'::jsonb)) returning id into sid;
 return sid;
end $$;
