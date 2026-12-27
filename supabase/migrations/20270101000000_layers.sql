-- The table in layers: the map, the pieces, what only masters see, what covers
-- the pieces. A piece is on the layer of the masters while it is not shared.
-- Every function already used by the open pages keeps its shape.

alter table ds_private.marks add column layer text not null default 'pieces' check(layer in ('map','pieces','master','over'));
drop trigger signal_marks on ds_private.marks;
create trigger signal_marks after insert or update or delete on ds_private.marks for each row execute function ds_private.signal_table();

-- Texts and pictures laid on a scene by the masters. The unit is the square.
create table ds_private.props(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns on delete cascade,
 scene uuid references ds_private.scenes on delete cascade,
 layer text not null check(layer in ('map','master','over')),
 x numeric not null check(x between -60 and 9999),y numeric not null check(y between -60 and 9999),
 w numeric not null check(w between 0.2 and 60),h numeric not null check(h between 0.2 and 60),
 body text not null check(length(btrim(body)) between 1 and 500),
 picture text check(length(picture)<=400000 and picture ~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'),
 made timestamptz not null default clock_timestamp()
);
create index props_scene on ds_private.props(campaign_id,scene);
alter table ds_private.props enable row level security;
revoke all on ds_private.props from public,anon,authenticated;
create trigger signal_props after insert or update or delete on ds_private.props for each row execute function ds_private.signal_table();

-- What the caller may see of the scene at the table. A player never receives the
-- layer of the masters, nor what lies wholly where nothing is discovered.
create function ds_private.seen_props(cid uuid) returns setof uuid
language sql stable set search_path='' as $$
 with me as (select ds_private.campaign_role(cid) as actor),
 seen as materialized (select ds_private.fog_of(cid,auth.uid()) as fog from me where actor='player')
 select r.id from ds_private.props r join ds_private.published p on p.campaign_id=r.campaign_id and p.scene is not distinct from r.scene cross join me
 where r.campaign_id=cid and (me.actor in ('owner','dm') or (me.actor='player' and r.layer<>'master' and exists(
  select from seen,generate_series(floor(r.x)::int,ceil(r.x+r.w)::int-1) cx,generate_series(floor(r.y)::int,ceil(r.y+r.h)::int-1) cy
  where cx>=0 and cy>=0 and ds_private.lit(seen.fog,cx,cy))))
$$;
create function ds_private.props_of(cid uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'layer',r.layer,'x',r.x,'y',r.y,'w',r.w,'h',r.h,'body',r.body,
  'image',r.picture is not null) order by r.made,r.id),'[]')
 from ds_private.props r where r.id in (select ds_private.seen_props(cid))
$$;

-- Pictures travel once, apart from the table that is read again and again.
create function public.prop_picture(cid uuid,prop uuid) returns text
language sql stable security definer set search_path='' as $$
 select r.picture from ds_private.props r where r.campaign_id=cid and r.id=prop and r.id in (select ds_private.seen_props(cid))
$$;

create function public.add_prop(cid uuid,scene int,layer text,x numeric,y numeric,w numeric,h numeric,body text,picture text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare made uuid; stage uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select p.scene into stage from ds_private.published p where p.campaign_id=cid and p.generation=add_prop.scene;
 if not found then raise exception 'Scena cambiata' using errcode='PT409';end if;
 if (select count(*) from ds_private.props r where r.campaign_id=cid and r.scene is not distinct from stage)>=60
  or (add_prop.picture is not null and (select count(*) from ds_private.props r where r.campaign_id=cid and r.picture is not null)>=60)
 then raise exception 'Troppi contenuti' using errcode='PT422';end if;
 insert into ds_private.props(campaign_id,scene,layer,x,y,w,h,body,picture)
 values(cid,stage,add_prop.layer,add_prop.x,add_prop.y,add_prop.w,add_prop.h,btrim(add_prop.body),add_prop.picture) returning id into made;
 return made;
exception when check_violation or not_null_violation then raise invalid_parameter_value;
end $$;

-- What is not given stays as it is.
create function public.edit_prop(cid uuid,prop uuid,layer text default null,x numeric default null,y numeric default null,
 w numeric default null,h numeric default null,body text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.props r set layer=coalesce(edit_prop.layer,r.layer),x=coalesce(edit_prop.x,r.x),y=coalesce(edit_prop.y,r.y),
  w=coalesce(edit_prop.w,r.w),h=coalesce(edit_prop.h,r.h),body=coalesce(btrim(edit_prop.body),r.body)
 where r.campaign_id=cid and r.id=prop;
 if not found then raise exception 'Contenuto eliminato' using errcode='PT409';end if;
exception when check_violation then raise invalid_parameter_value;
end $$;

create function public.drop_prop(cid uuid,prop uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 delete from ds_private.props r where r.campaign_id=cid and r.id=prop;
end $$;

-- A drawing is born on its layer: a secret one is never shown, not even for a moment.
create function public.pin_on_layer(cid uuid,sketch jsonb,layer text) returns uuid
language plpgsql security definer set search_path='' as $$
declare made uuid; stage uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select p.scene into stage from ds_private.published p where p.campaign_id=cid;
 if not found or (select count(*) from ds_private.marks m where m.campaign_id=cid and m.scene is not distinct from stage)>=30
 then raise invalid_parameter_value;end if;
 insert into ds_private.marks(campaign_id,scene,author,sketch,layer)
 values(cid,stage,auth.uid(),ds_private.sketch(pin_on_layer.sketch),pin_on_layer.layer) returning id into made;
 return made;
exception when check_violation or not_null_violation then raise invalid_parameter_value;
end $$;

create function public.move_sketches(cid uuid,marks uuid[],layer text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.marks m set layer=move_sketches.layer where m.campaign_id=cid and m.id=any(move_sketches.marks);
exception when check_violation or not_null_violation then raise invalid_parameter_value;
end $$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged;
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

revoke all on function ds_private.seen_props,ds_private.props_of from public,anon,authenticated;
revoke all on function public.prop_picture,public.add_prop,public.edit_prop,public.drop_prop,public.pin_on_layer,public.move_sketches from public,anon;
grant execute on function public.prop_picture,public.add_prop,public.edit_prop,public.drop_prop,public.pin_on_layer,public.move_sketches to authenticated;
