create schema ds_private;
revoke all on schema ds_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text
);
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  owner_id uuid not null references public.profiles,
  channel_id uuid not null unique default gen_random_uuid()
);
create table public.memberships (
  campaign_id uuid references public.campaigns on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  role text not null check (role in ('dm','player')),
  primary key (campaign_id,user_id)
);
create index memberships_by_user on public.memberships(user_id);
create table ds_private.invites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  recipient text not null check (length(recipient) between 3 and 320),
  role text not null check (role in ('dm','player')),
  digest bytea unique not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz
);
alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.memberships enable row level security;
alter table ds_private.invites enable row level security;
revoke all on public.profiles, public.campaigns, public.memberships, ds_private.invites from public, anon, authenticated;
grant select on public.profiles, public.campaigns, public.memberships to authenticated;

-- Only the installer can create a campaign and designate its first owner.
create function ds_private.bootstrap(owner_user uuid, title text) returns uuid
language plpgsql set search_path = '' as $$
declare cid uuid;
begin
  insert into public.profiles(id) values(owner_user) on conflict do nothing;
  insert into public.campaigns(name,owner_id) values(title,owner_user) returning id into cid;
  return cid;
end $$;

create function ds_private.campaign_role(cid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when owner_id = auth.uid() then 'owner' else m.role end
  from public.campaigns c left join public.memberships m
    on m.campaign_id=c.id and m.user_id=auth.uid()
  where c.id=cid
$$;
revoke execute on all functions in schema ds_private from public, anon, authenticated;
grant usage on schema ds_private to authenticated;
grant execute on function ds_private.campaign_role(uuid) to authenticated;

create policy self_profile on public.profiles for select to authenticated using (id=auth.uid());
create policy member_campaign on public.campaigns for select to authenticated
  using (ds_private.campaign_role(id) is not null);
create policy own_or_managed on public.memberships for select to authenticated
  using (user_id=auth.uid() or ds_private.campaign_role(campaign_id) in ('owner','dm'));

create function public.invite_member(cid uuid, email_address text, member_role text default 'player',
  lifetime interval default interval '1 day') returns table(invite_id uuid, code text)
language plpgsql security definer set search_path = '' as $$
declare actor text;
begin
  perform 1 from public.campaigns where id=cid for update;
  actor := ds_private.campaign_role(cid);
  if actor is null or actor not in ('owner','dm') or (actor='dm' and member_role<>'player')
     or lifetime <= interval '0' or lifetime > interval '7 days' then
    raise exception 'Invito non consentito' using errcode='42501';
  end if;
  code := gen_random_uuid()::text || gen_random_uuid()::text;
  insert into ds_private.invites(campaign_id,recipient,role,digest,expires_at)
  values(cid,lower(trim(email_address)),member_role,sha256(convert_to(code,'UTF8')),clock_timestamp()+lifetime)
  returning id into invite_id;
  return next;
end $$;

create function public.redeem_invite(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target ds_private.invites%rowtype;
begin
  -- Same lock order as issue, revoke and removal, even when two clients race.
  perform 1 from public.campaigns c join ds_private.invites i on i.campaign_id=c.id
    where i.digest=sha256(convert_to(code,'UTF8')) and c.owner_id<>uid for update of c;
  if found then
    update ds_private.invites i set consumed_at=clock_timestamp()
      where i.digest=sha256(convert_to(code,'UTF8')) and i.revoked_at is null
        and i.consumed_at is null and i.expires_at>clock_timestamp()
        and i.recipient=(select lower(u.email) from auth.users u
          where u.id=uid and u.email_confirmed_at is not null)
      returning * into target;
  end if;
  if target.id is null then raise exception 'Invito non valido' using errcode='42501'; end if;
  insert into public.profiles(id) values(uid) on conflict do nothing;
  insert into public.memberships values(target.campaign_id,uid,target.role);
  return target.campaign_id;
end $$;

create function public.revoke_invite(cid uuid, invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns where id=cid for update;
  update ds_private.invites set revoked_at=clock_timestamp()
    where id=invitation and campaign_id=cid and consumed_at is null
      and (ds_private.campaign_role(cid)='owner' or
          (ds_private.campaign_role(cid)='dm' and role='player'));
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
end $$;

create function public.remove_member(cid uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns where id=cid and owner_id=auth.uid() for update;
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
  delete from public.memberships where campaign_id=cid and user_id=member;
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
  update ds_private.invites set revoked_at=clock_timestamp() where campaign_id=cid
    and recipient=(select lower(email) from auth.users where id=member) and consumed_at is null;
  update public.campaigns set channel_id=gen_random_uuid() where id=cid;
end $$;

revoke execute on function public.invite_member, public.redeem_invite, public.revoke_invite, public.remove_member from public, anon;
grant execute on function public.invite_member, public.redeem_invite, public.revoke_invite, public.remove_member to authenticated;

insert into storage.buckets(id,name,public) values ('campaign-private','campaign-private',false);
create policy campaign_files on storage.objects for select to authenticated using (
  bucket_id='campaign-private' and exists (
    select 1 from public.campaigns c where c.id::text=split_part(storage.objects.name,'/',1)
      and ds_private.campaign_role(c.id) in ('owner','dm')
  )
);
create policy campaign_broadcast on realtime.messages for select to authenticated using (
  extension='broadcast' and exists (
    select 1 from public.campaigns c where 'campaign:'||c.channel_id::text=realtime.topic()
  )
);
