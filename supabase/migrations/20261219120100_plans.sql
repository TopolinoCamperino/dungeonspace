create table ds_private.plans(
 map_id uuid references ds_private.maps on delete cascade,revision int not null,editor uuid not null,
 data jsonb not null, primary key(map_id,revision)
);
alter table ds_private.plans enable row level security;
revoke all on ds_private.plans from public,anon,authenticated;
create function public.plan_draft(cid uuid,mid uuid) returns table(revision int,data jsonb)
language sql stable security definer set search_path='' as $$
 select p.revision,p.data from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.id=mid and m.campaign_id=cid and ds_private.campaign_role(cid) in ('owner','dm')
 order by p.revision desc limit 1
$$;
create function public.save_plan(cid uuid,mid uuid,expected int,plan jsonb) returns int
language plpgsql security definer set search_path='' as $$
declare edge jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') or not exists(select from ds_private.maps where id=mid and campaign_id=cid) then raise insufficient_privilege;end if;
 if expected is distinct from coalesce((select revision from public.plan_draft(cid,mid)),0) then raise exception 'Conflitto' using errcode='PT409';end if;
 if length(plan::text)>100000 or jsonb_typeof(plan->'edges') is distinct from 'array' or jsonb_array_length(plan->'edges')>500
 or coalesce((plan->>'step')::numeric,0) not between 1 and 4096 then raise invalid_parameter_value;end if;
 for edge in select jsonb_array_elements(plan->'edges') loop
 if coalesce(edge->>'kind','') not in ('wall','door','secret','light','obstacle') or edge->'a'=edge->'b'
 or exists(select from unnest(array[edge#>>'{a,x}',edge#>>'{a,y}',edge#>>'{b,x}',edge#>>'{b,y}']) v where coalesce(v::numeric,-1) not between 0 and 4096) then raise invalid_parameter_value;end if;
 end loop;
 insert into ds_private.plans values(mid,expected+1,auth.uid(),plan);
 return expected+1;
end $$;
revoke execute on function public.plan_draft,public.save_plan from public,anon;
grant execute on function public.plan_draft,public.save_plan to authenticated;
