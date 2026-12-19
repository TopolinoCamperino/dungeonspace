create table ds_private.maps(
 id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 120),
 rights text not null check(length(btrim(rights)) between 3 and 500),
 uploader uuid not null,original bytea not null,variant bytea,
 digest bytea generated always as (sha256(original)) stored,
 unique(campaign_id,digest)
);
alter table ds_private.maps enable row level security;
revoke all on ds_private.maps from public,anon,authenticated;

create function ds_private.png(raw text) returns bytea language plpgsql immutable strict set search_path='' as $$
declare img bytea; w bigint; h bigint;
begin
 if length(raw)>2800000 then raise invalid_parameter_value;end if;
 img:=decode(raw,'base64');
 if length(img) not between 57 and 2097152 or encode(substring(img from 1 for 16),'hex')<>'89504e470d0a1a0a0000000d49484452'
 or encode(substring(img from length(img)-11),'hex')<>'0000000049454e44ae426082' then raise invalid_parameter_value;end if;
 w:=('x'||encode(substring(img from 17 for 4),'hex'))::bit(32)::bigint;
 h:=('x'||encode(substring(img from 21 for 4),'hex'))::bit(32)::bigint;
 if w not between 1 and 4096 or h not between 1 and 4096 or w*h>8388608 then raise invalid_parameter_value;end if;
 return img;
end $$;

create function public.save_map(cid uuid,heading text,license_note text,png text,player_png text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare mid uuid; img bytea; safe bytea;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 img:=ds_private.png(png);safe:=ds_private.png(player_png);
 if safe=img or (select count(*) from ds_private.maps where campaign_id=cid)>=10 then raise invalid_parameter_value;end if;
 insert into ds_private.maps(campaign_id,title,rights,uploader,original,variant)
 values(cid,heading,license_note,auth.uid(),img,safe) returning id into mid;
 return mid;
end $$;

create function public.map_list(cid uuid) returns table(id uuid,title text,has_variant boolean)
language sql stable security definer set search_path='' as $$
 select id,title,variant is not null from ds_private.maps where campaign_id=cid and ds_private.campaign_role(cid) in ('owner','dm') order by title
$$;

create function public.map_image(cid uuid,mid uuid,preview boolean default false) returns text
language sql stable security definer set search_path='' as $$
 select encode(case when preview then variant else original end,'base64') from ds_private.maps
 where campaign_id=cid and id=mid and ds_private.campaign_role(cid) in ('owner','dm')
$$;
revoke execute on function ds_private.png from public,anon,authenticated;
revoke execute on function public.map_list,public.map_image,public.save_map from public,anon;
grant execute on function public.map_list,public.map_image,public.save_map to authenticated;
