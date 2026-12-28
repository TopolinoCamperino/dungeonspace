-- Walls found by the page need more room than those drawn by hand.
create or replace function public.save_plan(cid uuid,mid uuid,expected int,plan jsonb) returns int
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') or not exists(select from ds_private.maps where id=mid and campaign_id=cid) then raise insufficient_privilege;end if;
 if expected is distinct from coalesce((select revision from public.plan_draft(cid,mid)),0) then raise exception 'Conflitto' using errcode='PT409';end if;
 if length(plan::text)>300000 or coalesce((plan->>'step')::numeric,0) not between 1 and 4096
 or not ds_private.good_edges(plan->'edges') then raise invalid_parameter_value;end if;
 insert into ds_private.plans values(mid,expected+1,auth.uid(),plan);
 return expected+1;
end $$;

create function ds_private.good_edges(edges jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(edges) is distinct from 'array' then return false;end if;
 return jsonb_array_length(edges)<=1500 and not exists(
  select from jsonb_array_elements(edges) edge
  where coalesce(edge->>'kind','') not in ('wall','door','secret','light','obstacle') or edge->'a'=edge->'b'
  or exists(select from unnest(array[edge#>>'{a,x}',edge#>>'{a,y}',edge#>>'{b,x}',edge#>>'{b,y}']) v where coalesce(v::numeric,-1) not between 0 and 4096));
end $$;
revoke all on function ds_private.good_edges from public,anon,authenticated;

-- What the page proposed for a map, next to the draft that a master made of it.
-- The latest draft of the same map tells the corrections: together they are the
-- examples to improve the search. They go away with the map.
create table ds_private.wall_proposals(
 map_id uuid not null,revision int not null,author uuid not null,made timestamptz not null default now(),
 engine int not null check(engine between 1 and 10000),step numeric not null check(step between 1 and 4096),
 clicks jsonb not null,edges jsonb not null,
 primary key(map_id,revision),foreign key(map_id,revision) references ds_private.plans on delete cascade
);
alter table ds_private.wall_proposals enable row level security;
revoke all on ds_private.wall_proposals from public,anon,authenticated;

create function public.keep_proposal(cid uuid,mid uuid,version int,proposal jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') or not exists(
  select from ds_private.plans p join ds_private.maps m on m.id=p.map_id
  where m.id=mid and m.campaign_id=cid and p.revision=version and p.editor=auth.uid()) then raise insufficient_privilege;end if;
 if length(proposal::text)>300000 or not ds_private.good_edges(proposal->'edges')
 or jsonb_typeof(proposal->'clicks') is distinct from 'array' or jsonb_array_length(proposal->'clicks')>10
 or exists(select from jsonb_array_elements(proposal->'clicks') c
  where coalesce((c->>'x')::numeric,-1) not between 0 and 4096 or coalesce((c->>'y')::numeric,-1) not between 0 and 4096)
 then raise invalid_parameter_value;end if;
 insert into ds_private.wall_proposals(map_id,revision,author,engine,step,clicks,edges)
 values(mid,version,auth.uid(),(proposal->>'engine')::int,(proposal->>'step')::numeric,proposal->'clicks',proposal->'edges')
 on conflict do nothing;
end $$;
revoke execute on function public.keep_proposal from public,anon;
grant execute on function public.keep_proposal to authenticated;
