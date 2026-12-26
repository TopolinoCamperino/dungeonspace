-- The maps of a master live in the private bucket, under campaign/CID/MID/.
-- The row keeps their addresses, like for a map of the manuals.
alter table ds_private.maps
 add column created timestamptz not null default now(),
 add column ready boolean not null default true;

-- What was deleted here and is still in the bucket. The site clears it with
-- the permissions of who deleted or uploaded the map.
create table ds_private.discarded_maps(
 map_id uuid primary key,campaign_id uuid not null,uploader uuid not null,remover uuid,
 uploaded boolean not null,created timestamptz not null,cleaned boolean not null default false
);
alter table ds_private.discarded_maps enable row level security;
revoke all on ds_private.discarded_maps from public,anon,authenticated;
create function ds_private.discard_map() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into ds_private.discarded_maps
 values(old.id,old.campaign_id,old.uploader,auth.uid(),coalesce(old.library->>'dm','') like 'campaign/%',old.created);
 return old;
end $$;
create trigger discard_map after delete on ds_private.maps
for each row when (old.library is not null) execute function ds_private.discard_map();

create function public.discarded_maps() returns table(campaign_id uuid,map_id uuid)
language sql stable security definer set search_path='' as $$
 select d.campaign_id,d.map_id from ds_private.discarded_maps d
 where not d.cleaned and auth.uid() in (d.uploader,d.remover) order by d.created limit 50
$$;
create function public.forget_maps(ids uuid[]) returns void
language sql security definer set search_path='' as $$
 update ds_private.discarded_maps set cleaned=true where map_id=any(ids) and auth.uid() in (uploader,remover)
$$;

create function ds_private.map_frame(image jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare k text;
begin
 if jsonb_typeof(image) is distinct from 'object' then raise invalid_parameter_value;end if;
 foreach k in array array['x','y','w','h','width','height'] loop
  if jsonb_typeof(image->k) is distinct from 'number' or (image->>k)::numeric not between 0 and 20000 then raise invalid_parameter_value;end if;
 end loop;
 if (image->>'width') !~ '^\d+$' or (image->>'height') !~ '^\d+$'
 or (image->>'width')::int not between 1 and 4096 or (image->>'height')::int not between 1 and 4096
 or (image->>'w')::numeric<1 or (image->>'h')::numeric<1 then raise invalid_parameter_value;end if;
 return jsonb_build_object('x',image->'x','y',image->'y','w',image->'w','h',image->'h','width',image->'width','height',image->'height');
end $$;

-- The row comes first: the bucket accepts only the files that it announces.
create function public.add_campaign_map(cid uuid,heading text,license_note text,image jsonb,step numeric,variant boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid:=gen_random_uuid(); base text; part jsonb:=ds_private.map_frame(image);
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 delete from ds_private.maps where campaign_id=cid and not ready and created<now()-interval '1 day';
 if (select count(*) from ds_private.maps where campaign_id=cid and library->>'dm' like 'campaign/%')>=100
 or (select count(*) from ds_private.maps where uploader=auth.uid() and library->>'dm' like 'campaign/%' and created>now()-interval '1 day')
  +(select count(*) from ds_private.discarded_maps where uploader=auth.uid() and uploaded and created>now()-interval '1 day')>=100
 then raise exception 'Troppe mappe' using errcode='PT422';end if;
 base:='campaign/'||cid||'/'||mid||'/';
 insert into ds_private.maps(id,campaign_id,title,rights,uploader,ready,library)
 values(mid,cid,btrim(heading),license_note,auth.uid(),false,part||jsonb_build_object(
  'dm',base||'dm','player',base||case when variant then 'player' else 'dm' end,'thumb',base||'thumb'));
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',step,'edges','[]'::jsonb));
 return mid;
end $$;

create function public.finish_campaign_map(cid uuid,mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.maps set ready=true where campaign_id=cid and id=mid and library is not null;
 if not found then raise invalid_parameter_value;end if;
end $$;

-- The only question that the bucket asks before reading or writing. The images
-- of a map are written once. The tiles belong to any map and can be replaced.
create function public.campaign_map_access(cid uuid,mid uuid,part text,writing boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(ds_private.campaign_role(cid) in ('owner','dm'),false) and exists(
  select from ds_private.maps m where m.campaign_id=cid and m.id=mid and m.library is not null and case
   when part='tiles' then true
   when part in ('dm','player','thumb') then
    m.library->>part='campaign/'||cid||'/'||mid||'/'||part and not (writing and m.ready)
   else false end)
$$;

create or replace function public.library_maps(cid uuid) returns table(id uuid,title text,library jsonb)
language sql stable security definer set search_path='' as $$
 select id,title,library from ds_private.maps
 where campaign_id=cid and library is not null and ready and ds_private.campaign_role(cid) in ('owner','dm') order by title
$$;

create function public.plan_version(cid uuid,mid uuid,version int) returns jsonb
language sql stable security definer set search_path='' as $$
 select p.data from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.id=mid and m.campaign_id=cid and p.revision=version and ds_private.campaign_role(cid) in ('owner','dm')
$$;

-- Scenes ready for the table. The one in play lives in published: its row here
-- is brought up to date when another one takes its place.
create table ds_private.scenes(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 80),
 map_id uuid not null,revision int not null,
 positions jsonb not null default '{}',opened integer[] not null default '{}',
 created timestamptz not null default clock_timestamp(),
 foreign key(map_id,revision) references ds_private.plans on delete cascade
);
create index scenes_campaign on ds_private.scenes(campaign_id);
create table ds_private.scene_views(
 scene uuid references ds_private.scenes on delete cascade,campaign_id uuid not null,player uuid,
 redacted bytea not null,zones integer[] not null,image_key uuid not null,
 primary key(scene,player),
 foreign key(campaign_id,player) references public.memberships on delete cascade
);
alter table ds_private.scenes enable row level security;
alter table ds_private.scene_views enable row level security;
revoke all on ds_private.scenes,ds_private.scene_views from public,anon,authenticated;
alter table ds_private.published add column scene uuid references ds_private.scenes on delete cascade;
insert into ds_private.scenes(campaign_id,title,map_id,revision)
 select p.campaign_id,left(btrim(m.title),80),p.map_id,p.revision from ds_private.published p join ds_private.maps m on m.id=p.map_id;
update ds_private.published p set scene=s.id from ds_private.scenes s where s.campaign_id=p.campaign_id;

create view ds_private.scene_plan as
 select s.*,m.title as map_title,m.library,p.data->'edges' as edges,(p.data->>'step')::numeric as step,
 coalesce((m.library->>'width')::int,('x'||encode(substring(m.original from 17 for 4),'hex'))::bit(32)::int) as w,
 coalesce((m.library->>'height')::int,('x'||encode(substring(m.original from 21 for 4),'hex'))::bit(32)::int) as h
 from ds_private.scenes s join ds_private.plans p using(map_id,revision) join ds_private.maps m on m.id=s.map_id;
revoke all on ds_private.scene_plan from public,anon,authenticated;

-- Pieces withdrawn while a scene was away do not come back with it.
create function ds_private.known_positions(cid uuid,positions jsonb) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_object_agg(e.key,e.value),'{}') from jsonb_each(positions) e
 where exists(select from ds_private.pieces p where p.campaign_id=cid and p.id::text=e.key)
$$;

-- Raises when a revision cannot be played.
create function ds_private.playable_plan(cid uuid,mid uuid,version int) returns jsonb
language plpgsql stable set search_path='' as $$
declare plan jsonb; edge jsonb;
begin
 select p.data into plan from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.campaign_id=cid and m.id=mid and p.revision=version and m.ready
 and (m.library is not null or (m.variant is not null and substring(m.variant from 17 for 8)=substring(m.original from 17 for 8)));
 if not found then raise invalid_parameter_value;end if;
 for edge in select jsonb_array_elements(plan->'edges') loop
 if coalesce((edge->>'height')::numeric,0) not between 0.1 and 20 or coalesce((edge->>'width')::numeric,0) not between 0.05 and 1 then raise invalid_parameter_value;end if;
 end loop;
 return plan;
end $$;

create function public.scenes(cid uuid) returns table(
 id uuid,title text,map_id uuid,map_title text,picture text,revision int,latest int,live boolean,placed int)
language sql stable security definer set search_path='' as $$
 select s.id,s.title,s.map_id,m.title,coalesce(m.library->>'thumb',m.library->>'dm'),s.revision,
  (select max(p.revision) from ds_private.plans p where p.map_id=s.map_id),
  coalesce(b.scene=s.id,false),
  (select count(*)::int from jsonb_object_keys(ds_private.known_positions(cid,case when b.scene=s.id then b.positions else s.positions end)))
 from ds_private.scenes s join ds_private.maps m on m.id=s.map_id
 left join ds_private.published b on b.campaign_id=s.campaign_id
 where s.campaign_id=cid and ds_private.campaign_role(cid) in ('owner','dm') order by s.created,s.id
$$;

create function public.read_scene(cid uuid,sid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('map',map_id,'library',library,'width',w,'height',h,'step',step,'edges',edges,
  'positions',ds_private.known_positions(cid,positions),'opened',opened)
 from ds_private.scene_plan where campaign_id=cid and id=sid and ds_private.campaign_role(cid) in ('owner','dm')
$$;

create function public.add_scene(cid uuid,mid uuid,heading text,version int) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 perform ds_private.playable_plan(cid,mid,version);
 if (select count(*) from ds_private.scenes where campaign_id=cid)>=200 then raise exception 'Troppe scene' using errcode='PT422';end if;
 insert into ds_private.scenes(campaign_id,title,map_id,revision) values(cid,btrim(heading),mid,version) returning id into sid;
 return sid;
end $$;

create function public.rename_scene(cid uuid,sid uuid,heading text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 update ds_private.scenes set title=btrim(heading) where campaign_id=cid and id=sid;
 if not found then raise invalid_parameter_value;end if;
end $$;

create function public.delete_scene(cid uuid,sid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if exists(select from ds_private.published where campaign_id=cid and scene=sid) then
  raise exception 'Scena al tavolo' using errcode='PT409';end if;
 delete from ds_private.scenes where campaign_id=cid and id=sid;
end $$;

create function public.open_scene(cid uuid,sid uuid,expected int) returns int
language plpgsql security definer set search_path='' as $$
declare live ds_private.published; target ds_private.scenes;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into target from ds_private.scenes where campaign_id=cid and id=sid;
 if not found then raise invalid_parameter_value;end if;
 select * into live from ds_private.published where campaign_id=cid;
 if expected is distinct from coalesce(live.generation,0) then raise exception 'Conflitto' using errcode='PT409';end if;
 if live.scene=sid then return live.generation;end if;
 if live.encounter is not null then raise exception 'Concludi lo scontro prima di cambiare scena' using errcode='PT409';end if;
 update ds_private.scenes set positions=live.positions,opened=live.opened where id=live.scene;
 delete from ds_private.scene_views where scene=live.scene;
 insert into ds_private.scene_views(scene,campaign_id,player,redacted,zones,image_key)
  select live.scene,cid,player,redacted,zones,image_key from ds_private.views
  where campaign_id=cid and generation=live.generation and live.scene is not null;
 delete from ds_private.views where campaign_id=cid;
 insert into ds_private.published(campaign_id,map_id,revision,generation,scene)
 values(cid,target.map_id,target.revision,expected+1,sid)
 on conflict(campaign_id) do update set map_id=excluded.map_id,revision=excluded.revision,
  generation=excluded.generation,scene=excluded.scene;
 -- The trigger on generation has just cleared the table.
 update ds_private.published set positions=ds_private.known_positions(cid,target.positions),opened=target.opened
 where campaign_id=cid;
 insert into ds_private.views(campaign_id,player,generation,redacted,zones,image_key)
  select campaign_id,player,expected+1,redacted,zones,image_key from ds_private.scene_views where scene=sid;
 return expected+1;
end $$;

-- A newer drawing of the same map. Pieces stay where they are unless the
-- squares change, and a door that is still there stays open.
create function public.update_scene(cid uuid,sid uuid,version int) returns void
language plpgsql security definer set search_path='' as $$
declare s ds_private.scene_plan; live ds_private.published; plan jsonb; doors int[];
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into s from ds_private.scene_plan where campaign_id=cid and id=sid;
 if not found then raise invalid_parameter_value;end if;
 plan:=ds_private.playable_plan(cid,s.map_id,version);
 select * into live from ds_private.published where campaign_id=cid and scene=sid;
 if found then s.positions:=live.positions;s.opened:=live.opened;end if;
 if (plan->>'step')::numeric<>s.step then
  if live.encounter is not null then raise exception 'Concludi lo scontro prima di cambiare la griglia' using errcode='PT409';end if;
  s.positions:='{}';
 end if;
 select coalesce(array_agg((n.i-1)::int order by n.i),'{}') into doors
 from jsonb_array_elements(plan->'edges') with ordinality n(e,i)
 where n.e->>'kind' in ('door','secret') and exists(
  select from unnest(s.opened) o where s.edges->o->'a'=n.e->'a' and s.edges->o->'b'=n.e->'b');
 update ds_private.scenes set revision=version,positions=s.positions,opened=doors where id=sid;
 update ds_private.published set revision=version,positions=s.positions,opened=doors,board_version=gen_random_uuid()
 where campaign_id=cid and scene=sid;
end $$;

-- Set the pieces and the doors of a scene that is not in play.
create function public.arrange_scene(cid uuid,sid uuid,places jsonb,doors int[]) returns void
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
 or exists(select from jsonb_each(places) e where ((e.value->>'x')::int+1)*s.step>s.w or ((e.value->>'y')::int+1)*s.step>s.h)
 or (select count(distinct (e.value->'x',e.value->'y'))<>count(*) from jsonb_each(places) e)
 or exists(select from unnest(doors) d where d is null or d<0 or coalesce(s.edges->d->>'kind','') not in ('door','secret'))
 then raise invalid_parameter_value;end if;
 update ds_private.scenes set opened=array(select distinct d from unnest(doors) d order by d),positions=(
  select coalesce(jsonb_object_agg(e.key,jsonb_build_object('x',e.value->'x','y',e.value->'y','shared',e.value->'shared')),'{}')
  from jsonb_each(places) e) where id=sid;
end $$;

-- Choose which part of the picture is used and where its squares are. The
-- corner of the grid moves everything drawn on it: only before drawing.
create function public.align_map(cid uuid,mid uuid,image jsonb,step numeric) returns void
language plpgsql security definer set search_path='' as $$
declare draft record; part jsonb:=ds_private.map_frame(image);
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.maps where campaign_id=cid and id=mid and library is not null) then raise invalid_parameter_value;end if;
 select * into draft from public.plan_draft(cid,mid);
 if jsonb_array_length(coalesce(draft.data->'edges','[]'))>0 or exists(select from ds_private.scenes where map_id=mid)
 then raise exception 'Mappa in uso' using errcode='PT409';end if;
 update ds_private.maps set library=library||part where id=mid;
 perform public.save_plan(cid,mid,coalesce(draft.revision,0),jsonb_build_object('step',step,'edges','[]'::jsonb));
end $$;

create function public.delete_map(cid uuid,mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if exists(select from ds_private.scenes where campaign_id=cid and map_id=mid) then
  raise exception 'Mappa in uso' using errcode='PT409';end if;
 delete from ds_private.maps where campaign_id=cid and id=mid;
end $$;

-- Pages already open still publish straight to the table.
create or replace function public.publish_plan(cid uuid,mid uuid,version int,expected int) returns int
language plpgsql security definer set search_path='' as $$
declare live ds_private.published; sid uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into live from ds_private.published where campaign_id=cid;
 if expected is distinct from coalesce(live.generation,0) then raise exception 'Conflitto' using errcode='PT409';end if;
 perform ds_private.playable_plan(cid,mid,version);
 if live.map_id=mid then
  update ds_private.scenes set revision=version,positions='{}',opened='{}' where id=live.scene;
  update ds_private.published set revision=version,generation=expected+1 where campaign_id=cid;
  return expected+1;
 end if;
 insert into ds_private.scenes(campaign_id,title,map_id,revision)
  select cid,left(btrim(title),80),mid,version from ds_private.maps where id=mid returning id into sid;
 return public.open_scene(cid,sid,expected);
end $$;

revoke all on function ds_private.discard_map,ds_private.map_frame,ds_private.known_positions,ds_private.playable_plan
 from public,anon,authenticated;
revoke all on function public.discarded_maps,public.forget_maps,public.add_campaign_map,public.finish_campaign_map,
 public.campaign_map_access,public.plan_version,public.scenes,public.read_scene,public.add_scene,public.rename_scene,
 public.delete_scene,public.open_scene,public.update_scene,public.arrange_scene,public.align_map,public.delete_map
 from public,anon,authenticated;
grant execute on function public.discarded_maps,public.forget_maps,public.add_campaign_map,public.finish_campaign_map,
 public.campaign_map_access,public.plan_version,public.scenes,public.read_scene,public.add_scene,public.rename_scene,
 public.delete_scene,public.open_scene,public.update_scene,public.arrange_scene,public.align_map,public.delete_map
 to authenticated;
