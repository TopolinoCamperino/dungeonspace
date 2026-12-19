create table ds_private.sheets (
 campaign_id uuid references public.campaigns on delete cascade, sheet_id uuid, revision int,
 author uuid not null, player uuid not null, reason text not null check(length(btrim(reason)) between 1 and 300),
 data jsonb not null, saved_at timestamptz not null default now(), primary key(campaign_id,sheet_id,revision)
);
alter table ds_private.sheets enable row level security;
revoke all on ds_private.sheets from public,anon,authenticated;

create function public.save_sheet(cid uuid,sid uuid,expected int,assignee uuid,payload jsonb,motive text) returns int
language plpgsql security definer set search_path='' as $$
declare prev ds_private.sheets; actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null or sid is null or assignee is null then raise insufficient_privilege;end if;
 select * into prev from ds_private.sheets where campaign_id=cid and sheet_id=sid order by revision desc limit 1;
 if actor='player' and (assignee<>auth.uid() or (prev.player is not null and prev.player<>auth.uid())) then raise insufficient_privilege; end if;
 if not exists(select from public.memberships where campaign_id=cid and user_id=assignee)
 and not exists(select from public.campaigns where id=cid and owner_id=assignee) then raise insufficient_privilege; end if;
 if coalesce(prev.revision,0) is distinct from expected then raise exception 'Revisione non corrente' using errcode='PT409'; end if;
 if pg_column_size(payload)>64000 or payload->>'formula' is distinct from 'manual-v1' or
 jsonb_typeof(payload->'fields') is distinct from 'object' or length(btrim(coalesce(payload->'fields'->>'Nome',''))) not between 1 and 100 then raise invalid_parameter_value;end if;
 insert into ds_private.sheets(campaign_id,sheet_id,revision,author,player,reason,data) values(cid,sid,expected+1,auth.uid(),assignee,motive,payload);
 return expected+1;
end $$;

create function public.sheets(cid uuid,history uuid default null)
returns table(sheet_id uuid,revision int,author uuid,player uuid,reason text,data jsonb,saved_at timestamptz)
language sql stable security definer set search_path='' as $$
 with latest as (select distinct on (s.sheet_id) s.sheet_id,s.revision,s.player from ds_private.sheets s
 where s.campaign_id=cid order by s.sheet_id,s.revision desc)
 select s.sheet_id,s.revision,s.author,s.player,s.reason,s.data,s.saved_at
 from ds_private.sheets s join latest l on s.sheet_id=l.sheet_id
 where s.campaign_id=cid and ((history is null and s.revision=l.revision) or s.sheet_id=history)
 and (ds_private.campaign_role(cid) in ('dm','owner') or
 (ds_private.campaign_role(cid)='player' and l.player=auth.uid() and s.player=auth.uid()))
 order by s.saved_at desc,s.revision desc
$$;
revoke execute on function public.sheets, public.save_sheet from public,anon;
grant execute on function public.sheets, public.save_sheet to authenticated;
