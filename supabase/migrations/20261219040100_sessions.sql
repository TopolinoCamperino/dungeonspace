create table ds_private.sessions (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns on delete cascade,
 starts timestamptz not null, zone text not null,
 rules text not null default 'dnd-2024' check(rules='dnd-2024'),
 sources jsonb not null, link text check(length(link)<=500 and link ~ '^https://[^[:space:]]+$'),
 notes text not null check(length(notes)<=4000),
 status text not null default 'planned' check(status in ('planned','active','paused','closed')),
 summary text check(length(summary)<=4000)
);
alter table ds_private.sessions enable row level security;
revoke all on ds_private.sessions from public,anon,authenticated;
create unique index one_live_session on ds_private.sessions(campaign_id) where status='active';

create function public.schedule_session(cid uuid,starts_at timestamptz,tz text,meeting text,memo text) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege; end if;
 if not exists(select from pg_catalog.pg_timezone_names where name=tz) or not isfinite(starts_at) then raise invalid_parameter_value; end if;
 insert into ds_private.sessions(campaign_id,starts,zone,link,notes,sources)
 values(cid,starts_at,tz,nullif(meeting,''),memo,coalesce((select jsonb_agg(jsonb_build_object('source',source,'version',version) order by source)
 from ds_private.campaign_sources where campaign_id=cid and edition=2024),'[]'::jsonb)) returning id into sid;
 return sid;
end $$;

create function public.session_list(cid uuid) returns table(id uuid,starts timestamptz,zone text,link text,notes text,status text,summary text,rules text,sources jsonb)
language sql stable security definer set search_path='' as $$
 select id,starts,zone,link,case when ds_private.campaign_role(cid) in ('owner','dm') then notes end,status,summary,rules,sources
 from ds_private.sessions where campaign_id=cid and ds_private.campaign_role(cid) is not null order by starts,id
$$;

create function public.change_session(cid uuid,sid uuid,previous text,destination text,recap text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege; end if;
 if destination='closed' and nullif(btrim(recap),'') is null then raise invalid_parameter_value; end if;
 update ds_private.sessions set status=destination,summary=case when destination='closed' then recap end
 where id=sid and campaign_id=cid and status=previous and
 ((status in ('planned','paused') and destination='active') or
 (status='active' and destination in ('paused','closed')));
 if not found then raise exception 'Sessione cambiata' using errcode='PT409'; end if;
end $$;
revoke execute on function public.change_session,public.session_list,public.schedule_session from public,anon;
grant execute on function public.change_session,public.session_list,public.schedule_session to authenticated;
