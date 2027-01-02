-- A map belongs to the account that prepared it. Once it has its walls and lights
-- it can be played in every campaign of that account. What was called a scene is
-- now only the state of a map in one campaign: pieces, doors, fog and darkness.
alter table ds_private.maps drop constraint maps_campaign_id_fkey;
-- Where its pictures are in the bucket: a campaign for the older ones, then the account.
alter table ds_private.maps rename column campaign_id to folder;
alter table ds_private.maps
 add column owner uuid,
 -- Worked on by a master, or declared good as it is: only these reach a campaign.
 add column edited boolean not null default false,
 -- The same map of a manual prepared again in another campaign. It stays where it is played.
 add column spare boolean not null default false;
update ds_private.maps m set owner=uploader,
 edited=exists(select from ds_private.scenes s where s.map_id=m.id) or exists(select from ds_private.plans p where p.map_id=m.id
  and (jsonb_array_length(p.data->'edges')>0 or (jsonb_typeof(p.data->'signs')='array' and jsonb_array_length(p.data->'signs')>0)));
update ds_private.maps m set spare=true from (
 select m.id,row_number() over(partition by m.owner,m.library->>'dm' order by m.edited desc,
  (select max(jsonb_array_length(p.data->'edges')) from ds_private.plans p where p.map_id=m.id) desc nulls last,m.created desc,m.id) as n
 from ds_private.maps m where m.library is not null) r where r.id=m.id and r.n>1;
alter table ds_private.maps alter column owner set not null;
drop index ds_private.library_map;
create unique index library_map on ds_private.maps(owner,(library->>'dm')) where not spare;
create index scenes_map on ds_private.scenes(map_id);
-- The tiles for the players move to a place of the map alone: they are cut again.
update ds_private.maps set cut=null;

create or replace view ds_private.board_plan as
 select p.*,s.data->'edges' as edges,(s.data->>'step')::numeric as step,
 coalesce((m.library->>'width')::int,('x'||encode(substring(m.original from 17 for 4),'hex'))::bit(32)::int) as w,
 coalesce((m.library->>'height')::int,('x'||encode(substring(m.original from 21 for 4),'hex'))::bit(32)::int) as h
 from (select campaign_id,map_id,revision,generation,positions,opened,board_version from ds_private.published) p
 join ds_private.plans s using(map_id,revision)
 join ds_private.maps m on m.id=p.map_id;

create function ds_private.leads(cid uuid) returns boolean
language sql stable set search_path='' as $$ select coalesce(ds_private.campaign_role(cid) in ('owner','dm'),false) $$;

-- Who may work on a map: its account, and the masters of a campaign that uses it.
create function ds_private.holds_map(cid uuid,mid uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from ds_private.maps m where m.id=mid and (m.owner=auth.uid()
  or (ds_private.leads(cid) and exists(select from ds_private.scenes s where s.campaign_id=cid and s.map_id=mid))))
$$;

create or replace function ds_private.discard_map() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into ds_private.discarded_maps
 values(old.id,old.folder,old.uploader,auth.uid(),coalesce(old.library->>'dm','') like 'campaign/%',old.created);
 return old;
end $$;

-- Without a campaign these functions speak of the maps of the account.
create or replace function public.map_list(cid uuid) returns table(id uuid,title text,has_variant boolean)
language sql stable security definer set search_path='' as $$
 select m.id,m.title,m.variant is not null from ds_private.maps m
 where m.library is null and (m.owner=auth.uid() or (ds_private.leads(cid) and m.id in (select s.map_id from ds_private.scenes s where s.campaign_id=cid)))
 order by m.title
$$;
create or replace function public.map_image(cid uuid,mid uuid,preview boolean default false) returns text
language sql stable security definer set search_path='' as $$
 select encode(case when preview then variant else original end,'base64') from ds_private.maps
 where id=mid and ds_private.holds_map(cid,mid)
$$;
create or replace function public.library_maps(cid uuid) returns table(id uuid,title text,library jsonb)
language sql stable security definer set search_path='' as $$
 select m.id,m.title,m.library from ds_private.maps m
 where m.library is not null and m.ready and ((m.owner=auth.uid() and not m.spare)
  or (ds_private.leads(cid) and m.id in (select s.map_id from ds_private.scenes s where s.campaign_id=cid)))
 order by m.title
$$;
-- The maps of who asks. Without a library the picture is still in the database.
create function public.atlas() returns table(id uuid,title text,library jsonb,edited boolean,campaigns int)
language sql stable security definer set search_path='' as $$
 select m.id,m.title,m.library,m.edited,(select count(distinct s.campaign_id)::int from ds_private.scenes s where s.map_id=m.id)
 from ds_private.maps m where m.owner=auth.uid() and m.ready and not m.spare order by m.title,m.id
$$;

create or replace function public.save_map(cid uuid,heading text,license_note text,png text,player_png text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid; img bytea; safe bytea;
begin
 perform 1 from public.campaigns where id=cid for update;
 if not ds_private.leads(cid) then raise insufficient_privilege;end if;
 img:=ds_private.png(png);safe:=ds_private.png(player_png);
 if img is null or safe=img or (select count(*) from ds_private.maps where folder=cid and library is null)>=10 then raise invalid_parameter_value;end if;
 insert into ds_private.maps(folder,owner,title,rights,uploader,original,variant)
 values(cid,auth.uid(),heading,license_note,auth.uid(),img,safe) returning id into mid;
 return mid;
end $$;

-- A master of the campaign, or for the account anybody who could create one.
create function ds_private.may_add_map(cid uuid) returns void
language plpgsql stable set search_path='' as $$
begin
 if (case when cid is null then not exists(select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null)
  else not ds_private.leads(cid) end) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('maps:'||auth.uid(),0));
end $$;

create or replace function public.add_library_map(cid uuid,heading text,book text,image jsonb,step numeric) returns uuid
language plpgsql security definer set search_path='' as $$
declare mid uuid; allowed text[]; k text;
begin
 select c.books into allowed from public.campaigns c where c.id=cid for update;
 perform ds_private.may_add_map(cid);
 if book is null or (allowed is not null and book<>all(allowed))
 or jsonb_typeof(image) is distinct from 'object' or length(image::text)>1000 then raise invalid_parameter_value;end if;
 foreach k in array array['dm','player'] loop
  if coalesce(image->>k,'') !~ '^(book|adventure)/[^/\\]+/[^/\\]+\.webp$' then raise invalid_parameter_value;end if;
 end loop;
 image:=ds_private.map_frame(image)||jsonb_build_object('dm',image->'dm','player',image->'player');
 select m.id into mid from ds_private.maps m where m.owner=auth.uid() and not m.spare and m.library->>'dm'=image->>'dm';
 if found then return mid;end if;
 insert into ds_private.maps(folder,owner,title,rights,uploader,library)
 values(coalesce(cid,auth.uid()),auth.uid(),heading,'Manuale '||book,auth.uid(),image) returning id into mid;
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',step,'edges','[]'::jsonb));
 return mid;
end $$;

create or replace function public.add_campaign_map(cid uuid,heading text,license_note text,image jsonb,step numeric,variant boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid:=gen_random_uuid(); base text; part jsonb:=ds_private.map_frame(image); home uuid:=coalesce(cid,auth.uid());
begin
 perform 1 from public.campaigns where id=cid for update;
 perform ds_private.may_add_map(cid);
 delete from ds_private.maps where owner=auth.uid() and not ready and created<now()-interval '1 day';
 if (select count(*) from ds_private.maps where owner=auth.uid() and library->>'dm' like 'campaign/%')>=200
 or (select count(*) from ds_private.maps where uploader=auth.uid() and library->>'dm' like 'campaign/%' and created>now()-interval '1 day')
  +(select count(*) from ds_private.discarded_maps where uploader=auth.uid() and uploaded and created>now()-interval '1 day')>=100
 then raise exception 'Troppe mappe' using errcode='PT422';end if;
 base:='campaign/'||home||'/'||mid||'/';
 insert into ds_private.maps(id,folder,owner,title,rights,uploader,ready,library)
 values(mid,home,auth.uid(),btrim(heading),license_note,auth.uid(),false,part||jsonb_build_object(
  'dm',base||'dm','player',base||case when variant then 'player' else 'dm' end,'thumb',base||'thumb'));
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',step,'edges','[]'::jsonb));
 return mid;
end $$;

create or replace function public.finish_campaign_map(cid uuid,mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update ds_private.maps set ready=true where owner=auth.uid() and id=mid and library is not null;
 if not found then raise insufficient_privilege;end if;
end $$;

-- The pictures are written once, by their account. The masters of a campaign
-- that uses the map read them. The tiles can be replaced.
create or replace function public.campaign_map_access(cid uuid,mid uuid,part text,writing boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from ds_private.maps m where m.id=mid and m.library is not null and case
  when part='tiles' then ds_private.leads(cid) and ds_private.holds_map(cid,mid)
  when part in ('dm','player','thumb') then m.library->>part='campaign/'||cid||'/'||mid||'/'||part and case
   when m.owner=auth.uid() then not (writing and m.ready)
   else not writing and exists(select from ds_private.scenes s where s.map_id=mid and ds_private.leads(s.campaign_id)) end
  else false end)
$$;

-- All the campaigns at play on a map look at the same tiles.
create or replace function public.tiles_ready(cid uuid,mid uuid,key uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not ds_private.leads(cid) or not ds_private.holds_map(cid,mid) then raise insufficient_privilege;end if;
 update ds_private.maps set cut=key where id=mid and library is not null;
 if not found then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid() where map_id=mid;
end $$;

create or replace function public.plan_draft(cid uuid,mid uuid) returns table(revision int,data jsonb)
language sql stable security definer set search_path='' as $$
 select p.revision,p.data from ds_private.plans p
 where p.map_id=mid and ds_private.holds_map(cid,mid) order by p.revision desc limit 1
$$;
create or replace function public.plan_version(cid uuid,mid uuid,version int) returns jsonb
language sql stable security definer set search_path='' as $$
 select p.data from ds_private.plans p where p.map_id=mid and p.revision=version and ds_private.holds_map(cid,mid)
$$;

create or replace function public.keep_proposal(cid uuid,mid uuid,version int,proposal jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not ds_private.holds_map(cid,mid) or not exists(
  select from ds_private.plans p where p.map_id=mid and p.revision=version and p.editor=auth.uid()) then raise insufficient_privilege;end if;
 if length(proposal::text)>300000 or not ds_private.good_edges(proposal->'edges')
 or jsonb_typeof(proposal->'clicks') is distinct from 'array' or jsonb_array_length(proposal->'clicks')>10
 or exists(select from jsonb_array_elements(proposal->'clicks') c
  where coalesce((c->>'x')::numeric,-1) not between 0 and 4096 or coalesce((c->>'y')::numeric,-1) not between 0 and 4096)
 then raise invalid_parameter_value;end if;
 insert into ds_private.wall_proposals(map_id,revision,author,engine,step,clicks,edges)
 values(mid,version,auth.uid(),(proposal->>'engine')::int,(proposal->>'step')::numeric,proposal->'clicks',proposal->'edges')
 on conflict do nothing;
end $$;

create or replace function ds_private.playable_plan(cid uuid,mid uuid,version int) returns jsonb
language plpgsql stable set search_path='' as $$
declare plan jsonb; edge jsonb;
begin
 select p.data into plan from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.id=mid and ds_private.holds_map(cid,mid) and p.revision=version and m.ready
 and (m.library is not null or (m.variant is not null and substring(m.variant from 17 for 8)=substring(m.original from 17 for 8)));
 if not found then raise invalid_parameter_value;end if;
 for edge in select jsonb_array_elements(plan->'edges') loop
 if coalesce((edge->>'height')::numeric,0) not between 0.1 and 20 or coalesce((edge->>'width')::numeric,0) not between 0.05 and 1 then raise invalid_parameter_value;end if;
 end loop;
 return plan;
end $$;

-- Signs moved while playing stay, unless the signs of the map change.
create or replace function ds_private.lay_signs() returns trigger
language plpgsql set search_path='' as $$
declare sign jsonb;
begin
 if tg_op='UPDATE' and old.map_id=new.map_id and (select count(distinct coalesce(p.data->'signs','[]')) from ds_private.plans p
  where p.map_id=new.map_id and p.revision in (old.revision,new.revision))=1 then return null;end if;
 delete from ds_private.props where scene=new.id and planned;
 for sign in select t.value from ds_private.plans p,
  jsonb_array_elements(case when jsonb_typeof(p.data->'signs')='array' then p.data->'signs' else '[]' end) with ordinality t(value,n)
  where p.map_id=new.map_id and p.revision=new.revision order by t.n limit 40 loop
  begin
   insert into ds_private.props(campaign_id,scene,layer,x,y,w,h,body,drawing,planned)
   values(new.campaign_id,new.id,sign->>'layer',(sign->>'x')::numeric,(sign->>'y')::numeric,(sign->>'w')::numeric,(sign->>'h')::numeric,
    btrim(sign->>'body'),nullif(sign->'drawing','null'),true);
  -- A sign written badly must not keep the map away from the table.
  exception when check_violation or not_null_violation or data_exception then null;
  end;
 end loop;
 return null;
end $$;

-- Gives a campaign another drawing of the same map, also while it is played.
-- Pieces stay where they are unless the squares change, and a door that is
-- still there stays open.
create function ds_private.renew_scene(cid uuid,sid uuid,version int) returns void
language plpgsql set search_path='' as $$
declare s ds_private.scene_plan; live ds_private.published; plan jsonb; doors int[]; moved boolean; still text:=coalesce(current_setting('ds.still',true),'');
begin
 select * into s from ds_private.scene_plan where campaign_id=cid and id=sid;
 if not found then raise invalid_parameter_value;end if;
 plan:=ds_private.playable_plan(cid,s.map_id,version);
 select * into live from ds_private.published where campaign_id=cid and scene=sid;
 if found then s.positions:=live.positions;s.opened:=live.opened;end if;
 moved:=(plan->>'step')::numeric<>s.step;
 if moved then
  if live.encounter is not null then raise exception 'Concludi lo scontro prima di cambiare la griglia' using errcode='PT409';end if;
  s.positions:='{}';
 end if;
 select coalesce(array_agg((n.i-1)::int order by n.i),'{}') into doors
 from jsonb_array_elements(plan->'edges') with ordinality n(e,i)
 where n.e->>'kind' in ('door','secret') and exists(
  select from unnest(s.opened) o where s.edges->o->'a'=n.e->'a' and s.edges->o->'b'=n.e->'b');
 update ds_private.scenes set revision=version,positions=s.positions,opened=doors where id=sid;
 if live.scene is null then return;end if;
 -- Drawing is not an action of the table to take back. The steps remember the
 -- doors by their place in the drawing: when it changes they no longer hold.
 if moved then delete from ds_private.steps where campaign_id=cid;
 elsif exists(select from jsonb_array_elements(s.edges) with ordinality o(e,i) where o.e->>'kind' in ('door','secret')
  and (o.e->'a',o.e->'b') is distinct from (plan->'edges'->(o.i-1)::int->'a',plan->'edges'->(o.i-1)::int->'b')) then
  update ds_private.steps set changes=changes-'doors' where campaign_id=cid and changes ? 'doors';
  delete from ds_private.steps where campaign_id=cid and changes='{}';
 end if;
 perform set_config('ds.still','1',true);
 update ds_private.published set revision=version,positions=s.positions,opened=doors,board_version=gen_random_uuid()
 where campaign_id=cid and scene=sid;
 perform set_config('ds.still',still,true);
 -- Where a wall is gone the characters see at once. The dark looks by itself.
 if not exists(select from ds_private.scenes where id=sid and dark) then
  perform ds_private.look(cid,coalesce((select jsonb_agg(jsonb_build_array((s.positions->t.id::text->>'x')::int+t.size/2.0,
   (s.positions->t.id::text->>'y')::int+t.size/2.0)) from ds_private.fighters(cid) t where t.party and s.positions ? t.id::text),'[]'));
 end if;
end $$;

create or replace function public.update_scene(cid uuid,sid uuid,version int) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if not ds_private.leads(cid) then raise insufficient_privilege;end if;
 perform ds_private.renew_scene(cid,sid,version);
end $$;

-- A saved drawing reaches at once the tables where the map is, for the campaigns
-- of who draws. Everywhere else it is taken when the map is brought to the table.
create or replace function public.save_plan(cid uuid,mid uuid,expected int,plan jsonb) returns int
language plpgsql security definer set search_path='' as $$
declare live record;
begin
 perform 1 from public.campaigns c where c.id=cid or c.id in (select p.campaign_id from ds_private.published p where p.map_id=mid) order by c.id for update;
 perform 1 from ds_private.maps where id=mid for update;
 if not ds_private.holds_map(cid,mid) then raise insufficient_privilege;end if;
 if expected is distinct from coalesce((select revision from public.plan_draft(cid,mid)),0) then raise exception 'Conflitto' using errcode='PT409';end if;
 if length(plan::text)>300000 or coalesce((plan->>'step')::numeric,0) not between 1 and 4096
 or not ds_private.good_edges(plan->'edges') then raise invalid_parameter_value;end if;
 insert into ds_private.plans values(mid,expected+1,auth.uid(),plan);
 if jsonb_array_length(plan->'edges')>0 or (jsonb_typeof(plan->'signs')='array' and jsonb_array_length(plan->'signs')>0) then
  update ds_private.maps set edited=true where id=mid and not edited;
 end if;
 for live in select p.campaign_id,p.scene,p.encounter,(o.data->>'step')::numeric as step from ds_private.published p
  join ds_private.plans o using(map_id,revision) where p.map_id=mid and p.scene is not null and ds_private.leads(p.campaign_id) loop
  -- Other squares wait for the end of the fight.
  if live.encounter is null or live.step=(plan->>'step')::numeric then
   perform ds_private.renew_scene(live.campaign_id,live.scene,expected+1);
  end if;
 end loop;
 -- Drawing at the table saves often: a hundred versions are enough to go back.
 delete from ds_private.plans p where p.map_id=mid and p.revision<=expected-99
  and not exists(select from ds_private.scenes s where s.map_id=mid and s.revision=p.revision)
  and not exists(select from ds_private.published b where b.map_id=mid and b.revision=p.revision)
  and not exists(select from ds_private.wall_proposals w where w.map_id=mid and w.revision=p.revision);
 return expected+1;
end $$;

-- Good for the campaigns as it is, for a map that needs no walls.
create function public.approve_map(mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update ds_private.maps set edited=true where id=mid and owner=auth.uid();
 if not found then raise insufficient_privilege;end if;
end $$;

-- What a master can bring to the table: the maps already used here and those
-- prepared by its account.
create function public.campaign_maps(cid uuid) returns table(
 id uuid,scene uuid,title text,picture text,live boolean,placed int,mine boolean,edited boolean)
language sql stable security definer set search_path='' as $$
 select * from (
  select m.id,s.id as scene,s.title,coalesce(m.library->>'thumb',m.library->>'dm') as picture,coalesce(b.scene=s.id,false) as live,
   (select count(*)::int from jsonb_object_keys(ds_private.known_positions(cid,case when b.scene=s.id then b.positions else s.positions end))) as placed,
   m.owner=auth.uid() as mine,true as edited
  from ds_private.scenes s join ds_private.maps m on m.id=s.map_id left join ds_private.published b on b.campaign_id=s.campaign_id
  where s.campaign_id=cid
  union all
  select m.id,null,left(m.title,80),coalesce(m.library->>'thumb',m.library->>'dm'),false,0,true,m.edited from ds_private.maps m
  where m.owner=auth.uid() and m.ready and not m.spare and (m.library is not null or m.edited and m.variant is not null)
  and not exists(select from ds_private.scenes s where s.campaign_id=cid and s.map_id=m.id)
 ) r where ds_private.leads(cid) order by r.live desc,r.scene is null,r.title,r.id
$$;

-- Gets a map ready in a campaign, with its latest drawing, and says its state.
create function public.stage_map(cid uuid,mid uuid,sid uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare s ds_private.scenes; latest int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if not ds_private.leads(cid) then raise insufficient_privilege;end if;
 perform 1 from ds_private.maps where id=mid for share;
 select max(p.revision) into latest from ds_private.plans p where p.map_id=mid;
 select x.* into s from ds_private.scenes x left join ds_private.published b on b.scene=x.id
 where x.campaign_id=cid and x.map_id=mid and (sid is null or x.id=sid) order by b.scene is null,x.number desc limit 1;
 if not found then
  if sid is not null or not exists(select from ds_private.maps m where m.id=mid and m.edited and m.owner=auth.uid()) then raise invalid_parameter_value;end if;
  return public.add_scene(cid,mid,(select left(m.title,80) from ds_private.maps m where m.id=mid),latest);
 end if;
 if s.revision<latest and not exists(select from ds_private.published where campaign_id=cid and scene=s.id) then
  begin
   perform ds_private.renew_scene(cid,s.id,latest);
  -- An old drawing that cannot be played leaves the one in use.
  exception when invalid_parameter_value then null;
  end;
 end if;
 return s.id;
end $$;

create or replace function public.align_map(cid uuid,mid uuid,image jsonb,step numeric) returns void
language plpgsql security definer set search_path='' as $$
declare draft record; part jsonb:=ds_private.map_frame(image);
begin
 perform 1 from public.campaigns where id=cid for update;
 perform 1 from ds_private.maps where id=mid and owner=auth.uid() for update;
 if not found then raise insufficient_privilege;end if;
 if not exists(select from ds_private.maps where id=mid and library is not null) then raise invalid_parameter_value;end if;
 select * into draft from public.plan_draft(cid,mid);
 if jsonb_array_length(coalesce(draft.data->'edges','[]'))>0 or exists(select from ds_private.scenes where map_id=mid)
 then raise exception 'Mappa in uso' using errcode='PT409';end if;
 update ds_private.maps set library=library||part where id=mid;
 perform public.save_plan(cid,mid,coalesce(draft.revision,0),jsonb_build_object('step',step,'edges','[]'::jsonb));
end $$;

-- Its state in the campaigns goes with it, but never from under a table.
create or replace function public.delete_map(cid uuid,mid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns c where c.id in (select s.campaign_id from ds_private.scenes s where s.map_id=mid) order by c.id for update;
 perform 1 from ds_private.maps where id=mid and owner=auth.uid() for update;
 if not found then raise insufficient_privilege;end if;
 if exists(select from ds_private.published where map_id=mid)
 -- The pages of before did not say that the campaigns lose it.
 or (cid is not null and exists(select from ds_private.scenes where map_id=mid)) then
  raise exception 'Mappa in uso' using errcode='PT409';end if;
 delete from ds_private.maps where id=mid;
end $$;

revoke all on function ds_private.leads,ds_private.holds_map,ds_private.may_add_map,ds_private.renew_scene from public,anon,authenticated;
revoke all on function public.atlas,public.approve_map,public.campaign_maps,public.stage_map from public,anon,authenticated;
grant execute on function public.atlas,public.approve_map,public.campaign_maps,public.stage_map to authenticated;
