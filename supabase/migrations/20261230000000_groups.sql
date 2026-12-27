-- Several pieces at once, and the attack that takes everyone inside an area.
-- Every function already used by the open pages keeps its shape.

-- The saves of up to forty targets travel with the roll.
do $$ declare rule text; begin
 select conname into strict rule from pg_constraint where conrelid='ds_private.messages'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%length((detail)::text)%';
 execute format('alter table ds_private.messages drop constraint %I',rule);
end $$;
alter table ds_private.messages add constraint messages_detail_check check(length(detail::text)<=16000);

-- The pieces chosen by a master walk together, keeping their places.
create function public.group_pieces(cid uuid,scene int,pieces uuid[],action text,dx int default 0,dy int default 0) returns void
language plpgsql security definer set search_path='' as $$
declare board ds_private.board_plan; fight jsonb; who record; pos jsonb; nx int; ny int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found or board.generation is distinct from scene then raise exception 'Scena cambiata' using errcode='PT409';end if;
 if (cardinality(pieces) between 1 and 40 and action in ('move','show','hide','remove') and dx between -9999 and 9999 and dy between -9999 and 9999) is not true
 then raise invalid_parameter_value;end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 if action='move' and exists(select from ds_private.sessions s where s.id=(fight->>'sid')::uuid and s.status<>'active')
 then raise insufficient_privilege;end if;
 for who in select f.id,f.size from ds_private.fighters(cid) f where f.id=any(pieces) and board.positions ? f.id::text loop
  pos:=board.positions->who.id::text;
  if action='remove' then
   if fight->'order' @> jsonb_build_array(jsonb_build_object('id',who.id)) then raise exception 'La pedina è nello scontro' using errcode='PT409';end if;
   board.positions:=board.positions-who.id::text;
  elsif action='move' then
   nx:=(pos->>'x')::int+dx;ny:=(pos->>'y')::int+dy;
   if nx<0 or ny<0 or (nx+who.size)*board.step>board.w or (ny+who.size)*board.step>board.h
    or exists(select from ds_private.standing(cid,board.positions,pieces) t
     where nx<t.x+t.size and t.x<nx+who.size and ny<t.y+t.size and t.y<ny+who.size)
   then raise exception 'Il gruppo non passa' using errcode='PT422';end if;
   board.positions:=jsonb_set(board.positions,array[who.id::text],pos||jsonb_build_object('x',nx,'y',ny));
  else board.positions:=jsonb_set(board.positions,array[who.id::text,'shared'],to_jsonb(action='show'));end if;
 end loop;
 update ds_private.published set positions=board.positions,board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- The same hit points to everyone who has some, once for each request.
create function public.group_points(cid uuid,sid uuid,rid uuid,pieces uuid[],kind text,points int) returns void
language plpgsql security definer set search_path='' as $$
declare who record; first boolean:=true;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if (rid is not null and cardinality(pieces) between 1 and 40 and kind in ('damage','heal','temp','correction') and points>=case when kind='correction' then 0 else 1 end) is not true
 then raise invalid_parameter_value;end if;
 if exists(select from ds_private.combat where campaign_id=cid and request=rid and author=auth.uid()) then return;end if;
 for who in select f.id from ds_private.fighters(cid) f where f.id=any(pieces) and f.hits is not null order by f.id loop
  perform ds_private.strike(cid,sid,who.id,case when first then rid else gen_random_uuid() end,kind,points,'Tavolo');
  first:=false;
 end loop;
end $$;

create function public.group_condition(cid uuid,pieces uuid[],name text,present boolean,note text default null,turns int default null) returns void
language plpgsql security definer set search_path='' as $$
declare piece uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if (cardinality(pieces) between 1 and 40) is not true then raise invalid_parameter_value;end if;
 foreach piece in array pieces loop perform public.board_condition(cid,piece,name,present,note,turns);end loop;
end $$;

-- One roll of damage for everyone inside. Each target then makes its own save.
create function public.area_roll(cid uuid,rid uuid,label text,formula text,ability text,dc int,half boolean,targets uuid[],
 harm_type text default null,piece uuid default null,hidden boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare old ds_private.messages; seen jsonb; who jsonb; rolled jsonb; info jsonb; dm boolean;
begin
 perform 1 from public.campaigns where id=cid for update;
 dm:=ds_private.campaign_role(cid) in ('owner','dm');
 if dm is null then raise insufficient_privilege;end if;
 select * into old from ds_private.messages where campaign_id=cid and request=rid and author=auth.uid();
 if found then return old.result||jsonb_build_object('detail',old.detail);end if;
 label:=btrim(label);
 if (rid is not null and hidden is not null and half is not null and length(label) between 1 and 120 and dc between 1 and 60
  and ability in ('Forza','Destrezza','Costituzione','Intelligenza','Saggezza','Carisma') and cardinality(targets) between 1 and 40) is not true
  or length(harm_type)>60 then raise invalid_parameter_value;end if;
 seen:=ds_private.tokens(cid);
 select t into who from jsonb_array_elements(seen) t where t->>'id'=piece::text;
 if (piece is not null and (who is null or not (who->>'control')::boolean))
  or exists(select from unnest(targets) a(id) where not exists(select from jsonb_array_elements(seen) t
   where t->>'id'=a.id::text and jsonb_typeof(t->'position')='object'))
 then raise insufficient_privilege;end if;
 -- What a hidden piece does stays with the masters.
 if dm and who is not null and not coalesce((who#>>'{position,shared}')::boolean,(who->>'party')::boolean) then hidden:=true;end if;
 rolled:=ds_private.throw_dice(formula);
 info:=jsonb_strip_nulls(jsonb_build_object('kind','damage','formula',formula,'piece',piece,'who',who->>'label','type',harm_type,
  'area',jsonb_build_object('ability',ability,'dc',dc,'half',half,
   'targets',(select jsonb_agg(distinct a.id) from unnest(targets) a(id)),'saves','{}'::jsonb)));
 insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result,detail)
 values(cid,auth.uid(),rid,label,hidden,'normal',rolled,info);
 return rolled||jsonb_build_object('detail',info);
end $$;

-- Masters roll for anyone, players for their character. A save is rolled once.
create function public.area_saves(cid uuid,author uuid,request uuid,saves jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare m ds_private.messages; actor text; one jsonb; rolled jsonb; total int; made jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null then raise insufficient_privilege;end if;
 select * into m from ds_private.messages x where x.campaign_id=cid and x.author=area_saves.author and x.request=area_saves.request;
 if (m.detail ? 'area' and jsonb_typeof(saves)='array' and jsonb_array_length(saves) between 1 and 40) is not true then raise invalid_parameter_value;end if;
 made:=m.detail#>'{area,saves}';
 for one in select * from jsonb_array_elements(saves) loop
  if (m.detail#>'{area,targets}' ? (one->>'id') and jsonb_typeof(one->'bonus')='number') is not true then raise invalid_parameter_value;end if;
  if (one->>'bonus')::numeric not between -20 and 40 or (one->>'bonus')::numeric%1<>0 then raise invalid_parameter_value;end if;
  if actor='player' and not exists(select from ds_private.fighters(cid) f where f.id::text=one->>'id' and f.player=auth.uid())
  then raise insufficient_privilege;end if;
  continue when made ? (one->>'id');
  rolled:=ds_private.throw_dice('1d20',coalesce(one->>'style','normal'));
  total:=(rolled->>'total')::int+(one->>'bonus')::int;
  made:=made||jsonb_build_object(one->>'id',jsonb_build_object('die',rolled->'natural','total',total,'ok',total>=(m.detail#>>'{area,dc}')::int));
 end loop;
 update ds_private.messages x set detail=jsonb_set(x.detail,'{area,saves}',made)
 where x.campaign_id=cid and x.author=area_saves.author and x.request=area_saves.request;
end $$;

-- The damage to each target as the master has decided, all together.
create function public.area_apply(cid uuid,sid uuid,author uuid,request uuid,shares jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare m ds_private.messages; one record; full_points int; points int; done jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into m from ds_private.messages x where x.campaign_id=cid and x.author=area_apply.author and x.request=area_apply.request;
 if (m.detail ? 'area' and jsonb_typeof(shares)='object') is not true then raise invalid_parameter_value;end if;
 full_points:=(m.result->>'total')::int;done:=coalesce(m.detail->'applied','{}');
 for one in select e.key,e.value,f.hits from jsonb_each_text(shares) e left join ds_private.fighters(cid) f on f.id::text=e.key order by e.key loop
  if (m.detail#>'{area,targets}' ? one.key and one.value in ('full','half','double','none')) is not true then raise invalid_parameter_value;end if;
  continue when done ? one.key or one.hits is null;
  points:=least(1000,greatest(0,case one.value when 'none' then 0 when 'half' then full_points/2 when 'double' then full_points*2 else full_points end));
  if points>0 then perform ds_private.strike(cid,sid,one.key::uuid,gen_random_uuid(),'damage',points,left(m.content,200));end if;
  done:=done||jsonb_build_object(one.key,points);
 end loop;
 update ds_private.messages x set detail=x.detail||jsonb_build_object('applied',done)
 where x.campaign_id=cid and x.author=area_apply.author and x.request=area_apply.request;
end $$;

-- A player reads only the targets in sight, and how the save of the others ended.
create function ds_private.area_seen(detail jsonb,seen jsonb) returns jsonb
language sql immutable set search_path='' as $$
 with t as (select e->>'id' as id,(e->>'mine')::boolean as mine from jsonb_array_elements(seen) e)
 select detail||jsonb_build_object('area',(detail->'area')||jsonb_build_object(
   'targets',(select coalesce(jsonb_agg(a.id),'[]') from jsonb_array_elements_text(detail#>'{area,targets}') a(id) join t using(id)),
   'saves',(select coalesce(jsonb_object_agg(s.key,case when t.mine then s.value else jsonb_build_object('ok',s.value->'ok') end),'{}')
    from jsonb_each(detail#>'{area,saves}') s join t on t.id=s.key)))
  ||case when detail ? 'applied' then jsonb_build_object('applied',(select coalesce(jsonb_object_agg(s.key,s.value),'{}')
    from jsonb_each(detail->'applied') s join t on t.id=s.key)) else '{}' end
$$;

create or replace function public.messages(cid uuid) returns table(sender uuid,request uuid,sent timestamptz,content text,
 whispered boolean,mode text,result jsonb,detail jsonb,name text)
language sql stable security definer set search_path='' as $$
 with me as materialized (select ds_private.campaign_role(cid) as role),
 last as materialized (
  select m.* from ds_private.messages m,me where m.campaign_id=cid and me.role is not null
  and (not m.whispered or m.author=auth.uid() or me.role in ('owner','dm'))
  order by m.sent desc,m.request limit 100
 ),
 seen as materialized (select case when me.role='player' and exists(select from last where last.detail ? 'area') then ds_private.tokens(cid) end as pieces from me)
 select m.author,m.request,m.sent,m.content,m.whispered,m.mode,m.result,
  case when seen.pieces is not null and m.detail ? 'area' then ds_private.area_seen(m.detail,seen.pieces) else m.detail end,p.display_name
 from last m cross join seen left join public.profiles p on p.id=m.author
 order by m.sent desc,m.request
$$;

revoke all on function ds_private.area_seen from public,anon,authenticated;
revoke all on function public.group_pieces,public.group_points,public.group_condition,public.area_roll,public.area_saves,public.area_apply from public,anon;
grant execute on function public.group_pieces,public.group_points,public.group_condition,public.area_roll,public.area_saves,public.area_apply to authenticated;
