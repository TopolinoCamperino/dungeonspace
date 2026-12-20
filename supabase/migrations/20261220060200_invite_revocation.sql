create or replace function public.revoke_invite(cid uuid, invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns where id=cid for update;
  update ds_private.invites set revoked_at=clock_timestamp()
    where id=invitation and campaign_id=cid and consumed_at is null
      and (ds_private.campaign_role(cid)='owner' or
          (ds_private.campaign_role(cid)='dm' and role='player' and issued_by=auth.uid()));
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
end $$;
