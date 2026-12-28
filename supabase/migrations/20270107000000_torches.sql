-- A piece may carry a lit torch: in a dark scene its light, bright for 20 ft
-- and dim for 20 more, goes where the piece goes, and everybody sees by it.
alter table ds_private.pieces add column torch boolean not null default false;

create or replace function ds_private.lamps(cid uuid) returns table(key uuid,spot point,far float8,x0 int,y0 int,x1 int,y1 int,edges lseg[])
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
  -- The torch of a hidden creature would give it away: it is not counted.
  union all select point((b.positions->t.id::text->>'x')::int+t.size/2.0,(b.positions->t.id::text->>'y')::int+t.size/2.0),
   ceil(b.w/b.step-0.01)::int,ceil(b.h/b.step-0.01)::int,4
  from ds_private.board_plan b cross join ds_private.fighters(cid) t join ds_private.pieces p on p.id=t.id and p.torch
  where b.campaign_id=cid and b.positions ? t.id::text and (t.party or b.positions->t.id::text->>'shared'='true')
 ), near as (
  select m.*,array(select w.edge from drawn w where w.kind in ('wall','door','secret') and w.closed and w.edge<->m.spot>0.02
   and box(w.edge[0],w.edge[1]) && box(m.spot-point(2*m.far,2*m.far),m.spot+point(2*m.far,2*m.far)) order by w.n) as edges
  from measured m
 )
 select distinct on (k.key) k.key,n.spot,n.far,greatest(0,floor(n.spot[0]-2*n.far)::int),greatest(0,floor(n.spot[1]-2*n.far)::int),
  least(n.cols-1,floor(n.spot[0]+2*n.far)::int),least(n.rows-1,floor(n.spot[1]+2*n.far)::int),n.edges
 from near n cross join lateral (select md5(concat_ws('|',n.spot,n.far,n.cols,n.rows,n.edges))::uuid as key) k
$$;

create or replace function ds_private.dusk_again() returns trigger
language plpgsql security definer set search_path='' as $$
declare whom uuid[];
begin
 -- After a walk only who walked looks again.
 if tg_op='UPDATE' and (old.opened,old.scene,old.map_id,old.revision) is not distinct from (new.opened,new.scene,new.map_id,new.revision) then
  select coalesce(array_agg(distinct t.player),'{}') into whom from ds_private.fighters(new.campaign_id) t
  where t.party and old.positions->t.id::text is distinct from new.positions->t.id::text;
  -- Who carries a torch moves the light for everybody. A piece that was
  -- deleted no longer says whose it was, nor whether it had one.
  if exists(select from ds_private.pieces p where p.campaign_id=new.campaign_id and p.torch
   and old.positions->p.id::text is distinct from new.positions->p.id::text) or exists(select from jsonb_object_keys(old.positions-array(select jsonb_object_keys(new.positions))) k
   where not exists(select from ds_private.pieces p where p.id::text=k)) then whom:=null;
  elsif whom='{}' then return null;end if;
 end if;
 perform ds_private.dusk_falls(new.campaign_id,whom);
 return null;
end $$;

-- Who plays a character lights and puts out its torch. The others are of the masters.
create function public.set_torch(cid uuid,piece uuid,lit boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 perform 1 from public.campaigns where id=cid for update;
 actor:=ds_private.campaign_role(cid);
 if actor is null or not exists(select from ds_private.fighters(cid) f where f.id=piece and (actor<>'player' or f.player=auth.uid()))
 then raise insufficient_privilege;end if;
 if lit is null then raise invalid_parameter_value;end if;
 update ds_private.pieces p set torch=lit where p.id=piece and p.torch<>lit;
 if not found then return;end if;
 perform ds_private.dusk_falls(cid);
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
   when i.party then jsonb_build_object('sheet',i.sheet) else '{}' end
  ||case when i.dm and i.monster is not null then jsonb_build_object('monster',i.monster) else '{}' end
  order by i.id),'[]')
 from rows i where i.dm or ((i.mine or i.pos->>'shared'='true') and exists(
  select from seen,generate_series(0,i.size-1) dx,generate_series(0,i.size-1) dy
  where ds_private.lit(seen.fog,(i.pos->>'x')::int+dx,(i.pos->>'y')::int+dy)))
$$;

revoke all on function public.set_torch from public,anon;
grant execute on function public.set_torch to authenticated;
