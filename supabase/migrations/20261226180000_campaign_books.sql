-- Each campaign lists its manuals. Null is a campaign created before the
-- choice existed: it keeps all of them.
alter table public.campaigns add column books text[] check(
 books @> array['XPHB','XDMG','XMM'] and cardinality(books)<=50
 and array_position(books,null) is null
 and array_to_string(books,',') ~ '^[A-Za-z]{2,12}(,[A-Za-z]{2,12})*$'
);

-- Pages already open keep calling it with the title alone.
drop function public.create_campaign(text);
create function public.create_campaign(title text,books text[] default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cid uuid;
begin
 if uid is null or not exists(select from auth.users where id=uid and email_confirmed_at is not null) then
  raise insufficient_privilege;
 end if;
 title:=btrim(title);
 if title is null or length(title) not between 1 and 120 or title !~ '[^[:space:]]' then
  raise invalid_parameter_value;
 end if;
 cid:=ds_private.bootstrap(uid,title);
 if create_campaign.books is not null then perform public.set_campaign_books(cid,create_campaign.books);end if;
 return cid;
end $$;

create function public.campaign_books(cid uuid) returns text[]
language sql stable security definer set search_path='' as $$
 select books from public.campaigns where id=cid and ds_private.campaign_role(cid) is not null
$$;

create function public.set_campaign_books(cid uuid,chosen text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if chosen is null then raise invalid_parameter_value;end if;
 -- The three core manuals are always part of a campaign.
 update public.campaigns c set books=array['XPHB','XDMG','XMM']||array(
  select distinct b from unnest(chosen) b where b<>all(array['XPHB','XDMG','XMM']) or b is null order by b)
 where c.id=cid;
end $$;
revoke all on function public.create_campaign(text,text[]),public.campaign_books,public.set_campaign_books from public,anon,authenticated;
grant execute on function public.create_campaign(text,text[]),public.campaign_books,public.set_campaign_books to authenticated;

-- A map of the manuals stays in the bucket. The row keeps its two paths, the
-- part of the image in use and the size it is played at.
alter table ds_private.maps
 alter column original drop not null,
 add column library jsonb,
 add check((original is null)<>(library is null)),
 add check(library is null or variant is null);
create unique index library_map on ds_private.maps(campaign_id,(library->>'dm'));

create or replace view ds_private.board_plan as
 select p.*,s.data->'edges' as edges,(s.data->>'step')::numeric as step,
 coalesce((m.library->>'width')::int,('x'||encode(substring(m.original from 17 for 4),'hex'))::bit(32)::int) as w,
 coalesce((m.library->>'height')::int,('x'||encode(substring(m.original from 21 for 4),'hex'))::bit(32)::int) as h
 from (select campaign_id,map_id,revision,generation,positions,opened,board_version from ds_private.published) p
 join ds_private.plans s using(map_id,revision)
 join ds_private.maps m on m.id=p.map_id and m.campaign_id=p.campaign_id;

-- The limit of ten is for the images kept in the database.
create or replace function public.save_map(cid uuid,heading text,license_note text,png text,player_png text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid; img bytea; safe bytea;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 img:=ds_private.png(png);safe:=ds_private.png(player_png);
 if img is null or safe=img or (select count(*) from ds_private.maps where campaign_id=cid and library is null)>=10 then raise invalid_parameter_value;end if;
 insert into ds_private.maps(campaign_id,title,rights,uploader,original,variant)
 values(cid,heading,license_note,auth.uid(),img,safe) returning id into mid;
 return mid;
end $$;

create or replace function public.map_list(cid uuid) returns table(id uuid,title text,has_variant boolean)
language sql stable security definer set search_path='' as $$
 select id,title,variant is not null from ds_private.maps
 where campaign_id=cid and library is null and ds_private.campaign_role(cid) in ('owner','dm') order by title
$$;

create function public.library_maps(cid uuid) returns table(id uuid,title text,library jsonb)
language sql stable security definer set search_path='' as $$
 select id,title,library from ds_private.maps
 where campaign_id=cid and library is not null and ds_private.campaign_role(cid) in ('owner','dm') order by title
$$;

-- Prepare a map of a manual of the campaign, with its grid as the first draft.
create function public.add_library_map(cid uuid,heading text,book text,image jsonb,step numeric) returns uuid
language plpgsql security definer set search_path='' as $$
declare mid uuid; allowed text[]; k text;
begin
 select c.books into allowed from public.campaigns c where c.id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if book is null or (allowed is not null and book<>all(allowed))
 or jsonb_typeof(image) is distinct from 'object' or length(image::text)>1000 then raise invalid_parameter_value;end if;
 foreach k in array array['dm','player'] loop
  if coalesce(image->>k,'') !~ '^(book|adventure)/[^/\\]+/[^/\\]+\.webp$' then raise invalid_parameter_value;end if;
 end loop;
 foreach k in array array['x','y','w','h','width','height'] loop
  if jsonb_typeof(image->k) is distinct from 'number' or (image->>k)::numeric not between 0 and 20000 then raise invalid_parameter_value;end if;
 end loop;
 if (image->>'width') !~ '^\d+$' or (image->>'height') !~ '^\d+$'
 or (image->>'width')::int not between 1 and 4096 or (image->>'height')::int not between 1 and 4096
 or (image->>'w')::numeric<1 or (image->>'h')::numeric<1 then raise invalid_parameter_value;end if;
 select id into mid from ds_private.maps where campaign_id=cid and library->>'dm'=image->>'dm';
 if found then return mid;end if;
 insert into ds_private.maps(campaign_id,title,rights,uploader,library)
 values(cid,heading,'Manuale '||book,auth.uid(),image) returning id into mid;
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',step,'edges','[]'::jsonb));
 return mid;
end $$;
revoke all on function public.library_maps,public.add_library_map from public,anon,authenticated;
grant execute on function public.library_maps,public.add_library_map to authenticated;

create or replace function public.publish_plan(cid uuid,mid uuid,version int,expected int) returns int
language plpgsql security definer set search_path='' as $$
declare plan jsonb; edge jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if expected is distinct from coalesce((select generation from ds_private.published where campaign_id=cid),0) then raise exception 'Conflitto' using errcode='PT409';end if;
 select p.data into plan from ds_private.plans p join ds_private.maps m on m.id=p.map_id
 where m.campaign_id=cid and m.id=mid and p.revision=version
 and (m.library is not null or (m.variant is not null and substring(m.variant from 17 for 8)=substring(m.original from 17 for 8)));
 if not found then raise invalid_parameter_value;end if;
 for edge in select jsonb_array_elements(plan->'edges') loop
 if coalesce((edge->>'height')::numeric,0) not between 0.1 and 20 or coalesce((edge->>'width')::numeric,0) not between 0.05 and 1 then raise invalid_parameter_value;end if;
 end loop;
 insert into ds_private.published values(cid,mid,version,expected+1)
 on conflict(campaign_id) do update set map_id=excluded.map_id,revision=excluded.revision,generation=excluded.generation;
 return expected+1;
end $$;

-- A large map shared as PNG would be over the limit, or too small to read.
create function ds_private.shared_picture(raw text) returns bytea language plpgsql immutable strict set search_path='' as $$
declare img bytea;
begin
 if length(raw)>2800000 then raise invalid_parameter_value;end if;
 if raw not like '/9j/%' then return ds_private.png(raw);end if;
 img:=decode(raw,'base64');
 if length(img) not between 100 and 2097152 or encode(substring(img from length(img)-1),'hex')<>'ffd9' then raise invalid_parameter_value;end if;
 return img;
end $$;
revoke all on function ds_private.shared_picture from public,anon,authenticated;
create or replace function public.share_view(cid uuid,recipient uuid,version int,png text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') or not exists(select from public.memberships where campaign_id=cid and user_id=recipient and role='player') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.published where campaign_id=cid and generation=version) then raise invalid_parameter_value;end if;
 delete from ds_private.views where campaign_id=cid and player=recipient;
 if png is not null then
  insert into ds_private.views(campaign_id,player,generation,redacted) values(cid,recipient,version,ds_private.shared_picture(png));
 end if;
end $$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text;
begin
 if snapshot is null then return null;end if;
 -- Only masters learn which map of the manuals is in use.
 if snapshot->>'dm'='true' then
  snapshot:=snapshot||coalesce((select jsonb_build_object('library',library) from ds_private.maps
   where id=(snapshot->>'image')::uuid and library is not null),'{}');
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
 return snapshot || jsonb_build_object('combat',jsonb_build_object(
   'sid',sid,'paused',state='paused','round',coalesce((fight->>'round')::int,0),
   'current',case when visible @> jsonb_build_array(jsonb_build_object('id',current_id)) then current_id end,
   'order',visible));
end $$;
