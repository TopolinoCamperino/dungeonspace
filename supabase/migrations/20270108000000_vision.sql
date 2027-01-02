-- Two choices of the master for a dark scene. Each player may see by the torches
-- of its own pieces and not by those of the other players, and what was already
-- seen may stay on the map, without who is there now.
alter table ds_private.scenes add column own_light boolean not null default false,add column recall boolean not null default false;
-- Whose torch it is. Lamps, and torches that no player carries, are of everybody.
alter table ds_private.glow add column holder uuid;
create function ds_private.both(a bytea,b bytea) returns bytea
language sql immutable strict set search_path='' as $$
 select decode(coalesce(string_agg(lpad(to_hex(get_byte(a,i)|get_byte(b,i)),2,'0'),'' order by i),''),'hex') from generate_series(0,length(a)-1) i
$$;

-- All that was seen since the scene is dark, whether or not it is shown.
alter table ds_private.dusk add column known bytea;
-- The scenes already dark start from what is seen now and was discovered by day.
update ds_private.dusk d set known=ds_private.both(d.tiles,coalesce((select x.tiles from ds_private.fog x
 where x.scene=d.scene and (x.player=d.player or x.player is null) and x.grid=d.grid order by x.player nulls last limit 1),d.tiles));
alter table ds_private.dusk alter column known set not null;

drop function ds_private.lamps(uuid);
create function ds_private.lamps(cid uuid) returns table(key uuid,spot point,far float8,x0 int,y0 int,x1 int,y1 int,edges lseg[],holder uuid)
language sql stable set search_path='' as $$
 with drawn as materialized (
  select n,e->>'kind' as kind,e->>'visual' is distinct from 'false' and not ((n-1)::int=any(b.opened)) as closed,(e->>'range')::float8 as reach,
   ceil(b.w/b.step-0.01)::int as cols,ceil(b.h/b.step-0.01)::int as rows,
   lseg(point((e#>>'{a,x}')::float8/b.step,(e#>>'{a,y}')::float8/b.step),point((e#>>'{b,x}')::float8/b.step,(e#>>'{b,y}')::float8/b.step)) as edge
  from ds_private.board_plan b cross join jsonb_array_elements(b.edges) with ordinality t(e,n) where b.campaign_id=cid
 ), measured as (
  -- The same measure as the editor, where a light without one reaches 4 squares.
  select edge[0] as spot,cols,rows,case when coalesce(reach,edge[0]<->edge[1])<0.5 then 4 else least(40,coalesce(reach,edge[0]<->edge[1])) end as far,null::uuid as holder
  from drawn where kind='light'
  -- The torch of a hidden creature would give it away: it is not counted.
  union all select point((b.positions->t.id::text->>'x')::int+t.size/2.0,(b.positions->t.id::text->>'y')::int+t.size/2.0),
   ceil(b.w/b.step-0.01)::int,ceil(b.h/b.step-0.01)::int,4,case when t.party then t.player end
  from ds_private.board_plan b cross join ds_private.fighters(cid) t join ds_private.pieces p on p.id=t.id and p.torch
  where b.campaign_id=cid and b.positions ? t.id::text and (t.party or b.positions->t.id::text->>'shared'='true')
 ), near as (
  select m.*,array(select w.edge from drawn w where w.kind in ('wall','door','secret') and w.closed and w.edge<->m.spot>0.02
   and box(w.edge[0],w.edge[1]) && box(m.spot-point(2*m.far,2*m.far),m.spot+point(2*m.far,2*m.far)) order by w.n) as edges
  from measured m
 )
 select distinct on (k.key) k.key,n.spot,n.far,greatest(0,floor(n.spot[0]-2*n.far)::int),greatest(0,floor(n.spot[1]-2*n.far)::int),
  least(n.cols-1,floor(n.spot[0]+2*n.far)::int),least(n.rows-1,floor(n.spot[1]+2*n.far)::int),n.edges,n.holder
 from near n cross join lateral (select md5(concat_ws('|',n.spot,n.far,n.cols,n.rows,n.edges,n.holder))::uuid as key) k
$$;

create or replace function ds_private.dusk_falls(cid uuid,whom uuid[] default null) returns void
language plpgsql set search_path='' set jit=off as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid); s ds_private.scenes; g text; none bytea; r record; spot int; t bytea; d bytea; l record;
begin
 select * into s from ds_private.scenes where id=f.scene;
 if f.unit is null or not coalesce(s.dark,false) then return;end if;
 g:=concat_ws('x',f.unit,f.cols,f.rows);none:=decode(repeat('00',(f.cols*f.rows+7)/8),'hex');
 delete from ds_private.dusk where scene=f.scene and grid<>g;
 -- What was discovered by day is remembered at night.
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept,known) values(f.scene,cid,null,g,none,none,none,
  coalesce((select x.tiles from ds_private.fog x where x.scene=f.scene and x.player is null and x.grid=g),none)) on conflict do nothing;
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept,known)
  select f.scene,cid,m.user_id,g,k.kept,none,k.kept,ds_private.both(k.kept,coalesce((select x.tiles from ds_private.fog x
   where x.scene=f.scene and (x.player=m.user_id or x.player is null) and x.grid=g order by x.player nulls last limit 1),none)) from public.memberships m join ds_private.dusk k on k.scene=f.scene and k.player is null
  where m.campaign_id=cid and m.role='player' on conflict do nothing;
 if whom is null then
  with a as materialized (select * from ds_private.lamps(cid)),
  gone as (delete from ds_private.glow x where x.scene=f.scene and x.key not in (select a.key from a))
  insert into ds_private.glow(scene,key,holder,x0,y0,x1,y1,points)
  select f.scene,a.key,a.holder,a.x0,a.y0,a.x1,a.y1,(
   select string_agg(set_byte('\x00',0,case when p.away>2*a.far or exists(select from unnest(h.walls) w where w ?# lseg(a.spot,point(p.px,p.py))) then 0
    when p.away<=a.far then 2 else 1 end),'' order by p.cy,p.cx,p.k)
   from (select cx,cy,k,cx+dx as px,cy+dy as py,a.spot<->point(cx+0.5,cy+0.5) as away,ds_private.direction(a.spot,cx+dx,cy+dy) as way
    from generate_series(a.y0,a.y1) cy cross join generate_series(a.x0,a.x1) cx
    cross join (values(1,0.5,0.5),(2,0.15,0.15),(3,0.85,0.15),(4,0.15,0.85),(5,0.85,0.85)) corner(k,dx,dy)) p
   left join ds_private.barriers(a.spot,a.edges) h on h.way=p.way)
  from a where a.x0<=a.x1 and a.y0<=a.y1
   and not exists(select from ds_private.glow x where x.scene=f.scene and x.key=a.key);
 end if;
 for r in
  with board as materialized (
   select b.edges,b.opened,b.positions from ds_private.board_plan b where b.campaign_id=cid
  ), walls as materialized (
   select lseg(point((e#>>'{a,x}')::float8/f.step,(e#>>'{a,y}')::float8/f.step),point((e#>>'{b,x}')::float8/f.step,(e#>>'{b,y}')::float8/f.step)) as edge
   from board b cross join jsonb_array_elements(b.edges) with ordinality t(e,n)
   where e->>'kind' in ('wall','door','secret') and e->>'visual' is distinct from 'false' and not ((n-1)::int=any(b.opened))
  ), lamps as materialized (
   select x.holder,x.x0,x.y0,x.x1,x.y1,x.points||''::bytea as points from ds_private.glow x where x.scene=f.scene
  ), bodies as materialized (
   select t.player,t.size,(b.positions->t.id::text->>'x')::int as x,(b.positions->t.id::text->>'y')::int as y,ds_private.darkvision(h.data->'fields') as keen
   from board b cross join ds_private.fighters(cid) t join ds_private.sheets h on h.campaign_id=cid and h.sheet_id=t.sheet and h.revision=t.revision
   where t.party and b.positions ? t.id::text and s.sight>0 and (whom is null or t.player=any(whom))
  ), eyes as materialized (
   select row_number() over() as n,b.player,b.keen,e.x,e.y,greatest(b.keen,s.sight) as far from bodies b
   cross join lateral (select b.x+b.size/2.0 as x,b.y+b.size/2.0 as y) e
  ), around as materialized (
   select e.n,h.way,h.walls from eyes e cross join lateral ds_private.barriers(point(e.x,e.y),array(select edge from walls
    where box(edge[0],edge[1]) && box(point(e.x-e.far,e.y-e.far),point(e.x+e.far,e.y+e.far)))) h
  ), points as materialized (
   select e.n,e.player,e.x,e.y,c.inside,cy/f.unit*f.cols+cx/f.unit as tile,p.px,p.py,p.light,ds_private.direction(point(e.x,e.y),p.px,p.py) as way from eyes e
   cross join lateral generate_series(greatest(0,floor(e.x-e.far)::int),least(f.cols*f.unit-1,floor(e.x+e.far)::int)) cx
   cross join lateral generate_series(greatest(0,floor(e.y-e.far)::int),least(f.rows*f.unit-1,floor(e.y+e.far)::int)) cy
   cross join lateral (select e.keen>0 and away<=(e.keen+0.5)^2 as inside,away<=(s.sight+0.5)^2 as within
    from (select (cx+0.5-e.x)^2+(cy+0.5-e.y)^2 as away) m offset 0) c
   cross join lateral (select cx+dx as px,cy+dy as py,case when c.within then coalesce((
     select max(get_byte(a.points,(((cy-a.y0)*(a.x1-a.x0+1)+cx-a.x0)*5+k-1))) from lamps a where cx between a.x0 and a.x1 and cy between a.y0 and a.y1
      and (a.holder is null or a.holder=e.player or not s.own_light)),0) else 0 end as light
    from (values(1,0.5,0.5),(2,0.15,0.15),(3,0.85,0.15),(4,0.15,0.85),(5,0.85,0.85)) corner(k,dx,dy) where c.inside or c.within offset 0) p
   where p.light>0 or c.inside
  ), found as (
   -- Eye and lamp must reach the same point: a wall may cut a square in two.
   select p.player,p.tile,least(2,p.light+p.inside::int) as level from points p left join around h on h.n=p.n and h.way=p.way
   where not exists(select from unnest(h.walls) w where w ?# lseg(point(p.x,p.y),point(p.px,p.py)))
   -- Even in full darkness one knows where one stands.
   union all select b.player,(b.y+dy)/f.unit*f.cols+(b.x+dx)/f.unit,1 from bodies b
    cross join generate_series(0,b.size-1) dx cross join generate_series(0,b.size-1) dy
  ), best as (
   select player,tile,max(level) as level from found group by player,tile
  )
  select k.player,k.kept,array_agg(b.tile) filter(where b.tile is not null) as tiles,array_agg(b.tile) filter(where b.level=1) as dims
  from ds_private.dusk k left join best b on b.player=k.player
  where k.scene=f.scene and k.player is not null and (whom is null or k.player=any(whom)) group by k.player,k.kept
 loop
  t:=r.kept;d:=none;
  foreach spot in array coalesce(r.tiles,'{}') loop t:=set_bit(t,spot,1);end loop;
  foreach spot in array coalesce(r.dims,'{}') loop if get_bit(r.kept,spot)=0 then d:=set_bit(d,spot,1);end if;end loop;
  update ds_private.dusk set tiles=t,dim=d,known=ds_private.both(known,t) where scene=f.scene and player=r.player and (tiles,dim) is distinct from (t,d);
 end loop;
 -- The group sees what any of its players sees, as well as the best of them.
 select k.kept into t from ds_private.dusk k where k.scene=f.scene and k.player is null;d:=none;
 for l in select n as tile,bool_and(get_bit(k.dim,n)=1) as dim from ds_private.dusk k cross join generate_series(0,f.cols*f.rows-1) n
  where k.scene=f.scene and k.player is not null and get_bit(k.tiles,n)=1 group by n loop
  if l.dim and get_bit(t,l.tile)=0 then d:=set_bit(d,l.tile,1);end if;
  t:=set_bit(t,l.tile,1);
 end loop;
 update ds_private.dusk set tiles=t,dim=d,known=ds_private.both(known,t) where scene=f.scene and player is null and (tiles,dim) is distinct from (t,d);
end $$;

-- What a master covers is also forgotten.
create or replace function public.reveal(cid uuid,scene int,who uuid,spots int[],shown boolean) returns void
language plpgsql security definer set search_path='' as $$
declare f ds_private.fogged; r record; k bytea; t bytea; d bytea; m bytea; spot int; every int[];
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.published where campaign_id=cid and generation=reveal.scene) then
  raise exception 'Scena cambiata' using errcode='PT409';end if;
 f:=ds_private.fog_ground(cid);
 if f.unit is null or shown is null
  or (who is not null and not exists(select from public.memberships where campaign_id=cid and user_id=who and role='player'))
  or exists(select from unnest(spots) s where s is null or s<0 or s>=f.cols*f.rows) then raise invalid_parameter_value;end if;
 if exists(select from ds_private.scenes s where s.id=f.scene and s.dark) then
  perform ds_private.dusk_falls(cid);
  every:=coalesce(spots,array(select generate_series(0,f.cols*f.rows-1)));
  for r in select * from ds_private.dusk x where x.scene=f.scene and (who is null or x.player=who) loop
   k:=r.kept;t:=r.tiles;d:=r.dim;m:=r.known;
   foreach spot in array every loop k:=set_bit(k,spot,shown::int);t:=set_bit(t,spot,shown::int);d:=set_bit(d,spot,0);m:=set_bit(m,spot,shown::int);end loop;
   update ds_private.dusk x set kept=k,tiles=t,dim=d,known=m where x.scene=f.scene and x.player is not distinct from r.player;
  end loop;
 else perform ds_private.uncover(f,cid,who,spots,shown);end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

create or replace function public.set_dark(cid uuid,sid uuid,dark boolean) returns void
language plpgsql security definer set search_path='' as $$
declare live ds_private.published;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if set_dark.dark is null then raise invalid_parameter_value;end if;
 if exists(select from ds_private.scenes s where s.campaign_id=cid and s.id=sid and s.dark=set_dark.dark) then return;end if;
 update ds_private.scenes s set dark=set_dark.dark from ds_private.maps m
 where s.campaign_id=cid and s.id=sid and m.id=s.map_id and m.library is not null;
 if not found then raise invalid_parameter_value;end if;
 -- What the players remember of the night stays discovered by day.
 if not set_dark.dark then
  insert into ds_private.fog(scene,campaign_id,player,grid,tiles)
  select d.scene,d.campaign_id,d.player,d.grid,d.known from ds_private.dusk d join ds_private.scenes s on s.id=d.scene and s.recall where d.scene=sid
  on conflict(scene,player) do update set grid=excluded.grid,
   tiles=case when fog.grid=excluded.grid then ds_private.both(fog.tiles,excluded.tiles) else excluded.tiles end;
 end if;
 delete from ds_private.dusk where scene=sid;
 select * into live from ds_private.published where campaign_id=cid and scene=sid;
 if not found then return;end if;
 if set_dark.dark then perform ds_private.dusk_falls(cid);
 else
  -- With the light back, everybody looks around from where they are.
  perform ds_private.look(cid,coalesce((select jsonb_agg(jsonb_build_array((live.positions->t.id::text->>'x')::int+t.size/2.0,
   (live.positions->t.id::text->>'y')::int+t.size/2.0)) from ds_private.fighters(cid) t where t.party and live.positions ? t.id::text),'[]'));
 end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- A choice left null stays as it is.
create function public.set_vision(cid uuid,sid uuid,own boolean default null,recall boolean default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.scenes s set own_light=coalesce(own,s.own_light),recall=coalesce(set_vision.recall,s.recall)
 where s.campaign_id=cid and s.id=sid;
 if not found then raise invalid_parameter_value;end if;
 if not exists(select from ds_private.published where campaign_id=cid and scene=sid) then return;end if;
 perform ds_private.dusk_falls(cid);
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- The bucket also gives what is remembered.
create or replace function public.seen_tiles(cid uuid,mid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f ds_private.fogged;
begin
 if ds_private.campaign_role(cid) is null then return null;end if;
 f:=ds_private.fog_of(cid,auth.uid());
 if f.map_id is distinct from mid or f.tiles is null then return null;end if;
 return jsonb_build_object('key',f.key,'tiles',encode(coalesce((select d.known from ds_private.dusk d
  join ds_private.scenes s on s.id=d.scene and s.dark and s.recall
  where d.scene=f.scene and d.player=auth.uid() and d.grid=concat_ws('x',f.unit,f.cols,f.rows)),f.tiles),'hex'));
end $$;

create or replace function public.read_scene(cid uuid,sid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('map',map_id,'library',library,'width',w,'height',h,'step',step,'edges',edges,
  'positions',ds_private.known_positions(cid,positions),'opened',opened)
  ||(select jsonb_build_object('dark',s.dark,'own',s.own_light,'recall',s.recall) from ds_private.scenes s where s.id=sid)
 from ds_private.scene_plan where campaign_id=cid and id=sid and ds_private.campaign_role(cid) in ('owner','dm')
$$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged; dark boolean; own boolean; recall boolean; squares text;
begin
 if snapshot is null then return null;end if;
 snapshot:=snapshot||jsonb_build_object('marks',(select coalesce(jsonb_agg(m.sketch||jsonb_build_object('id',m.id,'by',m.author,'layer',m.layer) order by m.made),'[]')
  from ds_private.marks m join ds_private.published p using(campaign_id)
  where m.campaign_id=cid and m.scene is not distinct from p.scene and (m.layer<>'master' or snapshot->>'dm'='true')),
  'props',ds_private.props_of(cid));
 -- Only masters learn which map of the manuals is in use.
 if snapshot->>'dm'='true' then
  snapshot:=snapshot||jsonb_strip_nulls(jsonb_build_object(
   'undo',(select ds_private.step_of(s) from ds_private.steps s where s.campaign_id=cid and not s.undone order by s.n desc limit 1),
   'redo',(select ds_private.step_of(s) from ds_private.steps s where s.campaign_id=cid and s.undone order by s.n limit 1)));
  snapshot:=snapshot||coalesce((select jsonb_build_object('library',library) from ds_private.maps
   where id=(snapshot->>'image')::uuid and library is not null),'{}');
  fog:=ds_private.fog_ground(cid);
  if fog.unit is not null then
   select s.dark,s.own_light,s.recall into dark,own,recall from ds_private.scenes s where s.id=fog.scene;
   squares:=concat_ws('x',fog.unit,fog.cols,fog.rows);
   snapshot:=snapshot||jsonb_build_object('fog',jsonb_build_object(
    'key',fog.key,'map',fog.map_id,'unit',fog.unit,'cols',fog.cols,'rows',fog.rows,'scene',fog.scene,'dark',dark,'own',own,'recall',recall,
    'ready',(select cut is not distinct from fog.key from ds_private.maps where id=fog.map_id),
    'sight',(select sight from ds_private.scenes where id=fog.scene))||case when dark then jsonb_build_object(
    'seen',(select encode(g.tiles,'hex') from ds_private.dusk g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'dim',(select encode(g.dim,'hex') from ds_private.dusk g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.dusk g
     where g.scene=fog.scene and g.player is not null and g.grid=squares))
    ||case when recall then jsonb_build_object(
    'past',(select encode(g.known,'hex') from ds_private.dusk g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'pasts',(select coalesce(jsonb_object_agg(g.player,encode(g.known,'hex')),'{}') from ds_private.dusk g
     where g.scene=fog.scene and g.player is not null and g.grid=squares)) else '{}' end else jsonb_build_object(
    'seen',(select encode(g.tiles,'hex') from ds_private.fog g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.fog g
     where g.scene=fog.scene and g.player is not null and g.grid=squares)) end);
  end if;
 elsif snapshot ? 'fog' then
  -- What a player sees badly. Where the lights are is not told.
  snapshot:=snapshot||coalesce((select jsonb_build_object('fog',snapshot->'fog'||jsonb_build_object('dark',true,'dim',encode(d.dim,'hex'))
   ||case when s.recall then jsonb_build_object('past',encode(d.known,'hex')) else '{}' end)
   from ds_private.published p join ds_private.scenes s on s.id=p.scene and s.dark join ds_private.dusk d on d.scene=s.id
   where p.campaign_id=cid and d.player=auth.uid()),'{}');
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

revoke all on function ds_private.both,ds_private.lamps from public,anon,authenticated;
revoke all on function public.set_vision from public,anon;
grant execute on function public.set_vision to authenticated;
