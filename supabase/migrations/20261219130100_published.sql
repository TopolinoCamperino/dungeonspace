create table ds_private.published(
 campaign_id uuid primary key references public.campaigns on delete cascade,
 map_id uuid not null,revision int not null, generation int not null,
 foreign key(map_id,revision) references ds_private.plans on delete cascade
);
alter table ds_private.published enable row level security;
revoke all on ds_private.published from public,anon,authenticated;

create function public.scene_version(cid uuid) returns table(mid uuid,revision int,generation int)
language sql stable security definer set search_path='' as $$
 select map_id,revision,generation from ds_private.published where campaign_id=cid and ds_private.campaign_role(cid) in ('owner','dm')
$$;

create function public.publish_plan(cid uuid,mid uuid,version int,expected int) returns int
language plpgsql security definer set search_path='' as $$
declare plan jsonb; edge jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if expected is distinct from coalesce((select generation from ds_private.published where campaign_id=cid),0) then raise exception 'Conflitto' using errcode='PT409';end if;
 select p.data into plan from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.campaign_id=cid and m.id=mid and p.revision=version and m.variant is not null and substring(m.variant from 17 for 8)=substring(m.original from 17 for 8);
 if not found then raise invalid_parameter_value;end if;
 for edge in select jsonb_array_elements(plan->'edges') loop
 if coalesce((edge->>'height')::numeric,0) not between 0.1 and 20 or coalesce((edge->>'width')::numeric,0) not between 0.05 and 1 then raise invalid_parameter_value;end if;
 end loop;
 insert into ds_private.published values(cid,mid,version,expected+1)
 on conflict(campaign_id) do update set map_id=excluded.map_id,revision=excluded.revision,generation=excluded.generation;
 return expected+1;
end $$;
revoke execute on function public.scene_version,public.publish_plan from public,anon;
grant execute on function public.scene_version,public.publish_plan to authenticated;
