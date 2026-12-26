-- The table plays a whole session: creatures without a sheet, walks of many
-- cells, rolls with a meaning, conditions, death saves, loot and names.
-- Every function already used by the open pages keeps its shape.

-- A piece shows either a sheet or a creature that lives only on the table.
alter table ds_private.pieces
 alter column sheet drop not null,
 add column label text check(length(btrim(label)) between 1 and 80),
 add column monster jsonb check(jsonb_typeof(monster)='object' and length(monster::text)<=4000),
 add column hp int check(hp between 0 and 9999),
 add column maximum int check(maximum between 1 and 9999),
 add column temp int not null default 0 check(temp between 0 and 9999),
 add column size int not null default 1 check(size between 1 and 4),
 add column conditions jsonb not null default '[]' check(jsonb_typeof(conditions)='array' and length(conditions::text)<=4000),
 add check((sheet is null)=(monster is not null)),
 add check(monster is null or (label is not null and hp is not null and maximum is not null));

create function ds_private.whole(raw text) returns int
language sql immutable set search_path='' as $$
 select substring(raw from '^\s*([+-]?[0-9]{1,4})(?:[^0-9]|$)')::int
$$;

-- Sheets and creatures under the same names.
create function ds_private.fighters(cid uuid) returns table(id uuid,scene text,sheet uuid,revision int,player uuid,party boolean,
 label text,hp text,hits int,maximum int,temp int,ac int,init int,speed int,size int,conditions jsonb,monster jsonb)
language sql stable set search_path='' as $$
 with latest as (
  select distinct on (s.sheet_id) s.sheet_id,s.revision,s.player,s.personal,s.data->'fields' as f
  from ds_private.sheets s where s.campaign_id=cid order by s.sheet_id,s.revision desc
 )
 select p.id,p.scene,p.sheet,s.revision,s.player,coalesce(s.personal,false),
  coalesce(p.label,s.f->>'Nome'),
  coalesce(p.hp::text,s.f->>'PF'),
  coalesce(p.hp,ds_private.whole(s.f->>'PF')),
  coalesce(p.maximum,ds_private.whole(s.f->>'PF massimi')),
  case when p.monster is null then greatest(0,ds_private.whole(s.f->>'PF temporanei')) else p.temp end,
  coalesce(ds_private.whole(p.monster->>'ac'),ds_private.whole(s.f->>'CA')),
  coalesce(ds_private.whole(p.monster->>'init'),ds_private.whole(s.f->>'Iniziativa'),
   floor((ds_private.whole(s.f->>'Destrezza')-10)/2.0)::int,0),
  case when p.monster is not null then ds_private.whole(p.monster->>'speed')
   when s.f->>'Unità di misura'='ft' or s.f->>'Velocità' ~* '(ft|feet)' then ds_private.whole(s.f->>'Velocità')
   else round(ds_private.whole(s.f->>'Velocità')*10/3.0/5)::int*5 end,
  case when p.monster is not null then p.size
   else case s.f->>'Taglia' when 'Grande' then 2 when 'Enorme' then 3 when 'Mastodontica' then 4 else 1 end end,
  p.conditions,p.monster
 from ds_private.pieces p left join latest s on s.sheet_id=p.sheet
 where p.campaign_id=cid and (p.monster is not null or s.sheet_id is not null)
$$;

-- The characters look around: from where they are, and from every step of a
-- walk. Walls and closed doors stop the eye. What is discovered stays so.
create function ds_private.look(cid uuid,spots jsonb) returns void
language plpgsql set search_path='' as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid); known ds_private.fogged; reach int; fresh int[];
begin
 select s.sight into reach from ds_private.scenes s where s.id=f.scene;
 if f.unit is null or coalesce(reach,0)=0 or jsonb_array_length(spots)=0 then return;end if;
 known:=ds_private.fog_of(cid,null);
 with eyes as materialized (
  select distinct (e->>0)::float8 as x,(e->>1)::float8 as y from jsonb_array_elements(spots) e
 ), walls as materialized (
  select lseg(point((e#>>'{a,x}')::float8/f.step,(e#>>'{a,y}')::float8/f.step),
   point((e#>>'{b,x}')::float8/f.step,(e#>>'{b,y}')::float8/f.step)) as edge
  from ds_private.board_plan b cross join jsonb_array_elements(b.edges) with ordinality t(e,n)
  where b.campaign_id=cid and e->>'kind' in ('wall','door','secret') and e->>'visual' is distinct from 'false'
  and not ((n-1)::int=any(b.opened))
 ), near as materialized (
  select eyes.*,array(select edge from walls where box(edge[0],edge[1]) && box(point(eyes.x-reach,eyes.y-reach),point(eyes.x+reach,eyes.y+reach))) as edges
  from eyes
 ), cells as (
  select n.x as ex,n.y as ey,n.edges,cx,cy from near n
  cross join generate_series(greatest(0,floor(n.x-reach)::int),least(f.cols*f.unit-1,floor(n.x+reach)::int)) cx
  cross join generate_series(greatest(0,floor(n.y-reach)::int),least(f.rows*f.unit-1,floor(n.y+reach)::int)) cy
  where (cx+0.5-n.x)^2+(cy+0.5-n.y)^2<=(reach+0.5)^2 and not ds_private.lit(known,cx,cy)
 )
 select array_agg(distinct cy/f.unit*f.cols+cx/f.unit) into fresh from cells
 where exists(
  select from (values(0.5,0.5),(0.15,0.15),(0.85,0.15),(0.15,0.85),(0.85,0.85)) corner(dx,dy)
  where not exists(select from unnest(edges) w where w ?# lseg(point(ex,ey),point(cx+dx,cy+dy))));
 if fresh is not null then perform ds_private.uncover(f,cid,null,fresh,true);end if;
end $$;

create function ds_private.look_around() returns trigger
language plpgsql security definer set search_path='' as $$
declare spots jsonb;
begin
 select jsonb_agg(jsonb_build_array((new.positions->t.id::text->>'x')::int+t.size/2.0,(new.positions->t.id::text->>'y')::int+t.size/2.0))
 into spots from ds_private.fighters(new.campaign_id) t
 where t.party and new.positions ? t.id::text and (old.opened is distinct from new.opened or old.scene is distinct from new.scene
  or old.positions->t.id::text->'x' is distinct from new.positions->t.id::text->'x'
  or old.positions->t.id::text->'y' is distinct from new.positions->t.id::text->'y');
 if spots is not null then perform ds_private.look(new.campaign_id,spots);end if;
 return null;
end $$;
create trigger a_look after update of positions,opened,scene on ds_private.published
for each row when (old.positions is distinct from new.positions or old.opened is distinct from new.opened)
execute function ds_private.look_around();

-- What the caller may know of the pieces on the published map.
create function ds_private.tokens(cid uuid) returns jsonb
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
   'speed',i.speed,'sheet',i.sheet) else '{}' end
  ||case when i.dm and i.monster is not null then jsonb_build_object('monster',i.monster) else '{}' end
  order by i.id),'[]')
 from rows i where i.dm or ((i.mine or i.pos->>'shared'='true') and exists(
  select from seen,generate_series(0,i.size-1) dx,generate_series(0,i.size-1) dy
  where ds_private.lit(seen.fog,(i.pos->>'x')::int+dx,(i.pos->>'y')::int+dy)))
$$;

create or replace function ds_private.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 dm boolean:=ds_private.campaign_role(cid) in ('owner','dm');
 board ds_private.board_plan;
 image_id uuid; png text; fog ds_private.fogged; walls jsonb;
begin
 if dm is null then raise insufficient_privilege;end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found then return null;end if;
 if dm then
  image_id:=board.map_id;
  if known_image is distinct from image_id then png:=public.map_image(cid,board.map_id);end if;
 else
  fog:=ds_private.fog_of(cid,auth.uid());
  if fog.tiles is not null then image_id:=fog.key;
  else
   select v.image_key into image_id from ds_private.views v
   where v.campaign_id=cid and v.player=auth.uid() and v.generation=board.generation;
   if not found then return null;end if;
   if known_image is distinct from image_id then png:=public.player_view(cid);end if;
  end if;
  walls:=ds_private.known_walls(fog,board.edges,board.opened);
 end if;
 return jsonb_build_object('dm',dm,'version',board.board_version,'generation',board.generation,
  'image',image_id,'png',png,'width',board.w,'height',board.h,'step',board.step,'tokens',ds_private.tokens(cid),
  'edges',case when dm then board.edges else walls->'edges' end,
  'opened',case when dm then to_jsonb(board.opened) else walls->'opened' end)
  ||case when fog.tiles is null then '{}' else jsonb_build_object('fog',jsonb_build_object(
   'key',fog.key,'map',fog.map_id,'unit',fog.unit,'cols',fog.cols,'rows',fog.rows,'seen',encode(fog.tiles,'hex'))) end;
end $$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged;
begin
 if snapshot is null then return null;end if;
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

-- The first cell of a way that a wall closes. The first cell is the start.
create function ds_private.wall_on_way(edges jsonb,opened int[],step numeric,way jsonb,size int) returns int
language sql immutable set search_path='' as $$
 with walls as materialized (
  select lseg(point((e#>>'{a,x}')::float8,(e#>>'{a,y}')::float8),point((e#>>'{b,x}')::float8,(e#>>'{b,y}')::float8)) as edge
  from jsonb_array_elements(edges) with ordinality seg(e,n)
  where e->>'kind'<>'light' and e->>'physical' is distinct from 'false' and not ((n-1)::int=any(opened))
 ), cells as (
  select n,(c->>0)::int as x,(c->>1)::int as y,
   lag((c->>0)::int) over(order by n) as px,lag((c->>1)::int) over(order by n) as py
  from jsonb_array_elements(way) with ordinality t(c,n)
 ), squares as (
  select n,x+dx as x,y+dy as y,px+dx as px,py+dy as py,dx,dy
  from cells cross join generate_series(0,size-1) dx cross join generate_series(0,size-1) dy where px is not null
 ), paths as (
  select n,lseg(point((px+0.5)*step,(py+0.5)*step),point((x+0.5)*step,(y+0.5)*step)) as path from squares
  -- A large creature cannot stand across a wall.
  union all select n,lseg(point((x-0.5)*step,(y+0.5)*step),point((x+0.5)*step,(y+0.5)*step)) from squares where dx>0
  union all select n,lseg(point((x+0.5)*step,(y-0.5)*step),point((x+0.5)*step,(y+0.5)*step)) from squares where dy>0
 )
 select min(p.n)::int from paths p join walls w on p.path ?# w.edge or (p.path)[1] <@ w.edge
$$;

-- Defeated creatures leave their cells free. Pieces of other scenes do not count.
create function ds_private.standing(cid uuid,positions jsonb,skip uuid[]) returns table(x int,y int,size int,party boolean)
language sql stable set search_path='' as $$
 select (positions->f.id::text->>'x')::int,(positions->f.id::text->>'y')::int,f.size,f.party
 from ds_private.fighters(cid) f where positions ? f.id::text and f.id<>all(skip)
 and not (f.monster is not null and f.hits=0)
$$;

-- Same rules as before. A creature without a sheet belongs to the masters.
create or replace function ds_private.board_action(cid uuid,expected uuid,action text,piece uuid default null,
 cx int default null,cy int default null,door int default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 dm boolean; board ds_private.board_plan; pos jsonb; k text:=piece::text; who record;
begin
 perform 1 from public.campaigns where id=cid for update;
 dm:=ds_private.campaign_role(cid) in ('owner','dm');
 if dm is null then raise insufficient_privilege; end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found or board.board_version is distinct from expected then
  raise exception 'Scena cambiata' using errcode='PT409';end if;
 if action='door' and dm then
  if door is null or door<0 or coalesce(board.edges->door->>'kind','') not in ('door','secret')
  then raise invalid_parameter_value;end if;
  board.opened:=case when door=any(board.opened) then array_remove(board.opened,door)
    else array_append(board.opened,door) end;
 else
  select * into who from ds_private.fighters(cid) f where f.id=piece;
  pos:=board.positions->k;
  if who.id is null or (not dm and (who.player is distinct from auth.uid() or pos is null or action is distinct from 'move'))
  then raise insufficient_privilege;end if;
  if dm and action='remove' and pos is not null then
   board.positions:=board.positions-k;
  elsif dm and action='share' and pos is not null then
   board.positions:=jsonb_set(board.positions,array[k,'shared'],to_jsonb(not (pos->>'shared')::boolean));
  elsif action='move' then
   if cx is null or cy is null or cx<0 or cy<0 or (cx+who.size+0.0)*board.step>board.w or (cy+who.size+0.0)*board.step>board.h
   then raise invalid_parameter_value;end if;
   if pos is not null then
    if abs(cx-(pos->>'x')::int)+abs(cy-(pos->>'y')::int)<>1 then raise invalid_parameter_value;end if;
    if not dm and not (select ds_private.lit(f,(pos->>'x')::int,(pos->>'y')::int) and ds_private.lit(f,cx,cy)
      from ds_private.fog_of(cid,auth.uid()) f)
    then raise invalid_parameter_value;end if;
   end if;
   if exists(select from ds_private.standing(cid,board.positions,array[piece]) t
     where cx<t.x+t.size and t.x<cx+who.size and cy<t.y+t.size and t.y<cy+who.size)
    or ds_private.wall_on_way(board.edges,board.opened,board.step,jsonb_build_array(
      jsonb_build_array(coalesce((pos->>'x')::int,cx),coalesce((pos->>'y')::int,cy)),jsonb_build_array(cx,cy)),who.size) is not null
   then raise invalid_parameter_value;end if;
   board.positions:=jsonb_set(board.positions,array[k],jsonb_build_object('x',cx,'y',cy,
      'shared',coalesce((pos->>'shared')::boolean,false)));
  else raise invalid_parameter_value;end if;
 end if;
 update ds_private.published set positions=board.positions,opened=board.opened,board_version=gen_random_uuid()
 where campaign_id=cid;
end $$;

-- A whole walk at once. Diagonals cost as one cell. The walk ends before the
-- first obstacle and tells how many steps were made.
create function public.board_walk(cid uuid,scene int,piece uuid,way jsonb) returns int
language plpgsql security definer set search_path='' as $$
declare
 dm boolean; board ds_private.board_plan; pos jsonb; who record; fight jsonb; c jsonb; before jsonb;
 cell int[]; good int:=0; closed int; seen ds_private.fogged; last jsonb; n int:=0; crowded boolean; hostile boolean;
begin
 perform 1 from public.campaigns where id=cid for update;
 dm:=ds_private.campaign_role(cid) in ('owner','dm');
 if dm is null then raise insufficient_privilege;end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found or board.generation is distinct from scene then raise exception 'Scena cambiata' using errcode='PT409';end if;
 select * into who from ds_private.fighters(cid) f where f.id=piece;
 pos:=board.positions->piece::text;
 if who.id is null or pos is null or (not dm and who.player is distinct from auth.uid()) then raise insufficient_privilege;end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 if fight is not null and (not exists(select from ds_private.sessions where id=(fight->>'sid')::uuid and status='active')
  or (not dm and piece::text is distinct from (fight->'order'->((fight->>'at')::int)->>'id')))
 then raise insufficient_privilege;end if;
 if jsonb_typeof(way) is distinct from 'array' or jsonb_array_length(way) not between 2 and 200
  or way->0 is distinct from jsonb_build_array(pos->'x',pos->'y') then raise exception 'Pedina spostata' using errcode='PT409';end if;
 if not dm then
  seen:=ds_private.fog_of(cid,auth.uid());
  if seen.tiles is null and seen.zones is null then raise insufficient_privilege;end if;
 end if;
 for c in select value from jsonb_array_elements(way) loop
  if jsonb_typeof(c) is distinct from 'array' or c::text !~ '^\[[0-9]{1,4}, [0-9]{1,4}\]$' then raise invalid_parameter_value;end if;
  cell:=array[(c->>0)::int,(c->>1)::int];n:=n+1;
  if n>1 and greatest(abs(cell[1]-(before->>0)::int),abs(cell[2]-(before->>1)::int))<>1 then raise invalid_parameter_value;end if;
  if (cell[1]+who.size)*board.step>board.w or (cell[2]+who.size)*board.step>board.h then raise invalid_parameter_value;end if;
  before:=c;
 end loop;
 closed:=coalesce(ds_private.wall_on_way(board.edges,board.opened,board.step,way,who.size),n+1);
 for i in 2..closed-1 loop
  cell:=array[(way->(i-1)->>0)::int,(way->(i-1)->>1)::int];
  exit when not dm and not ds_private.lit(seen,cell[1],cell[2]);
  -- One goes past companions, never past the others, and stops only on free cells.
  select bool_or(true),bool_or(t.party<>who.party) into crowded,hostile from ds_private.standing(cid,board.positions,array[piece]) t
   where cell[1]<t.x+t.size and t.x<cell[1]+who.size and cell[2]<t.y+t.size and t.y<cell[2]+who.size;
  exit when hostile;
  if crowded is null then good:=i-1;last:=way->(i-1);end if;
 end loop;
 if good=0 then raise exception 'Passaggio chiuso' using errcode='PT422';end if;
 -- The last step looks around by itself, like every other change of place.
 if who.party and good>1 then
  perform ds_private.look(cid,(select jsonb_agg(jsonb_build_array((way->i->>0)::int+who.size/2.0,(way->i->>1)::int+who.size/2.0))
   from generate_series(1,good-1) i));
 end if;
 update ds_private.published set board_version=gen_random_uuid(),
  positions=jsonb_set(positions,array[piece::text],pos||jsonb_build_object('x',last->0,'y',last->1)),
  encounter=case when encounter->'order'->((encounter->>'at')::int)->>'id'=piece::text
   then encounter||jsonb_build_object('moved',coalesce((encounter->>'moved')::int,0)+good) else encounter end
 where campaign_id=cid;
 return good;
end $$;

-- A master puts one or more pieces near a cell, whatever the distance.
create function public.board_place(cid uuid,scene int,pieces uuid[],cx int,cy int) returns void
language plpgsql security definer set search_path='' as $$
declare board ds_private.board_plan; who record; spot record; piece uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found or board.generation is distinct from scene then raise exception 'Scena cambiata' using errcode='PT409';end if;
 if cx is null or cy is null or cardinality(pieces) not between 1 and 40 then raise invalid_parameter_value;end if;
 if exists(select from ds_private.published p join ds_private.sessions s on s.id=(p.encounter->>'sid')::uuid
  where p.campaign_id=cid and s.status<>'active') then raise insufficient_privilege;end if;
 board.positions:=coalesce((select jsonb_object_agg(key,value) from jsonb_each(board.positions) where key<>all(pieces::text[])),'{}');
 foreach piece in array pieces loop
  select * into who from ds_private.fighters(cid) f where f.id=piece;
  if who.id is null then raise invalid_parameter_value;end if;
  select c.x,c.y into spot from (
   select a.x,b.y,greatest(abs(a.x-cx),abs(b.y-cy)) as far,(a.x-cx)^2+(b.y-cy)^2 as wide
   from generate_series(greatest(0,cx-6),cx+6) a(x) cross join generate_series(greatest(0,cy-6),cy+6) b(y)
   where (a.x+who.size)*board.step<=board.w and (b.y+who.size)*board.step<=board.h
   and not exists(select from ds_private.standing(cid,board.positions,'{}') t
    where a.x<t.x+t.size and t.x<a.x+who.size and b.y<t.y+t.size and t.y<b.y+who.size)
   order by far,wide,b.y,a.x limit 60
  ) c where c.far=0 or ds_private.wall_on_way(board.edges,board.opened,board.step,
   jsonb_build_array(jsonb_build_array(cx,cy),jsonb_build_array(c.x,c.y)),who.size) is null
  order by c.far,c.wide,c.y,c.x limit 1;
  if not found then raise exception 'Nessuna casella libera' using errcode='PT422';end if;
  board.positions:=board.positions||jsonb_build_object(piece,jsonb_build_object('x',spot.x,'y',spot.y,'shared',
   coalesce((select (p.positions->piece::text->>'shared')::boolean from ds_private.published p where p.campaign_id=cid),who.party)));
 end loop;
 update ds_private.published set positions=board.positions,board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- Creatures from a manual, or invented on the spot. Copies get a number.
create function public.add_creatures(cid uuid,name text,copies int,sheet jsonb,hits int,footprint int default 1) returns uuid[]
language plpgsql security definer set search_path='' as $$
declare base text:=btrim(name); made uuid[]:='{}'; one uuid; n int; present int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if copies is null or copies not between 1 and 20 or base is null or length(base) not between 1 and 74
  or jsonb_typeof(sheet) is distinct from 'object' or hits is null or hits<1
  or coalesce(sheet->>'art','') !~ '^([^\\]*/tokens/[^\\]+\.webp)?$' or coalesce(sheet->>'art','') like '%..%'
  or (select count(*) from ds_private.pieces where campaign_id=cid)+copies>300 then raise invalid_parameter_value;end if;
 select count(*),max(ds_private.whole(substring(p.label from length(base)+2))) into present,n
 from ds_private.pieces p where p.campaign_id=cid and p.monster is not null
 and (p.label=base or (left(p.label,length(base)+1)=base||' ' and substring(p.label from length(base)+2) ~ '^[0-9]{1,3}$'));
 n:=coalesce(n,present);
 for i in 1..copies loop
  insert into ds_private.pieces(campaign_id,scene,sheet,label,monster,hp,maximum,size)
  values(cid,'Tavolo',null,case when copies=1 and present=0 then base else base||' '||(n+i) end,sheet,hits,hits,footprint)
  returning id into one;
  made:=array_append(made,one);
 end loop;
 return made;
end $$;

create function public.edit_creature(cid uuid,piece uuid,name text,top int,armor int) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.pieces p set label=btrim(name),maximum=top,hp=least(p.hp,top),
  monster=case when armor is null then p.monster-'ac' else p.monster||jsonb_build_object('ac',armor) end
 where p.campaign_id=cid and p.id=piece and p.monster is not null;
 if not found then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- The pieces that a master can set in a scene not in play.
create function public.cast_of(cid uuid) returns table(id uuid,label text,size int,party boolean)
language sql stable security definer set search_path='' as $$
 select f.id,f.label,f.size,f.party from ds_private.fighters(cid) f
 where ds_private.campaign_role(cid) in ('owner','dm') order by f.party desc,f.label,f.id
$$;

create or replace function public.arrange_scene(cid uuid,sid uuid,places jsonb,doors int[]) returns void
language plpgsql security definer set search_path='' as $$
declare s ds_private.scene_plan;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into s from ds_private.scene_plan where campaign_id=cid and id=sid;
 if not found or jsonb_typeof(places) is distinct from 'object' or length(places::text)>100000 or doors is null then raise invalid_parameter_value;end if;
 if exists(select from ds_private.published where campaign_id=cid and scene=sid) then
  raise exception 'Scena al tavolo' using errcode='PT409';end if;
 if exists(select from jsonb_each(places) e where jsonb_typeof(e.value->'shared') is distinct from 'boolean'
   or coalesce(e.value->>'x','') !~ '^\d{1,4}$' or coalesce(e.value->>'y','') !~ '^\d{1,4}$')
 then raise invalid_parameter_value;end if;
 if ds_private.known_positions(cid,places)<>places
 or exists(select from unnest(doors) d where d is null or d<0 or coalesce(s.edges->d->>'kind','') not in ('door','secret'))
 or exists(
  with p as (select f.id,f.size,(places->f.id::text->>'x')::int as x,(places->f.id::text->>'y')::int as y
   from ds_private.fighters(cid) f where places ? f.id::text)
  select from p left join p q on q.id>p.id and p.x<q.x+q.size and q.x<p.x+p.size and p.y<q.y+q.size and q.y<p.y+p.size
  where q.id is not null or (p.x+p.size)*s.step>s.w or (p.y+p.size)*s.step>s.h)
 then raise invalid_parameter_value;end if;
 update ds_private.scenes set opened=array(select distinct d from unnest(doors) d order by d),positions=(
  select coalesce(jsonb_object_agg(e.key,jsonb_build_object('x',e.value->'x','y',e.value->'y','shared',e.value->'shared')),'{}')
  from jsonb_each(places) e) where id=sid;
end $$;

create function public.remove_piece(cid uuid,piece uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if exists(select from ds_private.published where campaign_id=cid
  and encounter->'order' @> jsonb_build_array(jsonb_build_object('id',piece)))
 then raise exception 'La pedina è nello scontro' using errcode='PT409';end if;
 -- Keep the session log when removing the piece.
 update ds_private.combat set piece_id=null where campaign_id=cid and piece_id=piece;
 delete from ds_private.pieces where campaign_id=cid and id=piece;
 if not found then raise invalid_parameter_value;end if;
 update ds_private.published set positions=positions-piece::text,board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- What a roll was for travels next to its result.
alter table ds_private.messages add column detail jsonb check(length(detail::text)<=4000);
drop function public.messages(uuid);
create function public.messages(cid uuid) returns table(sender uuid,request uuid,sent timestamptz,content text,
 whispered boolean,mode text,result jsonb,detail jsonb,name text)
language sql stable security definer set search_path='' as $$
 select m.author,m.request,m.sent,m.content,m.whispered,m.mode,m.result,m.detail,p.display_name
 from ds_private.messages m left join public.profiles p on p.id=m.author
 where campaign_id=cid and ds_private.campaign_role(cid) is not null
 and (not m.whispered or m.author=auth.uid() or ds_private.campaign_role(cid) in ('owner','dm'))
 order by m.sent desc,m.request limit 100
$$;

create function ds_private.die(sides int) returns int
language plpgsql volatile set search_path='' as $$
declare sample int;
begin
 -- The first byte of a random v4 UUID contains no version or variant bits.
 loop
  sample:=get_byte(uuid_send(gen_random_uuid()),0);
  exit when sample<256-256%sides;
 end loop;
 return 1+sample%sides;
end $$;

-- "2d6+1d4+3". Advantage only on a single d20. A critical doubles the dice.
create function ds_private.throw_dice(formula text,style text default 'normal',twice boolean default false) returns jsonb
language plpgsql volatile set search_path='' as $$
declare
 clean text:=lower(replace(formula,' ','')); part text[]; amount int; sides int; sign int; one int; kept int; lost int;
 dice int[]:='{}'; own int[]; groups jsonb:='[]'; bonus int:=0; total int:=0; count int:=0; natural_die int;
begin
 if clean is null or clean !~ '^[+-]?([0-9]{1,2}d(4|6|8|10|12|20|100)|[0-9]{1,3})([+-]([0-9]{1,2}d(4|6|8|10|12|20|100)|[0-9]{1,3})){0,9}$'
  or style not in ('normal','advantage','disadvantage') then raise invalid_parameter_value;end if;
 for part in select regexp_matches(clean,'([+-]?)([0-9]+)(?:d([0-9]+))?','g') loop
  sign:=case when part[1]='-' then -1 else 1 end;
  if part[3] is null then bonus:=bonus+sign*part[2]::int;continue;end if;
  amount:=part[2]::int*case when twice then 2 else 1 end;sides:=part[3]::int;own:='{}';kept:=null;
  count:=count+amount;
  if amount<1 or count>80 then raise invalid_parameter_value;end if;
  if style<>'normal' and sides=20 and amount=1 and natural_die is null then
   one:=ds_private.die(20);lost:=ds_private.die(20);own:=array[one,lost];
   kept:=case when style='advantage' then greatest(one,lost) else least(one,lost) end;
   total:=total+sign*kept;natural_die:=kept;
  else
   for i in 1..amount loop
    one:=ds_private.die(sides);own:=array_append(own,one);total:=total+sign*one;
   end loop;
   if sides=20 and amount=1 and natural_die is null then natural_die:=one;end if;
  end if;
  dice:=dice||own;
  groups:=groups||jsonb_build_object('sides',sides,'dice',own,'sign',sign,'kept',kept);
 end loop;
 if style<>'normal' and natural_die is null then raise invalid_parameter_value;end if;
 return jsonb_build_object('dice',dice,'bonus',bonus,'total',total+bonus,'groups',groups,'natural',natural_die);
end $$;

-- A roll with a name. An attack is compared with the armour of its target,
-- which the answer never tells, and brings its damage along.
create function public.table_roll(cid uuid,rid uuid,label text,formula text,style text default 'normal',hidden boolean default false,
 kind text default 'roll',piece uuid default null,target uuid default null,dc int default null,harm text default null,harm_type text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old ds_private.messages; seen jsonb; who jsonb; aim jsonb; outcome text; armor int; rolled jsonb; damage jsonb; info jsonb; dm boolean;
begin
 perform 1 from public.campaigns where id=cid for update;
 dm:=ds_private.campaign_role(cid) in ('owner','dm');
 if dm is null then raise insufficient_privilege;end if;
 label:=btrim(label);
 if rid is null or hidden is null or label is null or length(label) not between 1 and 120
  or kind not in ('roll','check','save','attack','damage','heal') or kind is null or length(harm_type)>60
  or dc not between 1 and 60 then raise invalid_parameter_value;end if;
 select * into old from ds_private.messages where campaign_id=cid and request=rid and author=auth.uid();
 if found then return old.result||jsonb_build_object('detail',old.detail);end if;
 if piece is not null or target is not null then
  seen:=ds_private.tokens(cid);
  select t into who from jsonb_array_elements(seen) t where t->>'id'=piece::text;
  select t into aim from jsonb_array_elements(seen) t where t->>'id'=target::text;
  -- Without a map a player still rolls for the character on the sheet.
  if (piece is not null and (who is null or not (who->>'control')::boolean)) or (target is not null and aim is null)
  then raise insufficient_privilege;end if;
  -- What happens to a hidden piece stays with the masters.
  if dm and ((who is not null and not coalesce((who#>>'{position,shared}')::boolean,(who->>'party')::boolean))
   or (aim is not null and not coalesce((aim#>>'{position,shared}')::boolean,(aim->>'party')::boolean))) then hidden:=true;end if;
 end if;
 rolled:=ds_private.throw_dice(formula,style);
 if kind='attack' then
  if rolled->>'natural' is null then raise invalid_parameter_value;end if;
  if target is not null then select f.ac into armor from ds_private.fighters(cid) f where f.id=target;end if;
  outcome:=case when rolled->>'natural'='20' then 'crit' when rolled->>'natural'='1' then 'miss'
   when armor is null then null when (rolled->>'total')::int>=armor then 'hit' else 'miss' end;
  if harm is not null and outcome is distinct from 'miss' then damage:=ds_private.throw_dice(harm,'normal',coalesce(outcome='crit',false));end if;
 elsif dc is not null and kind in ('check','save') then
  outcome:=case when (rolled->>'total')::int>=dc then 'success' else 'failure' end;
 end if;
 info:=jsonb_strip_nulls(jsonb_build_object('kind',kind,'formula',formula,'piece',piece,'who',who->>'label','target',target,
  'aim',aim->>'label','dc',dc,'outcome',outcome,'type',harm_type))
  ||case when damage is null then '{}' else jsonb_build_object('damage',damage||jsonb_build_object('formula',harm)) end;
 insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result,detail)
 values(cid,auth.uid(),rid,label,hidden,style,rolled,info);
 return rolled||jsonb_build_object('detail',info);
end $$;

create function ds_private.tell(cid uuid,body text,hidden boolean,info jsonb,outcome jsonb default null) returns void
language sql set search_path='' as $$
 insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result,detail)
 values(cid,auth.uid(),gen_random_uuid(),body,hidden,'normal',outcome,info)
$$;

create function ds_private.mark(list jsonb,name text,present boolean,note text default null,turns int default null) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce((select jsonb_agg(c order by n) from jsonb_array_elements(list) with ordinality t(c,n) where c->>'name'<>name),'[]')
 ||case when present then jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('name',name,'note',nullif(btrim(note),''),'left',turns)))
   else '[]' end
$$;

-- The part of the log that changes hit points, for sheets and creatures.
-- Callers check who may ask.
create function ds_private.strike(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text) returns bigint
language plpgsql set search_path='' as $$
declare prev ds_private.combat; record_id bigint; target record; body jsonb; after int; shield int; lost int; marks jsonb; hidden boolean; fails int;
begin
 select * into prev from ds_private.combat where campaign_id=cid and request=rid and author=auth.uid();
 if found then
  if (prev.session_id,prev.piece_id,prev.action,prev.amount,prev.detail) is distinct from (sid,piece,kind,points,reason) then raise invalid_parameter_value;end if;
  return prev.sequence;
 end if;
 if not exists(select from ds_private.sessions where id=sid and campaign_id=cid and status='active') then raise invalid_parameter_value;end if;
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

create or replace function public.combat_command(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text) returns bigint
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 return ds_private.strike(cid,sid,piece,rid,kind,points,reason);
end $$;

-- Hit points from the table: masters on anyone, players on their character.
create function public.table_points(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text default 'Tavolo') returns void
language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null or kind is null or kind not in ('damage','heal','temp','correction') or rid is null
  or not exists(select from ds_private.fighters(cid) f where f.id=piece and (actor<>'player' or f.player=auth.uid()))
 then raise insufficient_privilege;end if;
 if points is null or (points<1 and kind<>'correction') then raise invalid_parameter_value;end if;
 perform ds_private.strike(cid,sid,piece,rid,kind,points,reason);
end $$;

-- The damage of a roll reaches a piece once, whole, halved or doubled.
create function public.apply_roll(cid uuid,sid uuid,author uuid,request uuid,piece uuid,share text default 'full') returns int
language plpgsql security definer set search_path='' as $$
declare m ds_private.messages; points int; healing boolean;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into m from ds_private.messages x where x.campaign_id=cid and x.author=apply_roll.author and x.request=apply_roll.request;
 healing:=m.detail->>'kind'='heal';
 points:=coalesce((m.detail#>>'{damage,total}')::int,case when m.detail->>'kind' in ('damage','heal') then (m.result->>'total')::int end);
 if points is null or share is null or share not in ('full','half','double') then raise invalid_parameter_value;end if;
 if m.detail->'applied' ? piece::text then raise exception 'Già applicato' using errcode='PT409';end if;
 points:=least(1000,greatest(0,case share when 'half' then points/2 when 'double' then points*2 else points end));
 if points>0 then
  perform ds_private.strike(cid,sid,piece,gen_random_uuid(),case when healing then 'heal' else 'damage' end,points,left(m.content,200));
 end if;
 update ds_private.messages x set detail=x.detail||jsonb_build_object('applied',
  coalesce(x.detail->'applied','{}')||jsonb_build_object(piece,points))
 where x.campaign_id=cid and x.author=apply_roll.author and x.request=apply_roll.request;
 return points;
end $$;

create function public.death_save(cid uuid,rid uuid,piece uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare who record; body jsonb; good int; bad int; d int; outcome text; old ds_private.messages; rolled jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 select * into old from ds_private.messages where campaign_id=cid and request=rid and author=auth.uid();
 if found then return old.result||jsonb_build_object('detail',old.detail);end if;
 select * into who from ds_private.fighters(cid) f where f.id=piece and f.sheet is not null;
 if not found or (ds_private.campaign_role(cid)='player' and who.player is distinct from auth.uid()) then raise insufficient_privilege;end if;
 select s.data into body from ds_private.sheets s where s.campaign_id=cid and s.sheet_id=who.sheet and s.revision=who.revision;
 good:=coalesce(ds_private.whole(body#>>'{fields,Successi contro morte}'),0);
 bad:=coalesce(ds_private.whole(body#>>'{fields,Fallimenti contro morte}'),0);
 if who.hits is distinct from 0 or good>=3 or bad>=3 then raise invalid_parameter_value;end if;
 d:=ds_private.die(20);
 if d=20 then
  outcome:='awake';good:=0;bad:=0;
  body:=jsonb_set(body,'{fields,PF}','"1"');
  update ds_private.pieces set conditions=ds_private.mark(conditions,'Privo di sensi',false) where id=piece;
 elsif d>=10 then good:=good+1;outcome:=case when good=3 then 'stable' else 'success' end;
 else bad:=least(3,bad+case when d=1 then 2 else 1 end);outcome:=case when bad=3 then 'dead' else 'failure' end;end if;
 body:=jsonb_set(jsonb_set(body,'{fields,Successi contro morte}',to_jsonb(good::text)),'{fields,Fallimenti contro morte}',to_jsonb(bad::text));
 perform public.save_sheet(cid,who.sheet,who.revision,who.player,body,'Tiro contro la morte');
 rolled:=jsonb_build_object('dice',array[d],'bonus',0,'total',d,'natural',d,'groups',jsonb_build_array(jsonb_build_object('sides',20,'dice',array[d],'sign',1)));
 insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result,detail)
 values(cid,auth.uid(),rid,'Tiro salvezza contro la morte',false,'normal',rolled,
  jsonb_build_object('kind','death','piece',piece,'who',who.label,'outcome',outcome));
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
 return rolled||jsonb_build_object('outcome',outcome);
end $$;

create function public.board_condition(cid uuid,piece uuid,name text,present boolean,note text default null,turns int default null) returns void
language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null or not exists(select from ds_private.fighters(cid) f where f.id=piece and (actor<>'player' or f.player=auth.uid()))
 then raise insufficient_privilege;end if;
 name:=btrim(name);
 if name is null or present is null or length(name) not between 1 and 40 or length(note)>60 or turns not between 1 and 100 then raise invalid_parameter_value;end if;
 update ds_private.pieces p set conditions=ds_private.mark(p.conditions,name,present,note,turns) where p.id=piece;
 if (select jsonb_array_length(p.conditions) from ds_private.pieces p where p.id=piece)>12 then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- Who arrives during a fight enters the order at the place of the roll.
create or replace function ds_private.sync_combat_board() returns trigger
language plpgsql set search_path='' as $$
declare fight jsonb; place int;
begin
 select encounter into fight from ds_private.published where campaign_id=new.campaign_id;
 if new.action='initiative' and fight is not null then
  if fight->'order' @> jsonb_build_array(jsonb_build_object('id',new.piece_id)) or fight->>'sid'<>new.session_id::text
   or not exists(select from ds_private.published where campaign_id=new.campaign_id and positions ? new.piece_id::text)
  then raise exception 'Ordine già fissato' using errcode='PT409';end if;
  select count(*) into place from jsonb_array_elements(fight->'order') o where (o->>'score')::int>=new.amount;
  fight:=fight||jsonb_build_object('order',jsonb_insert(fight->'order',array[place::text],
    jsonb_build_object('id',new.piece_id,'score',new.amount)),
   'at',(fight->>'at')::int+case when place<=(fight->>'at')::int then 1 else 0 end);
 end if;
 update ds_private.published set board_version=gen_random_uuid(),encounter=fight where campaign_id=new.campaign_id;
 return new;
end $$;

create function public.roll_initiative(cid uuid,sid uuid,rid uuid,pieces uuid[],style text default 'normal') returns void
language plpgsql security definer set search_path='' as $$
declare actor text; who record; thrown jsonb:='{}'; rolled jsonb; piece uuid; kin text; first boolean:=true; total int; hidden boolean;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null then raise insufficient_privilege;end if;
 if exists(select from ds_private.messages where campaign_id=cid and request=rid and author=auth.uid()) then return;end if;
 if rid is null or cardinality(pieces) not between 1 and 40 then raise invalid_parameter_value;end if;
 foreach piece in array pieces loop
  select * into who from ds_private.fighters(cid) f where f.id=piece;
  if who.id is null or (actor='player' and who.player is distinct from auth.uid())
   or not exists(select from ds_private.published where campaign_id=cid and positions ? piece::text) then raise insufficient_privilege;end if;
  -- Identical creatures act together, as in the manuals.
  kin:=coalesce(who.monster->>'entry',piece::text);
  if not thrown ? kin then thrown:=thrown||jsonb_build_object(kin,ds_private.throw_dice('1d20',style));end if;
  rolled:=thrown->kin;total:=(rolled->>'total')::int+who.init;
  perform ds_private.strike(cid,sid,piece,case when first then rid else gen_random_uuid() end,'initiative',total,'Iniziativa tirata');
  hidden:=not who.party and not exists(select from ds_private.published where campaign_id=cid and positions->piece::text->>'shared'='true');
  insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result,detail)
  values(cid,auth.uid(),case when first then rid else gen_random_uuid() end,'Iniziativa',hidden,style,
   rolled||jsonb_build_object('bonus',who.init,'total',total),jsonb_build_object('kind','initiative','piece',piece,'who',who.label));
  first:=false;
 end loop;
end $$;

-- The next piece able to act. Conditions with a duration count the turns of who bears them.
create function ds_private.advance(cid uuid,fight jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare n int:=jsonb_array_length(fight->'order'); idx int:=(fight->>'at')::int; round int:=(fight->>'round')::int; who uuid:=(fight->'order'->idx->>'id')::uuid;
begin
 update ds_private.pieces p set conditions=coalesce((
  select jsonb_agg(case when c ? 'left' then c||jsonb_build_object('left',(c->>'left')::int-1) else c end order by k)
  from jsonb_array_elements(p.conditions) with ordinality t(c,k) where coalesce((c->>'left')::int,2)>1),'[]')
 where p.id=who and p.conditions<>'[]';
 for i in 1..n loop
  idx:=(idx+1)%n;
  if idx=0 then round:=round+1;end if;
  -- Creatures out of the fight are passed over. Characters roll against death.
  exit when not exists(select from ds_private.pieces p where p.id=(fight->'order'->idx->>'id')::uuid and p.monster is not null and p.hp=0);
 end loop;
 return fight||jsonb_build_object('at',idx,'round',round,'moved',0);
end $$;

create or replace function public.board_combat(cid uuid,sid uuid,expected uuid,action text,
 piece uuid default null,points int default null,rid uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 board ds_private.published; fight jsonb; roster jsonb; idx int; n int; spot int; cur text;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into board from ds_private.published where campaign_id=cid;
 if not found or board.board_version is distinct from expected then
   raise exception 'Scena cambiata' using errcode='PT409';end if;
 if not exists(select from ds_private.sessions where campaign_id=cid and id=sid and status='active')
 then raise invalid_parameter_value;end if;
 fight:=board.encounter;
 if fight is not null then
  roster:=fight->'order';idx:=(fight->>'at')::int;n:=jsonb_array_length(roster);cur:=roster->idx->>'id';
  select k-1 into spot from jsonb_array_elements(roster) with ordinality t(o,k) where o->>'id'=piece::text;
 end if;
 if action in ('initiative','damage','heal') then
   if rid is null or piece is null or not (board.positions ? piece::text)
     or (action<>'initiative' and points<=0) then raise invalid_parameter_value;end if;
   perform public.combat_command(cid,sid,piece,rid,action,points,'Mappa di campagna');
   return;
 elsif action='start' and fight is null then
   roster:=ds_private.initiative_order(cid,sid);
   if jsonb_array_length(roster)<2 then raise invalid_parameter_value;end if;
   fight:=jsonb_build_object('sid',sid,'round',1,'at',0,'order',roster);
 elsif fight is null or fight->>'sid'<>sid::text then raise invalid_parameter_value;
 elsif action='next' then fight:=ds_private.advance(cid,fight);
 elsif action='previous' then
   if idx=0 and (fight->>'round')::int=1 then raise invalid_parameter_value;end if;
   fight:=fight||jsonb_build_object('at',(idx+n-1)%n,'round',(fight->>'round')::int-case when idx=0 then 1 else 0 end,'moved',0);
 elsif action='end' then fight:=null;
 elsif action='leave' and spot is not null then
   if n=1 then fight:=null;
   else
    if spot=idx then fight:=ds_private.advance(cid,fight);idx:=(fight->>'at')::int;end if;
    fight:=fight||jsonb_build_object('order',roster-spot,'at',case when spot<idx then idx-1 else least(idx,n-2) end);
   end if;
 elsif action='up' and spot>0 then
   roster:=jsonb_set(jsonb_set(roster,array[(spot-1)::text],roster->spot),array[spot::text],roster->(spot-1));
   select k-1 into idx from jsonb_array_elements(roster) with ordinality t(o,k) where o->>'id'=cur;
   fight:=fight||jsonb_build_object('order',roster,'at',idx);
 else raise invalid_parameter_value;end if;
 -- The next fight starts from new rolls.
 update ds_private.published set encounter=fight,board_version=gen_random_uuid(),
  initiative_cutoff=case when fight is null then greatest(initiative_cutoff,coalesce((
    select max(sequence) from ds_private.combat where campaign_id=cid and session_id=sid and combat.action='initiative'),0))
   else initiative_cutoff end
 where campaign_id=cid;
end $$;

-- The turn ends only if it is still the one seen by who asks.
create function public.end_turn(cid uuid,sid uuid,piece uuid,round int) returns void
language plpgsql security definer set search_path='' as $$
declare fight jsonb; actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null then raise insufficient_privilege;end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 if actor='player' and not exists(select from ds_private.fighters(cid) f where f.id=piece and f.player=auth.uid())
 then raise insufficient_privilege;end if;
 if fight is null or fight->>'sid' is distinct from sid::text or (fight->>'round')::int is distinct from round
  or fight->'order'->((fight->>'at')::int)->>'id' is distinct from piece::text then raise exception 'Turno cambiato' using errcode='PT409';end if;
 if not exists(select from ds_private.sessions where campaign_id=cid and id=sid and status='active') then raise invalid_parameter_value;end if;
 update ds_private.published set encounter=ds_private.advance(cid,fight),board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- What the group finds, until someone takes it.
create table ds_private.loot(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns on delete cascade,
 label text not null check(length(btrim(label)) between 1 and 120),
 quantity int not null check(quantity between 1 and 1000000),
 coin boolean not null default false check(not coin or label in ('Rame','Argento','Electrum','Oro','Platino')),
 note text not null default '' check(length(note)<=200),
 added timestamptz not null default clock_timestamp()
);
alter table ds_private.loot enable row level security;
revoke all on ds_private.loot from public,anon,authenticated;
create index loot_by_campaign on ds_private.loot(campaign_id);

create function public.loot(cid uuid) returns table(id uuid,label text,quantity int,coin boolean,note text)
language sql stable security definer set search_path='' as $$
 select l.id,l.label,l.quantity,l.coin,l.note from ds_private.loot l
 where l.campaign_id=cid and ds_private.campaign_role(cid) is not null order by l.coin desc,l.added,l.id
$$;

create function public.add_loot(cid uuid,rid uuid,label text,quantity int,coin boolean default false,note text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if (select count(*) from ds_private.loot l where l.campaign_id=cid)>=200 then raise invalid_parameter_value;end if;
 insert into ds_private.loot(id,campaign_id,label,quantity,coin,note)
 values(rid,cid,regexp_replace(btrim(label),'\s+',' ','g'),quantity,coin,regexp_replace(btrim(note),'\s+',' ','g')) on conflict do nothing;
end $$;

create function public.drop_loot(cid uuid,item uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 delete from ds_private.loot l where l.campaign_id=cid and l.id=item;
end $$;

-- An item becomes a line of the equipment, coins add up. Players take for
-- their own character, masters give to anyone.
create function public.take_loot(cid uuid,item uuid,hero uuid,quantity int) returns void
language plpgsql security definer set search_path='' as $$
declare l ds_private.loot; s ds_private.sheets; f jsonb; actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 select * into s from ds_private.sheets x where x.campaign_id=cid and x.sheet_id=hero order by x.revision desc limit 1;
 if actor is null or s.sheet_id is null or (actor='player' and s.player<>auth.uid()) then raise insufficient_privilege;end if;
 select * into l from ds_private.loot x where x.campaign_id=cid and x.id=item for update;
 if not found or take_loot.quantity>l.quantity then raise exception 'Bottino cambiato' using errcode='PT409';end if;
 if take_loot.quantity is null or take_loot.quantity<1 then raise invalid_parameter_value;end if;
 f:=s.data->'fields';
 if l.coin then f:=f||jsonb_build_object(l.label,(coalesce(ds_private.whole(f->>l.label),0)+take_loot.quantity)::text);
 else f:=f||jsonb_build_object('Equipaggiamento',concat_ws(chr(10),nullif(rtrim(f->>'Equipaggiamento',E'\n '),''),
  concat_ws(' · ',l.label||case when take_loot.quantity>1 then ' × '||take_loot.quantity else '' end,nullif(l.note,''))));end if;
 perform public.save_sheet(cid,hero,s.revision,s.player,s.data||jsonb_build_object('fields',f),'Bottino · '||l.label);
 if take_loot.quantity=l.quantity then delete from ds_private.loot where id=item;
 else update ds_private.loot x set quantity=x.quantity-take_loot.quantity where x.id=item;end if;
 perform ds_private.tell(cid,(f->>'Nome')||' prende '||l.label||case when take_loot.quantity>1 then ' × '||take_loot.quantity else '' end,
  false,jsonb_build_object('kind','loot'));
end $$;

-- Equal parts for the characters of the players. What cannot be split stays.
create function public.split_coins(cid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare heroes uuid[]; l record; hero uuid; part int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select array_agg(distinct s.sheet_id) into heroes from ds_private.sheets s where s.campaign_id=cid and s.personal;
 if heroes is null then raise invalid_parameter_value;end if;
 for l in select id,quantity from ds_private.loot where campaign_id=cid and coin loop
  part:=l.quantity/cardinality(heroes);
  if part>0 then foreach hero in array heroes loop perform public.take_loot(cid,l.id,hero,part);end loop;end if;
 end loop;
end $$;

-- Names, roles and who is at the table now.
create table ds_private.presence(
 campaign_id uuid references public.campaigns on delete cascade,
 user_id uuid references auth.users on delete cascade,
 seen timestamptz not null,
 primary key(campaign_id,user_id)
);
alter table ds_private.presence enable row level security;
revoke all on ds_private.presence from public,anon,authenticated;

create function public.table_people(cid uuid) returns table(id uuid,name text,role text,online boolean)
language plpgsql security definer set search_path='' as $$
begin
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 insert into ds_private.presence as p values(cid,auth.uid(),clock_timestamp())
 on conflict(campaign_id,user_id) do update set seen=excluded.seen where p.seen<excluded.seen-interval '10 seconds';
 return query
  select u.id,pr.display_name,u.role,coalesce(s.seen>clock_timestamp()-interval '45 seconds',false)
  from (select c.owner_id as id,'owner' as role from public.campaigns c where c.id=cid
   union all select m.user_id,m.role from public.memberships m where m.campaign_id=cid) u
  left join public.profiles pr on pr.id=u.id
  left join ds_private.presence s on s.campaign_id=cid and s.user_id=u.id
  order by u.role='player',pr.display_name,u.id;
end $$;

create function public.set_name(name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 name:=regexp_replace(btrim(name),'\s+',' ','g');
 if auth.uid() is null or not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise insufficient_privilege;end if;
 -- An address would tell the others how to reach the person.
 if name is null or length(name) not between 1 and 40 or name like '%@%' then raise invalid_parameter_value;end if;
 insert into public.profiles(id,display_name) values(auth.uid(),name) on conflict(id) do update set display_name=excluded.display_name;
end $$;

-- Who shares a campaign reads the name of the others, and nothing more.
create function ds_private.companion(other uuid) returns boolean
language sql stable security definer set search_path='' as $$
 with seats as (select c.id,c.owner_id as person from public.campaigns c union all select campaign_id,user_id from public.memberships)
 select exists(select from seats a join seats b using(id) where a.person=auth.uid() and b.person=other)
$$;
revoke all on function ds_private.companion from public,anon,authenticated;
grant execute on function ds_private.companion to authenticated;
create policy companion_profile on public.profiles for select to authenticated using (ds_private.companion(id));

-- A finger on the map, seen by who is at the table and kept nowhere.
create function public.board_ping(cid uuid,cx int,cy int) returns void
language plpgsql security definer set search_path='' as $$
begin
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 if cx is null or cy is null or cx not between 0 and 9999 or cy not between 0 and 9999 then raise invalid_parameter_value;end if;
 perform realtime.send(jsonb_build_object('x',cx,'y',cy,'by',auth.uid()),'ping',
  'campaign:'||(select channel_id from public.campaigns where id=cid)::text,true);
end $$;

-- The pages at the table read again as soon as something changes. The signal is empty.
create function ds_private.signal_table() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{}'::jsonb,'changed','campaign:'||channel_id::text,true) from public.campaigns where id=coalesce(new.campaign_id,old.campaign_id);
 return null;
end $$;
create trigger z_signal_board after insert or update on ds_private.published for each row execute function ds_private.signal_table();
create trigger signal_chat after insert or update on ds_private.messages for each row execute function ds_private.signal_table();
create trigger signal_sheet after insert on ds_private.sheets for each row when (new.campaign_id is not null) execute function ds_private.signal_table();
create trigger signal_loot after insert or update or delete on ds_private.loot for each row execute function ds_private.signal_table();

revoke all on function ds_private.whole,ds_private.fighters,ds_private.tokens,ds_private.wall_on_way,ds_private.standing,
 ds_private.die,ds_private.throw_dice,ds_private.tell,ds_private.mark,ds_private.strike,ds_private.advance,ds_private.signal_table,
 ds_private.look,ds_private.look_around
 from public,anon,authenticated;
revoke all on function public.board_walk,public.board_place,public.cast_of,public.add_creatures,public.edit_creature,public.remove_piece,
 public.messages,public.table_roll,public.table_points,public.apply_roll,public.death_save,public.board_condition,
 public.roll_initiative,public.end_turn,public.loot,public.add_loot,public.drop_loot,public.take_loot,public.split_coins,
 public.table_people,public.set_name,public.board_ping from public,anon,authenticated;
grant execute on function public.board_walk,public.board_place,public.cast_of,public.add_creatures,public.edit_creature,public.remove_piece,
 public.messages,public.table_roll,public.table_points,public.apply_roll,public.death_save,public.board_condition,
 public.roll_initiative,public.end_turn,public.loot,public.add_loot,public.drop_loot,public.take_loot,public.split_coins,
 public.table_people,public.set_name,public.board_ping to authenticated;
