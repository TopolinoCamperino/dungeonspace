create function public.transfer_campaign(cid uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns where id=cid and owner_id=auth.uid() for update;
  if not found or member=auth.uid() then raise insufficient_privilege; end if;
  delete from public.memberships where campaign_id=cid and user_id=member;
  if not found then raise insufficient_privilege; end if;
  update public.campaigns set owner_id=member,channel_id=gen_random_uuid() where id=cid;
  insert into public.memberships(campaign_id,user_id,role) values(cid,auth.uid(),'dm');
  update ds_private.invites set revoked_at=now() where campaign_id=cid and consumed_at is null and revoked_at is null;
end $$;

create function public.delete_campaign(cid uuid,title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.campaigns where id=cid and owner_id=auth.uid() and name=title;
  if not found then raise insufficient_privilege; end if;
end $$;
revoke execute on function public.transfer_campaign, public.delete_campaign from public,anon;
grant execute on function public.transfer_campaign, public.delete_campaign to authenticated;
