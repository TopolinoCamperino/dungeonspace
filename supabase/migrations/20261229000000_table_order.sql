-- The table in order: hit points between the sessions, measures and areas seen
-- by everyone, and the portrait of the characters on their pieces.
-- Every function already used by the open pages keeps its shape.

-- Measures and areas fixed on a scene, by whoever sits at the table.
create table ds_private.marks(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns on delete cascade,
 scene uuid references ds_private.scenes on delete cascade,
 author uuid not null,sketch jsonb not null,made timestamptz not null default clock_timestamp()
);
create index marks_scene on ds_private.marks(campaign_id,scene);
alter table ds_private.marks enable row level security;
revoke all on ds_private.marks from public,anon,authenticated;
create trigger signal_marks after insert or delete on ds_private.marks for each row execute function ds_private.signal_table();

-- Only the known fields, each within its limits. The unit is the square.
create function ds_private.sketch(raw jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare spot text; x numeric; y numeric; clean jsonb;
begin
 if (raw->>'shape' in ('Raggio','Cubo','Cono','Linea','Misura') and jsonb_typeof(raw->'length')='number' and jsonb_typeof(raw->'from')='object') is not true
 then raise invalid_parameter_value;end if;
 if (raw->>'length')::numeric not between 0 and 100 then raise invalid_parameter_value;end if;
 clean:=jsonb_build_object('shape',raw->'shape','length',raw->'length');
 foreach spot in array array['from','to'] loop
  continue when spot='to' and coalesce(jsonb_typeof(raw->'to'),'null')='null';
  if (jsonb_typeof(raw->spot->'x')='number' and jsonb_typeof(raw->spot->'y')='number') is not true then raise invalid_parameter_value;end if;
  x:=(raw->spot->>'x')::numeric;y:=(raw->spot->>'y')::numeric;
  if x not between 0 and 9999 or y not between 0 and 9999 then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object(spot,jsonb_build_object('x',x,'y',y));
 end loop;
 return clean;
end $$;

-- What one is drawing, seen by who is at the table and kept nowhere.
create function public.board_sketch(cid uuid,sketch jsonb default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 perform realtime.send(jsonb_build_object('by',auth.uid(),'sketch',
  case when coalesce(jsonb_typeof(sketch),'null')<>'null' then ds_private.sketch(sketch) end),'sketch',
  'campaign:'||(select channel_id from public.campaigns where id=cid)::text,true);
end $$;

create function public.pin_sketch(cid uuid,sketch jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare made uuid; stage uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 select scene into stage from ds_private.published where campaign_id=cid;
 if not found or (select count(*) from ds_private.marks m where m.campaign_id=cid and m.scene is not distinct from stage)>=30
 then raise invalid_parameter_value;end if;
 insert into ds_private.marks(campaign_id,scene,author,sketch) values(cid,stage,auth.uid(),ds_private.sketch(sketch)) returning id into made;
 return made;
end $$;

-- Masters take away any drawing, players their own.
create function public.unpin_sketches(cid uuid,marks uuid[]) returns void
language plpgsql security definer set search_path='' as $$
declare actor text:=ds_private.campaign_role(cid);
begin
 if actor is null then raise insufficient_privilege;end if;
 delete from ds_private.marks m where m.campaign_id=cid and m.id=any(unpin_sketches.marks) and (actor<>'player' or m.author=auth.uid());
end $$;

revoke all on function ds_private.sketch from public,anon,authenticated;
revoke all on function public.board_sketch,public.pin_sketch,public.unpin_sketches from public,anon;
grant execute on function public.board_sketch,public.pin_sketch,public.unpin_sketches to authenticated;

-- The drawings of the scene at the table travel with it.
create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged;
begin
 if snapshot is null then return null;end if;
 snapshot:=snapshot||jsonb_build_object('marks',(select coalesce(jsonb_agg(m.sketch||jsonb_build_object('id',m.id,'by',m.author) order by m.made),'[]')
  from ds_private.marks m join ds_private.published p using(campaign_id)
  where m.campaign_id=cid and m.scene is not distinct from p.scene));
 -- Only masters learn which map of the manuals is in use.
 if snapshot->>'dm'='true' then
  snapshot:=snapshot||coalesce((select jsonb_build_object('library',library) from ds_private.maps
   where id=(snapshot->>'image')::uuid and library is not null),'{}');
  fog:=ds_private.fog_ground(cid);
  if fog.unit is not null then
   snapshot:=snapshot||jsonb_build_object('fog',jsonb_build_object(
    'key',fog.key,'map',fog.map_id,'unit',fog.unit,'cols',fog.cols,'rows',fog.rows,
    'ready',(select cut is not distinct from fog.key from ds_private.maps where id=fog.map_id),
    'sight',(select sight from ds_private.scenes where id=fog.scene),
    'seen',(select encode(g.tiles,'hex') from ds_private.fog g where g.scene=fog.scene and g.player is null and g.grid=concat_ws('x',fog.unit,fog.cols,fog.rows)),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.fog g
     where g.scene=fog.scene and g.player is not null and g.grid=concat_ws('x',fog.unit,fog.cols,fog.rows))));
  end if;
 end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 select id,status into sid,state from ds_private.sessions where campaign_id=cid
 and (case when fight is null then status='active' else id=(fight->>'sid')::uuid end);
 if sid is null then return snapshot;end if;
 roster:=coalesce(fight->'order',ds_private.initiative_order(cid,sid));
 current_id:=roster->((fight->>'at')::int)->>'id';
 select coalesce(jsonb_agg(r.item order by r.n),'[]') into visible
 from jsonb_array_elements(roster) with ordinality r(item,n)
 where exists(select from jsonb_array_elements(snapshot->'tokens') t where t->>'id'=r.item->>'id');
 if not visible @> jsonb_build_array(jsonb_build_object('id',current_id)) then current_id:=null;end if;
 return snapshot || jsonb_build_object('combat',jsonb_build_object(
   'sid',sid,'paused',state='paused','round',coalesce((fight->>'round')::int,0),
   'current',current_id,'moved',case when current_id is not null then coalesce((fight->>'moved')::int,0) end,
   'order',visible));
end $$;

-- The sheet of a companion is known: with it, the portrait on the piece.
create or replace function ds_private.tokens(cid uuid) returns jsonb
language sql stable set search_path='' as $$
 with b as (select * from ds_private.board_plan where campaign_id=cid),
 me as (select coalesce(ds_private.campaign_role(cid),'') in ('owner','dm') as dm),
 seen as materialized (select ds_private.fog_of(cid,auth.uid()) as fog),
 rows as (select f.*,b.positions->f.id::text as pos,coalesce(f.player=auth.uid(),false) as mine,me.dm,b.step,b.w,b.h
  from ds_private.fighters(cid) f cross join b cross join me)
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'label',i.label,'position',i.pos,'control',i.dm or i.mine,'mine',i.mine,'party',i.party,
  'size',i.size,'conditions',i.conditions,'art',i.monster->>'art',
  'state',case when i.hits is null then null when i.hits<=0 then 'down' when i.hits*2<=i.maximum then 'bloodied' else 'fine' end,
  'scene',case when i.dm then i.scene end,
  'hp',case when i.dm or i.mine then i.hp end)
  ||case when i.dm or i.mine then jsonb_build_object('maximum',i.maximum,'temp',i.temp,'ac',i.ac,'init',i.init,
   'speed',i.speed,'sheet',i.sheet)
   -- Companions read the sheets of the group: here is whose piece it is.
   when i.party then jsonb_build_object('sheet',i.sheet) else '{}' end
  ||case when i.dm and i.monster is not null then jsonb_build_object('monster',i.monster) else '{}' end
  order by i.id),'[]')
 from rows i where i.dm or ((i.mine or i.pos->>'shared'='true') and exists(
  select from seen,generate_series(0,i.size-1) dx,generate_series(0,i.size-1) dy
  where ds_private.lit(seen.fog,(i.pos->>'x')::int+dx,(i.pos->>'y')::int+dy)))
$$;

-- Without a session a master can still correct the hit points.
create or replace function ds_private.strike(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text) returns bigint
language plpgsql set search_path='' as $$
declare prev ds_private.combat; record_id bigint; target record; body jsonb; after int; shield int; lost int; marks jsonb; hidden boolean; fails int;
begin
 select * into prev from ds_private.combat where campaign_id=cid and request=rid and author=auth.uid();
 if found then
  if (prev.session_id,prev.piece_id,prev.action,prev.amount,prev.detail) is distinct from (sid,piece,kind,points,reason) then raise invalid_parameter_value;end if;
  return prev.sequence;
 end if;
 if sid is null then
  -- Between one session and the next only the hit points change.
  if kind not in ('damage','heal','temp','correction') then raise invalid_parameter_value;end if;
 elsif not exists(select from ds_private.sessions where id=sid and campaign_id=cid and status='active') then raise invalid_parameter_value;end if;
 select * into target from ds_private.fighters(cid) f where f.id=piece;
 if not found or kind is null or kind not in ('initiative','attack','damage','heal','temp','concentration','mastery','reaction','resource','correction')
 or points is null or points not between -1000 and 1000 then raise invalid_parameter_value;end if;
 marks:=target.conditions;
 if target.sheet is not null then
  select s.data into body from ds_private.sheets s where s.campaign_id=cid and s.sheet_id=target.sheet and s.revision=target.revision;
 end if;
 if kind in ('damage','heal','temp','correction') then
  if points<0 or target.hits is null then raise invalid_parameter_value;end if;
  after:=target.hits;shield:=coalesce(target.temp,0);
  if kind='damage' then
   lost:=greatest(0,points-shield);shield:=greatest(0,shield-points);after:=greatest(0,after-lost);
  elsif kind='heal' then after:=greatest(after,least(after+points,target.maximum));
  elsif kind='temp' then shield:=greatest(shield,points);
  else after:=points;end if;
  if after=0 and target.hits>0 then
   marks:=ds_private.mark(marks,'Concentrazione',false);
   if body is not null then marks:=ds_private.mark(marks,'Privo di sensi',true);end if;
  elsif after>0 and target.hits=0 then marks:=ds_private.mark(marks,'Privo di sensi',false);
  end if;
  if body is null then
   update ds_private.pieces p set hp=after,maximum=greatest(p.maximum,after),temp=shield where p.id=piece;
  else
   body:=jsonb_set(body,'{fields,PF}',to_jsonb(after::text));
   if kind in ('damage','temp') then body:=jsonb_set(body,'{fields,PF temporanei}',to_jsonb(shield::text));end if;
   if after>0 and target.hits<=0 then
    body:=jsonb_set(jsonb_set(body,'{fields,Successi contro morte}','"0"'),'{fields,Fallimenti contro morte}','"0"');
   elsif kind='damage' and after=0 and lost>0 then
    -- Too much damage kills at once. Damage while down counts as a failed save.
    fails:=case when lost-target.hits>=target.maximum then 3 when target.hits=0 then
     least(3,coalesce(ds_private.whole(body#>>'{fields,Fallimenti contro morte}'),0)+1) end;
    if fails is not null then body:=jsonb_set(body,'{fields,Fallimenti contro morte}',to_jsonb(fails::text));end if;
   end if;
   perform public.save_sheet(cid,target.sheet,target.revision,target.player,body,kind||' · '||reason);
  end if;
  if kind='damage' and points>0 and after>0 and marks @> '[{"name":"Concentrazione"}]' then
   hidden:=not target.party and not exists(select from ds_private.published where campaign_id=cid
    and positions->piece::text->>'shared'='true');
   perform ds_private.tell(cid,target.label||' è in concentrazione: serve un tiro salvezza su Costituzione con CD '
    ||least(30,greatest(10,points/2)),hidden,jsonb_build_object('kind','concentration','piece',piece,'dc',least(30,greatest(10,points/2))));
  end if;
 elsif kind='resource' then
  if body is null then raise invalid_parameter_value;end if;
  body:=jsonb_set(body,'{fields,Risorse}',to_jsonb(concat_ws(chr(10),body#>>'{fields,Risorse}',reason||' '||points)));
  perform public.save_sheet(cid,target.sheet,target.revision,target.player,body,'Risorse · '||reason);
 end if;
 if marks is distinct from target.conditions then update ds_private.pieces set conditions=marks where id=piece;end if;
 insert into ds_private.combat(campaign_id,session_id,piece_id,author,request,action,amount,detail)
 values(cid,sid,piece,auth.uid(),rid,kind,points,reason) returning sequence into record_id;
 return record_id;
end $$;

create or replace function public.table_points(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text default 'Tavolo') returns void
language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null or kind is null or kind not in ('damage','heal','temp','correction') or rid is null
  or not exists(select from ds_private.fighters(cid) f where f.id=piece and (actor<>'player' or f.player=auth.uid()))
 then raise insufficient_privilege;end if;
 if sid is null and actor='player' then raise invalid_parameter_value;end if;
 if points is null or (points<1 and kind<>'correction') then raise invalid_parameter_value;end if;
 perform ds_private.strike(cid,sid,piece,rid,kind,points,reason);
end $$;
