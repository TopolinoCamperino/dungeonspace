-- The lights of a map count at the table, in the scenes that a master calls
-- dark. There each player sees only what a character of theirs sees now: what
-- a lamp reaches, and what is within its darkvision. Nothing stays discovered.
-- The scenes already prepared are not dark, and nothing changes in them.
alter table ds_private.scenes add column dark boolean not null default false;
create table ds_private.dusk(
 scene uuid not null references ds_private.scenes on delete cascade,campaign_id uuid not null,
 -- Without a player it is what at least one of the group sees.
 player uuid,
 grid text not null,tiles bytea not null,
 -- Among the tiles, those that are seen badly.
 dim bytea not null,
 -- Uncovered by a master, whatever the light.
 kept bytea not null,
 unique nulls not distinct(scene,player),
 foreign key(campaign_id,player) references public.memberships on delete cascade
);
-- What one lamp reaches, five points for each square of its box: 2 is bright, 1
-- is dim. It is worked out again only when a wall or a door near it changes.
create table ds_private.glow(
 scene uuid not null references ds_private.scenes on delete cascade,key uuid not null,
 x0 int not null,y0 int not null,x1 int not null,y1 int not null,points bytea not null,
 primary key(scene,key)
);
alter table ds_private.dusk enable row level security;
alter table ds_private.glow enable row level security;
revoke all on ds_private.dusk,ds_private.glow from public,anon,authenticated;

-- How many squares of darkvision a sheet declares among its senses, at most 24.
create function ds_private.darkvision(fields jsonb) returns int
language sql immutable set search_path='' as $$
 select case when s.raw !~* '(scurovisione|darkvision)' or s.raw ~* '(nessuna|senza|non ha|no) +(la +)?(scurovisione|darkvision)' then 0
  when m.part is null then 12
  else least(24,floor(replace(m.part[2],',','.')::numeric/case
   when m.part[3] ~* '^(ft|feet|pied)' then 5 when m.part[3] ~* '^casell' then 1 when m.part[3] ~* '^m' then 1.5
   when fields->>'Unità di misura'='ft' then 5 else 1.5 end+0.01))::int end
 from (select coalesce(fields->>'Sensi','') as raw) s
 left join lateral (select regexp_match(s.raw,'(scurovisione|darkvision)[^0-9,;.\n]{0,24}([0-9]{1,3}(?:[.,][0-9])?)\s*([a-z]*)','i') as part) m on true
$$;

-- Around a point, which walls stand in each of 256 directions, nearest first.
-- A square is then tried only against the few that are on its way.
create function ds_private.direction(spot point,x float8,y float8) returns int
language sql immutable set search_path='' as $$
 select (floor(atan2(y-spot[1],x-spot[0])/(pi()/128))::int+256)%256
$$;
create function ds_private.barriers(spot point,edges lseg[]) returns table(way int,walls lseg[])
language sql immutable rows 256 set search_path='' as $$
 with turned as (
  select w,w<->spot as away,atan2((w[0])[1]-spot[1],(w[0])[0]-spot[0]) as a,atan2((w[1])[1]-spot[1],(w[1])[0]-spot[0]) as b from unnest(edges) w
 ), wide as (
  -- The short way around, from one end of the wall to the other.
  select w,away,a,case when b-a>pi() then b-a-2*pi() when b-a<-pi() then b-a+2*pi() else b-a end as turn from turned
 )
 select (n+768)%256,array_agg(w order by away) from wide
 -- A wall that passes through the point is in every direction.
 cross join lateral generate_series(case when away<0.001 then 0 else floor((a+least(turn,0)-1e-6)/(pi()/128))::int end,
  case when away<0.001 then 255 else floor((a+greatest(turn,0)+1e-6)/(pi()/128))::int end) n
 group by 1
$$;

-- The walls that stop light and eyes, in squares, and the lamps among them.
-- One hung exactly on a wall lights both its sides.
create function ds_private.lamps(cid uuid) returns table(key uuid,spot point,far float8,x0 int,y0 int,x1 int,y1 int,edges lseg[])
language sql stable set search_path='' as $$
 with drawn as materialized (
  select n,e->>'kind' as kind,e->>'visual' is distinct from 'false' and not ((n-1)::int=any(b.opened)) as closed,(e->>'range')::float8 as reach,
   ceil(b.w/b.step-0.01)::int as cols,ceil(b.h/b.step-0.01)::int as rows,
   lseg(point((e#>>'{a,x}')::float8/b.step,(e#>>'{a,y}')::float8/b.step),point((e#>>'{b,x}')::float8/b.step,(e#>>'{b,y}')::float8/b.step)) as edge
  from ds_private.board_plan b cross join jsonb_array_elements(b.edges) with ordinality t(e,n) where b.campaign_id=cid
 ), measured as (
  -- The same measure as the editor, where a light without one reaches 4 squares.
  select edge[0] as spot,cols,rows,case when coalesce(reach,edge[0]<->edge[1])<0.5 then 4 else least(40,coalesce(reach,edge[0]<->edge[1])) end as far
  from drawn where kind='light'
 ), near as (
  select m.*,array(select w.edge from drawn w where w.kind in ('wall','door','secret') and w.closed and w.edge<->m.spot>0.02
   and box(w.edge[0],w.edge[1]) && box(m.spot-point(2*m.far,2*m.far),m.spot+point(2*m.far,2*m.far)) order by w.n) as edges
  from measured m
 )
 select distinct on (k.key) k.key,n.spot,n.far,greatest(0,floor(n.spot[0]-2*n.far)::int),greatest(0,floor(n.spot[1]-2*n.far)::int),
  least(n.cols-1,floor(n.spot[0]+2*n.far)::int),least(n.rows-1,floor(n.spot[1]+2*n.far)::int),n.edges
 from near n cross join lateral (select md5(concat_ws('|',n.spot,n.far,n.cols,n.rows,n.edges))::uuid as key) k
$$;

-- Everybody looks again, or only who is named. A lamp gives bright light as
-- far as it was drawn and dim light as far again. Walls and closed doors stop
-- light and eyes alike. Within darkvision the dark is dim, and dim is bright.
create function ds_private.dusk_falls(cid uuid,whom uuid[] default null) returns void
language plpgsql set search_path='' set jit=off as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid); s ds_private.scenes; g text; none bytea; r record; spot int; t bytea; d bytea; l record;
begin
 select * into s from ds_private.scenes where id=f.scene;
 if f.unit is null or not coalesce(s.dark,false) then return;end if;
 g:=concat_ws('x',f.unit,f.cols,f.rows);none:=decode(repeat('00',(f.cols*f.rows+7)/8),'hex');
 delete from ds_private.dusk where scene=f.scene and grid<>g;
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept) values(f.scene,cid,null,g,none,none,none) on conflict do nothing;
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept)
  select f.scene,cid,m.user_id,g,k.kept,none,k.kept from public.memberships m join ds_private.dusk k on k.scene=f.scene and k.player is null
  where m.campaign_id=cid and m.role='player' on conflict do nothing;
 if whom is null then
  with a as materialized (select * from ds_private.lamps(cid)),
  gone as (delete from ds_private.glow x where x.scene=f.scene and x.key not in (select a.key from a))
  insert into ds_private.glow(scene,key,x0,y0,x1,y1,points)
  select f.scene,a.key,a.x0,a.y0,a.x1,a.y1,(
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
   select x.x0,x.y0,x.x1,x.y1,x.points||''::bytea as points from ds_private.glow x where x.scene=f.scene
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
     select max(get_byte(a.points,(((cy-a.y0)*(a.x1-a.x0+1)+cx-a.x0)*5+k-1))) from lamps a where cx between a.x0 and a.x1 and cy between a.y0 and a.y1),0) else 0 end as light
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
  update ds_private.dusk set tiles=t,dim=d where scene=f.scene and player=r.player and (tiles,dim) is distinct from (t,d);
 end loop;
 -- The group sees what any of its players sees, as well as the best of them.
 select k.kept into t from ds_private.dusk k where k.scene=f.scene and k.player is null;d:=none;
 for l in select n as tile,bool_and(get_bit(k.dim,n)=1) as dim from ds_private.dusk k cross join generate_series(0,f.cols*f.rows-1) n
  where k.scene=f.scene and k.player is not null and get_bit(k.tiles,n)=1 group by n loop
  if l.dim and get_bit(t,l.tile)=0 then d:=set_bit(d,l.tile,1);end if;
  t:=set_bit(t,l.tile,1);
 end loop;
 update ds_private.dusk set tiles=t,dim=d where scene=f.scene and player is null and (tiles,dim) is distinct from (t,d);
end $$;

-- What moves, opens or changes on the table changes what is seen in the dark.
create function ds_private.dusk_again() returns trigger
language plpgsql security definer set search_path='' as $$
declare whom uuid[];
begin
 -- After a walk only who walked looks again.
 if tg_op='UPDATE' and (old.opened,old.scene,old.map_id,old.revision) is not distinct from (new.opened,new.scene,new.map_id,new.revision) then
  select coalesce(array_agg(distinct t.player),'{}') into whom from ds_private.fighters(new.campaign_id) t
  where t.party and old.positions->t.id::text is distinct from new.positions->t.id::text;
  -- A piece that was deleted no longer says whose it was.
  if exists(select from jsonb_object_keys(old.positions-array(select jsonb_object_keys(new.positions))) k
   where not exists(select from ds_private.pieces p where p.id::text=k)) then whom:=null;
  elsif whom='{}' then return null;end if;
 end if;
 perform ds_private.dusk_falls(new.campaign_id,whom);
 return null;
end $$;
create trigger a_dusk after update on ds_private.published for each row
when ((old.positions,old.opened,old.scene,old.map_id,old.revision) is distinct from (new.positions,new.opened,new.scene,new.map_id,new.revision))
execute function ds_private.dusk_again();
create trigger a_dusk_first after insert on ds_private.published for each row execute function ds_private.dusk_again();

create function ds_private.dusk_of_sheet() returns trigger
language plpgsql security definer set search_path='' as $$
declare old ds_private.sheets;
begin
 select * into old from ds_private.sheets s where s.sheet_id=new.sheet_id and s.revision<new.revision order by s.revision desc limit 1;
 if (old.player,old.data#>'{fields,Sensi}',old.data#>'{fields,Taglia}',old.data#>'{fields,Unità di misura}')
  is distinct from (new.player,new.data#>'{fields,Sensi}',new.data#>'{fields,Taglia}',new.data#>'{fields,Unità di misura}')
 then perform ds_private.dusk_falls(new.campaign_id);end if;
 return null;
end $$;
create trigger a_dusk after insert on ds_private.sheets for each row when (new.campaign_id is not null) execute function ds_private.dusk_of_sheet();

create or replace function ds_private.fog_of(cid uuid,who uuid) returns ds_private.fogged
language plpgsql stable set search_path='' as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid);
begin
 if f.unit is not null then
  if exists(select from ds_private.scenes s where s.id=f.scene and s.dark) then
   -- Who is not of the group yet knows only what the master uncovered.
   select case when d.player is null then d.kept else d.tiles end into f.tiles from ds_private.dusk d
   where d.scene=f.scene and d.grid=concat_ws('x',f.unit,f.cols,f.rows) and (d.player=who or d.player is null)
   order by d.player nulls last limit 1;
   f.tiles:=coalesce(f.tiles,decode(repeat('00',(f.cols*f.rows+7)/8),'hex'));
   return f;
  end if;
  select g.tiles into f.tiles from ds_private.fog g
  where g.scene=f.scene and g.grid=concat_ws('x',f.unit,f.cols,f.rows) and (g.player=who or g.player is null)
  order by g.player nulls last limit 1;
 end if;
 if f.tiles is null then
  select v.zones into f.zones from ds_private.views v join ds_private.published p using(campaign_id,generation)
  where v.campaign_id=cid and v.player=who;
 end if;
 return f;
end $$;

-- As before, but in the dark nothing is discovered for good.
create or replace function ds_private.look(cid uuid,spots jsonb) returns void
language plpgsql set search_path='' as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid); known ds_private.fogged; reach int; fresh int[];
begin
 select s.sight into reach from ds_private.scenes s where s.id=f.scene;
 if f.unit is null or coalesce(reach,0)=0 or exists(select from ds_private.scenes s where s.id=f.scene and s.dark) or jsonb_array_length(spots)=0 then return;end if;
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


-- In the dark, what a master covers returns when someone sees it again.
create or replace function public.reveal(cid uuid,scene int,who uuid,spots int[],shown boolean) returns void
language plpgsql security definer set search_path='' as $$
declare f ds_private.fogged; r record; k bytea; t bytea; d bytea; spot int; every int[];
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
   k:=r.kept;t:=r.tiles;d:=r.dim;
   foreach spot in array every loop k:=set_bit(k,spot,shown::int);t:=set_bit(t,spot,shown::int);d:=set_bit(d,spot,0);end loop;
   update ds_private.dusk x set kept=k,tiles=t,dim=d where x.scene=f.scene and x.player is not distinct from r.player;
  end loop;
 else perform ds_private.uncover(f,cid,who,spots,shown);end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

create or replace function public.set_sight(cid uuid,scene int,squares int) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.scenes s set sight=squares from ds_private.published p
 where p.campaign_id=cid and p.generation=set_sight.scene and s.id=p.scene;
 if not found then raise exception 'Scena cambiata' using errcode='PT409';end if;
 perform ds_private.dusk_falls(cid);
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- A master decides, before the scene is played or while it is.
create function public.set_dark(cid uuid,sid uuid,dark boolean) returns void
language plpgsql security definer set search_path='' as $$
declare live ds_private.published;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if set_dark.dark is null then raise invalid_parameter_value;end if;
 update ds_private.scenes s set dark=set_dark.dark from ds_private.maps m
 where s.campaign_id=cid and s.id=sid and m.id=s.map_id and m.library is not null;
 if not found then raise invalid_parameter_value;end if;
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

create or replace function public.read_scene(cid uuid,sid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('map',map_id,'library',library,'width',w,'height',h,'step',step,'edges',edges,
  'positions',ds_private.known_positions(cid,positions),'opened',opened,
  'dark',(select s.dark from ds_private.scenes s where s.id=sid))
 from ds_private.scene_plan where campaign_id=cid and id=sid and ds_private.campaign_role(cid) in ('owner','dm')
$$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged; dark boolean; squares text;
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
   select s.dark into dark from ds_private.scenes s where s.id=fog.scene;
   squares:=concat_ws('x',fog.unit,fog.cols,fog.rows);
   snapshot:=snapshot||jsonb_build_object('fog',jsonb_build_object(
    'key',fog.key,'map',fog.map_id,'unit',fog.unit,'cols',fog.cols,'rows',fog.rows,'scene',fog.scene,'dark',dark,
    'ready',(select cut is not distinct from fog.key from ds_private.maps where id=fog.map_id),
    'sight',(select sight from ds_private.scenes where id=fog.scene))||case when dark then jsonb_build_object(
    'seen',(select encode(g.tiles,'hex') from ds_private.dusk g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'dim',(select encode(g.dim,'hex') from ds_private.dusk g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.dusk g
     where g.scene=fog.scene and g.player is not null and g.grid=squares)) else jsonb_build_object(
    'seen',(select encode(g.tiles,'hex') from ds_private.fog g where g.scene=fog.scene and g.player is null and g.grid=squares),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.fog g
     where g.scene=fog.scene and g.player is not null and g.grid=squares)) end);
  end if;
 elsif snapshot ? 'fog' then
  -- What a player sees badly. Where the lights are is not told.
  snapshot:=snapshot||coalesce((select jsonb_build_object('fog',snapshot->'fog'||jsonb_build_object('dark',true,'dim',encode(d.dim,'hex')))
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

revoke all on function ds_private.darkvision,ds_private.direction,ds_private.barriers,ds_private.lamps,ds_private.dusk_falls,ds_private.dusk_again,ds_private.dusk_of_sheet from public,anon,authenticated;
revoke all on function public.set_dark from public,anon;
grant execute on function public.set_dark to authenticated;
