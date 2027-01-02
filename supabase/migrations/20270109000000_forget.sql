-- What each piece has seen of a dark scene, to forget that of one alone. What
-- was seen before this is of no piece: it goes with the first that forgets.
create table ds_private.recollections(
 scene uuid not null references ds_private.scenes on delete cascade,piece uuid not null references ds_private.pieces on delete cascade,
 grid text not null,tiles bytea not null,
 primary key(scene,piece)
);
create index recollections_piece on ds_private.recollections(piece);
alter table ds_private.recollections enable row level security;
revoke all on ds_private.recollections from public,anon,authenticated;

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
   select t.id,t.player,t.size,(b.positions->t.id::text->>'x')::int as x,(b.positions->t.id::text->>'y')::int as y,ds_private.darkvision(h.data->'fields') as keen
   from board b cross join ds_private.fighters(cid) t join ds_private.sheets h on h.campaign_id=cid and h.sheet_id=t.sheet and h.revision=t.revision
   where t.party and b.positions ? t.id::text and s.sight>0 and (whom is null or t.player=any(whom))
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

-- Its player keeps what is seen now, what the other pieces of the same player
-- remember, and what a master uncovered by hand.
create function public.forget_seen(cid uuid,piece uuid) returns void
language plpgsql security definer set search_path='' as $$
declare f ds_private.fogged; who uuid; g text; d ds_private.dusk; gone int[]; spot int; r record; k bytea;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select t.player into who from ds_private.fighters(cid) t where t.id=forget_seen.piece and t.party;
 f:=ds_private.fog_ground(cid);g:=concat_ws('x',f.unit,f.cols,f.rows);
 if who is null or not exists(select from ds_private.scenes s where s.id=f.scene and s.dark) then raise invalid_parameter_value;end if;
 delete from ds_private.recollections x where x.scene=f.scene and x.piece=forget_seen.piece;
 -- What it sees now is remembered again at once.
 perform ds_private.dusk_falls(cid);
 select * into d from ds_private.dusk x where x.scene=f.scene and x.player=who and x.grid=g;
 if not found then return;end if;
 select coalesce(array_agg(n),'{}') into gone from generate_series(0,f.cols*f.rows-1) n
 where get_bit(d.known,n)=1 and get_bit(d.tiles,n)=0 and get_bit(d.kept,n)=0 and not exists(
  select from ds_private.recollections x join ds_private.fighters(cid) t on t.id=x.piece and t.party and t.player=who
  where x.scene=f.scene and x.grid=g and get_bit(x.tiles,n)=1);
 k:=d.known;
 foreach spot in array gone loop k:=set_bit(k,spot,0);end loop;
 update ds_private.dusk x set known=k where x.scene=f.scene and x.player=who;
 -- The group remembers what any of its players does.
 select ds_private.both(x.kept,x.tiles) into k from ds_private.dusk x where x.scene=f.scene and x.player is null;
 for r in select x.known from ds_private.dusk x where x.scene=f.scene and x.player is not null loop k:=ds_private.both(k,r.known);end loop;
 update ds_private.dusk x set known=k where x.scene=f.scene and x.player is null;
 -- Nor does it come back with the light.
 if gone<>'{}' and exists(select from ds_private.fog x where x.scene=f.scene) then perform ds_private.uncover(f,cid,who,gone,false);end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

revoke all on function public.forget_seen from public,anon;
grant execute on function public.forget_seen to authenticated;
