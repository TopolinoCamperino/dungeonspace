-- Every creature has a whole sheet: the invented ones keep what the master
-- writes, and each piece counts what it has used.
do $$
declare found text;
begin
 select c.conname into strict found from pg_constraint c where c.conrelid='ds_private.pieces'::regclass
  and pg_get_constraintdef(c.oid) like '%length((monster)::text)%';
 execute format('alter table ds_private.pieces drop constraint %I',found);
end $$;
alter table ds_private.pieces add constraint pieces_monster_check
 check(jsonb_typeof(monster)='object' and length(monster::text)<=12000);

-- Together writes the same sheet on the copies made with the piece.
create function public.save_creature(cid uuid,piece uuid,block jsonb,start int,pace int,together boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare kin text;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if jsonb_typeof(block) is distinct from 'object' or jsonb_typeof(block->'moves') is distinct from 'array'
  or length(block::text)>9000 or start not between -20 and 40 or pace not between 0 and 999 then raise invalid_parameter_value;end if;
 -- The manual speaks for its own creatures.
 select p.monster->>'kin' into kin from ds_private.pieces p
 where p.campaign_id=cid and p.id=piece and p.monster is not null and not p.monster ? 'entry';
 if not found then raise invalid_parameter_value;end if;
 update ds_private.pieces p set monster=(p.monster-'init'-'speed')
  ||jsonb_strip_nulls(jsonb_build_object('init',start,'speed',pace))||jsonb_build_object('block',block)
 where p.campaign_id=cid and (p.id=piece or (together and p.monster->>'kin'=kin));
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- How much of something is spent. Without a name everything comes back.
create function public.use_creature(cid uuid,piece uuid,name text,spent int) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if spent is null or spent not between 0 and 99 or length(name) not between 1 and 200 then raise invalid_parameter_value;end if;
 update ds_private.pieces p set monster=case when name is null then p.monster-'used'
  else p.monster||jsonb_build_object('used',(coalesce(p.monster->'used','{}')-name)
   ||case when spent=0 then '{}' else jsonb_build_object(name,spent) end) end
 where p.campaign_id=cid and p.id=piece and p.monster is not null;
 if not found then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- Legendary actions come back when the turn of the creature starts.
create function ds_private.renew_legendary() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update ds_private.pieces p set monster=p.monster #- '{used,Azioni leggendarie}'
 where p.campaign_id=new.campaign_id and p.monster#>'{used,Azioni leggendarie}' is not null
  and p.id=(new.encounter->'order'->((new.encounter->>'at')::int)->>'id')::uuid;
 return null;
end $$;
create trigger renew_legendary after update of encounter on ds_private.published
for each row when (new.encounter is not null and (old.encounter->'at' is distinct from new.encounter->'at'
 or old.encounter->'round' is distinct from new.encounter->'round')) execute function ds_private.renew_legendary();

revoke all on function ds_private.renew_legendary from public,anon,authenticated;
revoke all on function public.save_creature,public.use_creature from public,anon,authenticated;
grant execute on function public.save_creature,public.use_creature to authenticated;
