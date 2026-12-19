-- Positions are scoped to one published generation. A fresh publication starts empty.
alter table ds_private.published
 add column positions jsonb not null default '{}',
 add column opened integer[] not null default '{}',
 add column board_version uuid not null default gen_random_uuid();
alter table ds_private.views
 add column zones integer[] not null default '{}',
 add column image_key uuid not null default gen_random_uuid();

create function ds_private.reset_board() returns trigger
language plpgsql set search_path='' as $$
begin
 new.positions:='{}'; new.opened:='{}'; new.board_version:=gen_random_uuid();
 return new;
end $$;
revoke all on function ds_private.reset_board from public,anon,authenticated;
create trigger reset_board before update of generation on ds_private.published
for each row execute function ds_private.reset_board();

-- Legacy shares carry no permission to see pieces. A replacement gets a fresh image key.
create function public.share_board(cid uuid,recipient uuid,version int,png text,visible_zones int[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if visible_zones is null or cardinality(visible_zones)>64 or
 exists(select from unnest(visible_zones) z where z is null or z not between 0 and 63)
 then raise invalid_parameter_value;end if;
 perform public.share_view(cid,recipient,version,png);
 update ds_private.views set zones=visible_zones where campaign_id=cid and player=recipient;
end $$;

create function ds_private.zone_for_cell(cx int,cy int,step numeric,w int,h int) returns int
language sql immutable strict set search_path='' as $$
 select (ceil((floor((cx+0.5)*step)+1)*8/w)-1)::int
      + 8*(ceil((floor((cy+0.5)*step)+1)*8/h)-1)::int
$$;
revoke all on function ds_private.zone_for_cell from public,anon,authenticated;

create view ds_private.board_plan as
 select p.*,s.data->'edges' as edges,(s.data->>'step')::numeric as step,
 ('x'||encode(substring(m.original from 17 for 4),'hex'))::bit(32)::int as w,
 ('x'||encode(substring(m.original from 21 for 4),'hex'))::bit(32)::int as h
 from ds_private.published p join ds_private.plans s using(map_id,revision)
 join ds_private.maps m on m.id=p.map_id and m.campaign_id=p.campaign_id;
revoke all on ds_private.board_plan from public,anon,authenticated;

create function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 dm boolean:=ds_private.campaign_role(cid) in ('owner','dm');
 board ds_private.board_plan;
 image_id uuid; zones int[]; png text; tokens jsonb;
begin
 if dm is null then raise insufficient_privilege;end if;
 select * into board from ds_private.board_plan where campaign_id=cid;
 if not found then return null;end if;
 if dm then
  image_id:=board.map_id;
  if known_image is distinct from image_id then png:=public.map_image(cid,board.map_id);end if;
 else
  select v.image_key,v.zones into image_id,zones from ds_private.views v
  where v.campaign_id=cid and v.player=auth.uid() and v.generation=board.generation;
  if not found then return null;end if;
  if known_image is distinct from image_id then png:=public.player_view(cid);end if;
 end if;

 with latest as (
  select distinct on (s.sheet_id) s.sheet_id,s.player,s.data->'fields' as fields
  from ds_private.sheets s where s.campaign_id=cid order by s.sheet_id,s.revision desc
 ), inventory as (
  select p.id,p.scene,s.fields,s.player=auth.uid() as mine,board.positions->p.id::text as pos
  from ds_private.pieces p join latest s on s.sheet_id=p.sheet where p.campaign_id=cid
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'label',i.fields->>'Nome','scene',case when dm then i.scene end,
   'hp',case when dm or i.mine then i.fields->>'PF' end,
   'control',dm or i.mine,'position',i.pos) order by i.id),'[]') into tokens
 from inventory i where dm or ((i.mine or i.pos->>'shared'='true') and
  ds_private.zone_for_cell((i.pos->>'x')::int,(i.pos->>'y')::int,board.step,board.w,board.h)=any(zones));

 return jsonb_build_object('dm',dm,'version',board.board_version,'generation',board.generation,
  'image',image_id,'png',png,'width',board.w,'height',board.h,'step',board.step,'tokens',tokens,
  'edges',case when dm then board.edges else '[]'::jsonb end,
  'opened',case when dm then board.opened else '{}'::int[] end);
end $$;

create function public.board_action(cid uuid,expected uuid,action text,piece uuid default null,
 cx int default null,cy int default null,door int default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 dm boolean; board ds_private.board_plan; pos jsonb; k text:=piece::text;
 oldx int; oldy int; path lseg; destination point; controller uuid;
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
  select s.player into controller from ds_private.pieces p join ds_private.sheets s
   on s.sheet_id=p.sheet and s.campaign_id=p.campaign_id
   where p.campaign_id=cid and p.id=piece order by s.revision desc limit 1;
  pos:=board.positions->k;
  if controller is null or (not dm and (controller<>auth.uid() or pos is null or action is distinct from 'move'))
  then raise insufficient_privilege;end if;
  if dm and action='remove' and pos is not null then
   board.positions:=board.positions-k;
  elsif dm and action='share' and pos is not null then
   board.positions:=jsonb_set(board.positions,array[k,'shared'],to_jsonb(not (pos->>'shared')::boolean));
  elsif action='move' then
   if cx is null or cy is null or cx<0 or cy<0 or (cx+1.0)*board.step>board.w or (cy+1.0)*board.step>board.h
   then raise invalid_parameter_value;end if;
   destination:=point((cx+0.5)*board.step,(cy+0.5)*board.step);
   if pos is not null then
    oldx:=(pos->>'x')::int; oldy:=(pos->>'y')::int;
    if abs(cx-oldx)+abs(cy-oldy)<>1 then raise invalid_parameter_value;end if;
    path:=lseg(point((oldx+0.5)*board.step,(oldy+0.5)*board.step),destination);
    if not dm and not exists(select from ds_private.views v where v.campaign_id=cid
      and v.generation=board.generation and v.player=auth.uid()
      and ds_private.zone_for_cell(oldx,oldy,board.step,board.w,board.h)=any(v.zones)
      and ds_private.zone_for_cell(cx,cy,board.step,board.w,board.h)=any(v.zones))
    then raise invalid_parameter_value;end if;
   end if;
   if exists(select from jsonb_each(board.positions) t where t.value @> jsonb_build_object('x',cx,'y',cy))
    or exists(
     select from jsonb_array_elements(board.edges) with ordinality as seg(e,n)
     cross join lateral (select lseg(point((e#>>'{a,x}')::float8,(e#>>'{a,y}')::float8),
       point((e#>>'{b,x}')::float8,(e#>>'{b,y}')::float8)) as edge) g
     where e->>'kind'<>'light' and e->>'physical' is distinct from 'false'
     and not ((n-1)::int=any(board.opened)) and (destination <@ g.edge or path ?# g.edge))
   then raise invalid_parameter_value;end if;
   board.positions:=jsonb_set(board.positions,array[k],jsonb_build_object('x',cx,'y',cy,
      'shared',coalesce((pos->>'shared')::boolean,false)));
  else raise invalid_parameter_value;end if;
 end if;
 update ds_private.published set positions=board.positions,opened=board.opened,board_version=gen_random_uuid()
 where campaign_id=cid;
end $$;
revoke execute on function public.read_board,public.board_action,public.share_board from public,anon;
grant execute on function public.read_board,public.board_action,public.share_board to authenticated;
