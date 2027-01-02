-- A character that a master plays, or a companion made by a master, may be of the
-- group. Until now only the characters of the players were: the others saw
-- nothing, uncovered nothing and stood in the way like the creatures.
alter table ds_private.pieces add column companion boolean not null default false;

-- Whose eyes a piece has. Those that no player controls share this name: what
-- they see is of the group, and of no player alone.
create function ds_private.watcher(cid uuid,who uuid) returns uuid
language sql stable set search_path='' as $$
 select case when exists(select from public.memberships m where m.campaign_id=cid and m.user_id=who and m.role='player')
  then who else '00000000-0000-0000-0000-000000000000'::uuid end
$$;
alter table ds_private.dusk drop constraint dusk_campaign_id_player_fkey;
alter table ds_private.dusk add column member uuid generated always as (nullif(player,'00000000-0000-0000-0000-000000000000'::uuid)) stored;
alter table ds_private.dusk add foreign key(campaign_id,member) references public.memberships on delete cascade;

create or replace function ds_private.fighters(cid uuid) returns table(id uuid,scene text,sheet uuid,revision int,player uuid,party boolean,
 label text,hp text,hits int,maximum int,temp int,ac int,init int,speed int,size int,conditions jsonb,monster jsonb)
language sql stable set search_path='' as $$
 with latest as (
  select distinct on (s.sheet_id) s.sheet_id,s.revision,s.player,s.personal,s.data->'fields' as f
  from ds_private.sheets s where s.campaign_id=cid order by s.sheet_id,s.revision desc
 )
 select p.id,p.scene,p.sheet,s.revision,s.player,coalesce(s.personal,false)
   -- Hidden by a master, it is like a hidden creature.
   or (p.companion and s.sheet_id is not null and coalesce((select b.positions->p.id::text->>'shared' from ds_private.published b where b.campaign_id=cid),'true')='true'),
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

create or replace function ds_private.look_around() returns trigger
language plpgsql security definer set search_path='' as $$
declare spots jsonb;
begin
 select jsonb_agg(jsonb_build_array((new.positions->t.id::text->>'x')::int+t.size/2.0,(new.positions->t.id::text->>'y')::int+t.size/2.0))
 into spots from ds_private.fighters(new.campaign_id) t
 where t.party and new.positions ? t.id::text and (old.opened is distinct from new.opened or old.scene is distinct from new.scene
  or old.positions->t.id::text->'x' is distinct from new.positions->t.id::text->'x'
  or old.positions->t.id::text->'y' is distinct from new.positions->t.id::text->'y'
  -- A companion that is shown begins to look.
  or (old.positions->t.id::text->'shared' is distinct from new.positions->t.id::text->'shared'
   and exists(select from ds_private.pieces p where p.id=t.id and p.companion)));
 if spots is not null then perform ds_private.look(new.campaign_id,spots);end if;
 return null;
end $$;

create or replace function ds_private.lamps(cid uuid) returns table(key uuid,spot point,far float8,x0 int,y0 int,x1 int,y1 int,edges lseg[],holder uuid)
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
   ceil(b.w/b.step-0.01)::int,ceil(b.h/b.step-0.01)::int,4,case when t.party then nullif(ds_private.watcher(cid,t.player),'00000000-0000-0000-0000-000000000000') end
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

create or replace function ds_private.dusk_again() returns trigger
language plpgsql security definer set search_path='' as $$
declare whom uuid[];
begin
 -- After a walk only who walked looks again.
 if tg_op='UPDATE' and (old.opened,old.scene,old.map_id,old.revision) is not distinct from (new.opened,new.scene,new.map_id,new.revision) then
  select coalesce(array_agg(distinct ds_private.watcher(new.campaign_id,t.player)),'{}') into whom from ds_private.fighters(new.campaign_id) t
  where t.party and old.positions->t.id::text is distinct from new.positions->t.id::text;
  -- Who carries a torch moves the light for everybody. A piece that was
  -- deleted no longer says whose it was, nor whether it had one.
  -- So does a companion that is hidden or shown.
  if exists(select from ds_private.pieces p where p.campaign_id=new.campaign_id and p.companion
   and old.positions->p.id::text->'shared' is distinct from new.positions->p.id::text->'shared')
   or exists(select from ds_private.pieces p where p.campaign_id=new.campaign_id and p.torch
   and old.positions->p.id::text is distinct from new.positions->p.id::text) or exists(select from jsonb_object_keys(old.positions-array(select jsonb_object_keys(new.positions))) k
   where not exists(select from ds_private.pieces p where p.id::text=k)) then whom:=null;
  elsif whom='{}' then return null;end if;
 end if;
 perform ds_private.dusk_falls(new.campaign_id,whom);
 return null;
end $$;

create or replace function ds_private.dusk_falls(cid uuid,whom uuid[] default null) returns void
language plpgsql set search_path='' set jit=off as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid); s ds_private.scenes; g text; none bytea; r record; spot int; t bytea; d bytea; l record; one record;
begin
 select * into s from ds_private.scenes where id=f.scene;
 if f.unit is null or not coalesce(s.dark,false) then return;end if;
 g:=concat_ws('x',f.unit,f.cols,f.rows);none:=decode(repeat('00',(f.cols*f.rows+7)/8),'hex');
 delete from ds_private.dusk where scene=f.scene and grid<>g;
 -- What was discovered by day is remembered at night.
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept,known) values(f.scene,cid,null,g,none,none,none,
  coalesce((select x.tiles from ds_private.fog x where x.scene=f.scene and x.player is null and x.grid=g),none)) on conflict do nothing;
 insert into ds_private.dusk(scene,campaign_id,player,grid,tiles,dim,kept,known)
  select f.scene,cid,m.who,g,k.kept,none,k.kept,ds_private.both(k.kept,coalesce((select x.tiles from ds_private.fog x
   where x.scene=f.scene and (x.player=m.who or x.player is null) and x.grid=g order by x.player nulls last limit 1),none)) from (
   select user_id as who from public.memberships where campaign_id=cid and role='player'
   union all select '00000000-0000-0000-0000-000000000000'::uuid) m join ds_private.dusk k on k.scene=f.scene and k.player is null on conflict do nothing;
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
   select t.id,w.player,t.size,(b.positions->t.id::text->>'x')::int as x,(b.positions->t.id::text->>'y')::int as y,ds_private.darkvision(h.data->'fields') as keen
   from board b cross join ds_private.fighters(cid) t join ds_private.sheets h on h.campaign_id=cid and h.sheet_id=t.sheet and h.revision=t.revision
   cross join lateral (select ds_private.watcher(cid,t.player) as player) w
   where t.party and b.positions ? t.id::text and s.sight>0 and (whom is null or w.player=any(whom))
  ), eyes as materialized (
   select row_number() over() as n,b.id,b.player,b.keen,e.x,e.y,greatest(b.keen,s.sight) as far from bodies b
   cross join lateral (select b.x+b.size/2.0 as x,b.y+b.size/2.0 as y) e
  ), around as materialized (
   select e.n,h.way,h.walls from eyes e cross join lateral ds_private.barriers(point(e.x,e.y),array(select edge from walls
    where box(edge[0],edge[1]) && box(point(e.x-e.far,e.y-e.far),point(e.x+e.far,e.y+e.far)))) h
  ), points as materialized (
   select e.n,e.id,e.player,e.x,e.y,c.inside,cy/f.unit*f.cols+cx/f.unit as tile,p.px,p.py,p.light,ds_private.direction(point(e.x,e.y),p.px,p.py) as way from eyes e
   cross join lateral generate_series(greatest(0,floor(e.x-e.far)::int),least(f.cols*f.unit-1,floor(e.x+e.far)::int)) cx
   cross join lateral generate_series(greatest(0,floor(e.y-e.far)::int),least(f.rows*f.unit-1,floor(e.y+e.far)::int)) cy
   cross join lateral (select e.keen>0 and away<=(e.keen+0.5)^2 as inside,away<=(s.sight+0.5)^2 as within
    from (select (cx+0.5-e.x)^2+(cy+0.5-e.y)^2 as away) m offset 0) c
   cross join lateral (select cx+dx as px,cy+dy as py,case when c.within then coalesce((
     select max(get_byte(a.points,(((cy-a.y0)*(a.x1-a.x0+1)+cx-a.x0)*5+k-1))) from lamps a where cx between a.x0 and a.x1 and cy between a.y0 and a.y1
      and (a.holder is null or a.holder=e.player or not s.own_light)),0) else 0 end as light
    from (values(1,0.5,0.5),(2,0.15,0.15),(3,0.85,0.15),(4,0.15,0.85),(5,0.85,0.85)) corner(k,dx,dy) where c.inside or c.within offset 0) p
   where p.light>0 or c.inside
  ), found as materialized (
   -- Eye and lamp must reach the same point: a wall may cut a square in two.
   select p.id,p.player,p.tile,least(2,p.light+p.inside::int) as level from points p left join around h on h.n=p.n and h.way=p.way
   where not exists(select from unnest(h.walls) w where w ?# lseg(point(p.x,p.y),point(p.px,p.py)))
   -- Even in full darkness one knows where one stands.
   union all select b.id,b.player,(b.y+dy)/f.unit*f.cols+(b.x+dx)/f.unit,1 from bodies b
    cross join generate_series(0,b.size-1) dx cross join generate_series(0,b.size-1) dy
  ), best as (
   select player,tile,max(level) as level from found group by player,tile
  )
  select k.player,k.kept,array_agg(b.tile) filter(where b.tile is not null) as tiles,array_agg(b.tile) filter(where b.level=1) as dims,
   (select jsonb_object_agg(e.id,e.tiles) from (select o.id,to_jsonb(array_agg(distinct o.tile)) as tiles from found o where o.player=k.player group by o.id) e) as each
  from ds_private.dusk k left join best b on b.player=k.player
  where k.scene=f.scene and k.player is not null and (whom is null or k.player=any(whom)) group by k.player,k.kept
 loop
  t:=r.kept;d:=none;
  foreach spot in array coalesce(r.tiles,'{}') loop t:=set_bit(t,spot,1);end loop;
  foreach spot in array coalesce(r.dims,'{}') loop if get_bit(r.kept,spot)=0 then d:=set_bit(d,spot,1);end if;end loop;
  update ds_private.dusk set tiles=t,dim=d,known=ds_private.both(known,t) where scene=f.scene and player=r.player and (tiles,dim) is distinct from (t,d);
  for one in select key::uuid as id,value as tiles from jsonb_each(coalesce(r.each,'{}')) loop
   t:=none;
   foreach spot in array array(select jsonb_array_elements_text(one.tiles)::int) loop t:=set_bit(t,spot,1);end loop;
   insert into ds_private.recollections as x(scene,piece,grid,tiles) values(f.scene,one.id,g,t)
   on conflict(scene,piece) do update set grid=excluded.grid,tiles=case when x.grid=excluded.grid then ds_private.both(x.tiles,excluded.tiles) else excluded.tiles end
   where (x.grid,x.tiles) is distinct from (excluded.grid,case when x.grid=excluded.grid then ds_private.both(x.tiles,excluded.tiles) else excluded.tiles end);
  end loop;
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
  select d.scene,d.campaign_id,d.player,d.grid,d.known from ds_private.dusk d join ds_private.scenes s on s.id=d.scene and s.recall
  where d.scene=sid and d.player is distinct from '00000000-0000-0000-0000-000000000000'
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

create or replace function public.forget_seen(cid uuid,piece uuid) returns void
language plpgsql security definer set search_path='' as $$
declare f ds_private.fogged; who uuid; g text; d ds_private.dusk; gone int[]; spot int; r record; k bytea;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select ds_private.watcher(cid,t.player) into who from ds_private.fighters(cid) t where t.id=forget_seen.piece and t.party;
 f:=ds_private.fog_ground(cid);g:=concat_ws('x',f.unit,f.cols,f.rows);
 if who is null or not exists(select from ds_private.scenes s where s.id=f.scene and s.dark) then raise invalid_parameter_value;end if;
 delete from ds_private.recollections x where x.scene=f.scene and x.piece=forget_seen.piece;
 -- What it sees now is remembered again at once.
 perform ds_private.dusk_falls(cid);
 select * into d from ds_private.dusk x where x.scene=f.scene and x.player=who and x.grid=g;
 if not found then return;end if;
 select coalesce(array_agg(n),'{}') into gone from generate_series(0,f.cols*f.rows-1) n
 where get_bit(d.known,n)=1 and get_bit(d.tiles,n)=0 and get_bit(d.kept,n)=0 and not exists(
  select from ds_private.recollections x join ds_private.fighters(cid) t on t.id=x.piece and t.party and ds_private.watcher(cid,t.player)=who
  where x.scene=f.scene and x.grid=g and get_bit(x.tiles,n)=1);
 k:=d.known;
 foreach spot in array gone loop k:=set_bit(k,spot,0);end loop;
 update ds_private.dusk x set known=k where x.scene=f.scene and x.player=who;
 -- The group remembers what any of its players does.
 select ds_private.both(x.kept,x.tiles) into k from ds_private.dusk x where x.scene=f.scene and x.player is null;
 for r in select x.known from ds_private.dusk x where x.scene=f.scene and x.player is not null loop k:=ds_private.both(k,r.known);end loop;
 update ds_private.dusk x set known=k where x.scene=f.scene and x.player is null;
 -- Nor does it come back with the light.
 if gone<>'{}' and exists(select from ds_private.fog x where x.scene=f.scene) then
  if who<>'00000000-0000-0000-0000-000000000000' then perform ds_private.uncover(f,cid,who,gone,false);
  else
   -- By day what a companion sees is of everybody: it goes if nobody else knows it.
   select array_agg(n) into gone from unnest(gone) n where get_bit(k,n)=0;
   if gone is not null then perform ds_private.uncover(f,cid,null,gone,false);end if;
  end if;
 end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

create or replace function ds_private.tokens(cid uuid) returns jsonb
language sql stable set search_path='' as $$
 with b as (select * from ds_private.board_plan where campaign_id=cid),
 me as (select coalesce(ds_private.campaign_role(cid),'') in ('owner','dm') as dm),
 seen as materialized (select ds_private.fog_of(cid,auth.uid()) as fog),
 rows as (select f.*,b.positions->f.id::text as pos,coalesce(f.player=auth.uid(),false) as mine,me.dm,b.step,b.w,b.h
  from ds_private.fighters(cid) f cross join b cross join me)
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'label',i.label,'position',i.pos,'control',i.dm or i.mine,'mine',i.mine,'party',i.party,
  'size',i.size,'torch',(select p.torch from ds_private.pieces p where p.id=i.id),'conditions',i.conditions,'art',i.monster->>'art',
  'state',case when i.hits is null then null when i.hits<=0 then 'down' when i.hits*2<=i.maximum then 'bloodied' else 'fine' end,
  'scene',case when i.dm then i.scene end,
  'hp',case when i.dm or i.mine then i.hp end)
  ||case when i.dm or i.mine then jsonb_build_object('maximum',i.maximum,'temp',i.temp,'ac',i.ac,'init',i.init,
   'speed',i.speed,'sheet',i.sheet)
   -- Companions read the sheets of the group: here is whose piece it is.
   when i.party and exists(select from ds_private.sheets s where s.sheet_id=i.sheet and s.personal) then jsonb_build_object('sheet',i.sheet) else '{}' end
  ||case when i.dm and i.monster is not null then jsonb_build_object('monster',i.monster) else '{}' end
  ||case when i.dm and exists(select from ds_private.sheets s where s.sheet_id=i.sheet and not s.personal)
   then jsonb_build_object('companion',(select p.companion from ds_private.pieces p where p.id=i.id)) else '{}' end
  order by i.id),'[]')
 from rows i where i.dm or ((i.mine or i.pos->>'shared'='true') and exists(
  select from seen,generate_series(0,i.size-1) dx,generate_series(0,i.size-1) dy
  where ds_private.lit(seen.fog,(i.pos->>'x')::int+dx,(i.pos->>'y')::int+dy)))
$$;

-- A master decides which of its characters are of the group. Who joins is shown.
create function public.set_companion(cid uuid,piece uuid,joined boolean) returns void
language plpgsql security definer set search_path='' as $$
declare pos jsonb; who record;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select f.* into who from ds_private.fighters(cid) f where f.id=piece;
 if joined is null or who.sheet is null or exists(select from ds_private.sheets s where s.sheet_id=who.sheet and s.personal)
 then raise invalid_parameter_value;end if;
 update ds_private.pieces p set companion=joined where p.id=piece and p.companion<>joined;
 if not found then return;end if;
 if joined then
  update ds_private.published p set positions=jsonb_set(p.positions,array[piece::text,'shared'],'true')
  where p.campaign_id=cid and p.positions->piece::text->>'shared'='false';
  select p.positions->piece::text into pos from ds_private.published p where p.campaign_id=cid;
  if pos is not null then
   perform ds_private.look(cid,jsonb_build_array(jsonb_build_array((pos->>'x')::int+who.size/2.0,(pos->>'y')::int+who.size/2.0)));
  end if;
 end if;
 perform ds_private.dusk_falls(cid);
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- The dark scenes in play count them from now.
do $$
declare r record;
begin
 for r in select p.campaign_id from ds_private.published p join ds_private.scenes s on s.id=p.scene and s.dark loop
  perform ds_private.dusk_falls(r.campaign_id);
 end loop;
end $$;

revoke all on function ds_private.watcher from public,anon,authenticated;
revoke all on function public.set_companion from public,anon;
grant execute on function public.set_companion to authenticated;
