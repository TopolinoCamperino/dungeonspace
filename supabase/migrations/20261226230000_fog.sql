-- What each player has discovered of a scene, square by square. The picture is
-- in the bucket, cut in tiles: a player receives only the discovered ones.
create table ds_private.fog(
 scene uuid not null references ds_private.scenes on delete cascade,campaign_id uuid not null,
 -- Without a player it is what the whole group knows, and who joins later.
 player uuid,
 grid text not null,tiles bytea not null,
 unique nulls not distinct(scene,player),
 foreign key(campaign_id,player) references public.memberships on delete cascade
);
alter table ds_private.fog enable row level security;
revoke all on ds_private.fog from public,anon,authenticated;
-- How many squares a character sees around. Zero leaves everything to the master.
alter table ds_private.scenes add column sight int not null default 12 check(sight between 0 and 24);
-- Which cut of the picture is in the bucket.
alter table ds_private.maps add column cut uuid;

create type ds_private.fogged as(
 scene uuid,map_id uuid,key uuid,step numeric,w int,h int,unit int,cols int,rows int,
 tiles bytea,zones int[]);

-- A tile is one square, or more on the largest maps. The page counts the same way.
create function ds_private.fog_unit(cols int,rows int) returns int
language sql immutable strict set search_path='' as $$
 select min(k) from generate_series(1,greatest(cols,rows)) k where ceil(cols/k::numeric)*ceil(rows/k::numeric)<=3600
$$;

create function ds_private.fog_ground(cid uuid) returns ds_private.fogged
language plpgsql stable set search_path='' as $$
declare f ds_private.fogged; picture jsonb; across int; down int;
begin
 select p.scene,b.map_id,b.step,b.w,b.h,m.library into f.scene,f.map_id,f.step,f.w,f.h,picture
 from ds_private.board_plan b join ds_private.published p using(campaign_id) join ds_private.maps m on m.id=b.map_id
 where b.campaign_id=cid;
 if f.scene is null or picture is null then return f;end if;
 across:=greatest(1,ceil(f.w/f.step-0.01));down:=greatest(1,ceil(f.h/f.step-0.01));
 f.unit:=ds_private.fog_unit(across,down);
 f.cols:=ceil(across/f.unit::numeric);f.rows:=ceil(down/f.unit::numeric);
 f.key:=md5(concat_ws('|',picture->>'player',picture->>'x',picture->>'y',picture->>'w',picture->>'h',f.w,f.h,f.step))::uuid;
 return f;
end $$;

-- What a player knows of the map at the table. Views shared before the tiles
-- still count, until the master uncovers something in the new way.
create function ds_private.fog_of(cid uuid,who uuid) returns ds_private.fogged
language plpgsql stable set search_path='' as $$
declare f ds_private.fogged:=ds_private.fog_ground(cid);
begin
 if f.unit is not null then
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

create function ds_private.lit(f ds_private.fogged,x int,y int) returns boolean
language sql immutable set search_path='' as $$
 select case
  when f.tiles is not null then x>=0 and y>=0 and x/f.unit<f.cols and y/f.unit<f.rows
   and get_bit(f.tiles,y/f.unit*f.cols+x/f.unit)=1
  when f.zones is not null then coalesce(ds_private.zone_for_cell(x,y,f.step,f.w,f.h)=any(f.zones),false)
  else false end
$$;

-- Walls and doors that touch what is discovered, to find the way. A secret
-- door looks like a wall until it is open.
create function ds_private.known_walls(f ds_private.fogged,edges jsonb,opened int[]) returns jsonb
language sql stable set search_path='' as $$
 with e as (
  select n-1 as i,value->>'kind' as kind,(value#>>'{a,x}')::float8 as ax,(value#>>'{a,y}')::float8 as ay,
   (value#>>'{b,x}')::float8 as bx,(value#>>'{b,y}')::float8 as by,coalesce((value->>'width')::float8,0.1) as width,(n-1)::int=any(opened) as open
  from jsonb_array_elements(edges) with ordinality t(value,n)
  where value->>'kind'<>'light' and value->>'physical' is distinct from 'false'
 ), sized as (
  select *,greatest(1,ceil(|/((bx-ax)^2+(by-ay)^2)/f.step*2))::int as parts from e where (ax,ay)<>(bx,by)
 ), seen as (
  select s.i,min(p) as first,max(p)+1 as last from sized s cross join generate_series(0,s.parts-1) p
  cross join (values(0.2),(-0.2)) side(d)
  where ds_private.lit(f,
   floor((ax+(bx-ax)*(p+0.5)/parts-(by-ay)/(|/((bx-ax)^2+(by-ay)^2))*d*f.step)/f.step)::int,
   floor((ay+(by-ay)*(p+0.5)/parts+(bx-ax)/(|/((bx-ax)^2+(by-ay)^2))*d*f.step)/f.step)::int)
  group by s.i
 ), shown as (
  select row_number() over(order by s.i)-1 as n,s.open and s.kind in ('door','secret') as open,
   case when s.kind='door' or s.open then 'door' else 'wall' end as kind,s.width,
   case when s.kind in ('door','secret') then 0 else seen.first end/s.parts::float8 as t0,
   case when s.kind in ('door','secret') then s.parts else seen.last end/s.parts::float8 as t1,ax,ay,bx,by
  from sized s join seen on seen.i=s.i
 )
 select jsonb_build_object('edges',coalesce(jsonb_agg(jsonb_build_object('kind',kind,'width',width,
   'a',jsonb_build_object('x',ax+(bx-ax)*t0,'y',ay+(by-ay)*t0),
   'b',jsonb_build_object('x',ax+(bx-ax)*t1,'y',ay+(by-ay)*t1)) order by n),'[]'),
  'opened',coalesce(jsonb_agg(n) filter(where open),'[]')) from shown
$$;

-- Changes what is known. Without a player it changes for everybody.
create function ds_private.uncover(f ds_private.fogged,cid uuid,who uuid,spots int[],shown boolean) returns void
language plpgsql set search_path='' as $$
declare g text:=concat_ws('x',f.unit,f.cols,f.rows); size int:=(f.cols*f.rows+7)/8; r record; mask bytea; spot int;
begin
 -- Another grid makes the old squares meaningless.
 delete from ds_private.fog where scene=f.scene and grid<>g;
 insert into ds_private.fog(scene,campaign_id,player,grid,tiles)
 values(f.scene,cid,null,g,decode(repeat('00',size),'hex')) on conflict do nothing;
 if who is not null then
  insert into ds_private.fog(scene,campaign_id,player,grid,tiles)
  select f.scene,cid,who,g,tiles from ds_private.fog where scene=f.scene and player is null on conflict do nothing;
 end if;
 for r in select player,tiles from ds_private.fog where scene=f.scene and (who is null or player=who) loop
  if spots is null then mask:=decode(repeat(case when shown then 'ff' else '00' end,size),'hex');
  else
   mask:=r.tiles;
   foreach spot in array spots loop mask:=set_bit(mask,spot,shown::int);end loop;
  end if;
  if mask<>r.tiles then
   update ds_private.fog set tiles=mask where scene=f.scene and player is not distinct from r.player;
  end if;
 end loop;
end $$;

create function public.reveal(cid uuid,scene int,who uuid,spots int[],shown boolean) returns void
language plpgsql security definer set search_path='' as $$
declare f ds_private.fogged;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.published where campaign_id=cid and generation=reveal.scene) then
  raise exception 'Scena cambiata' using errcode='PT409';end if;
 f:=ds_private.fog_ground(cid);
 if f.unit is null or shown is null
  or (who is not null and not exists(select from public.memberships where campaign_id=cid and user_id=who and role='player'))
  or exists(select from unnest(spots) s where s is null or s<0 or s>=f.cols*f.rows) then raise invalid_parameter_value;end if;
 perform ds_private.uncover(f,cid,who,spots,shown);
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

create function public.set_sight(cid uuid,scene int,squares int) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.scenes s set sight=squares from ds_private.published p
 where p.campaign_id=cid and p.generation=set_sight.scene and s.id=p.scene;
 if not found then raise exception 'Scena cambiata' using errcode='PT409';end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid;
end $$;

-- The browser of a master cuts the picture once and says so here.
create function public.tiles_ready(cid uuid,mid uuid,key uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.maps set cut=key where campaign_id=cid and id=mid and library is not null;
 if not found then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=cid and map_id=mid;
end $$;

-- What the bucket may give of a map to who asks, if it is the one at the table.
create function public.seen_tiles(cid uuid,mid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f ds_private.fogged;
begin
 if ds_private.campaign_role(cid) is null then return null;end if;
 f:=ds_private.fog_of(cid,auth.uid());
 if f.map_id is distinct from mid or f.tiles is null then return null;end if;
 return jsonb_build_object('key',f.key,'tiles',encode(f.tiles,'hex'));
end $$;

revoke all on function ds_private.fog_unit,ds_private.fog_ground,ds_private.fog_of,ds_private.lit,ds_private.known_walls,ds_private.uncover
 from public,anon,authenticated;
revoke all on function public.reveal,public.set_sight,public.tiles_ready,public.seen_tiles from public,anon,authenticated;
grant execute on function public.reveal,public.set_sight,public.tiles_ready,public.seen_tiles to authenticated;
