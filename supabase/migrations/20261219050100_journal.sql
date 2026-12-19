create table ds_private.journal (
 id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns on delete cascade,
 kind text not null check(kind in ('diary','document','scene')), title text not null check(length(btrim(title)) between 1 and 150),
 body text not null check(length(btrim(body)) between 1 and 16000),
 shared boolean not null, recipient uuid, created_at timestamptz not null default now(),
 check(not shared or recipient is null),
 foreign key(campaign_id,recipient) references public.memberships(campaign_id,user_id) on delete set null (recipient)
);
alter table ds_private.journal enable row level security;
revoke all on ds_private.journal from public,anon,authenticated;

create function public.write_journal(cid uuid,category text,heading text,content text,everyone boolean,viewer uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare doc uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege; end if;
 insert into ds_private.journal(campaign_id,kind,title,body,shared,recipient) values(cid,category,heading,content,everyone,viewer) returning id into doc;
 return doc;
end $$;

create function public.hide_journal(cid uuid,doc uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege; end if;
 update ds_private.journal set shared=false,recipient=null where id=doc and campaign_id=cid;
end $$;

create function public.read_journal(cid uuid,preview uuid default null) returns table(id uuid,kind text,title text,body text,shared boolean,recipient uuid)
language sql stable security definer set search_path='' as $$
 select id,kind,title,body,shared,recipient from ds_private.journal
 where campaign_id=cid and ds_private.campaign_role(cid) is not null and
 case when preview is null then (ds_private.campaign_role(cid) in ('owner','dm') or shared or recipient=auth.uid())
 else ds_private.campaign_role(cid) in ('owner','dm') and exists(select from public.memberships where campaign_id=cid and user_id=preview and role='player')
 and (shared or recipient=preview) end
 order by created_at desc,id
$$;
revoke execute on function public.write_journal,public.read_journal,public.hide_journal from public,anon;
grant execute on function public.write_journal,public.read_journal,public.hide_journal to authenticated;
