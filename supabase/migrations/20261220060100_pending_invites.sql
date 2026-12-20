-- Pre-existing invitations remain visible only to the owner.
alter table ds_private.invites add column issued_by uuid;
create function ds_private.record_issuer() returns trigger
language plpgsql set search_path='' as $$
begin
 new.issued_by:=auth.uid();
 -- invite_member already holds the campaign lock, including on retries.
 if exists(select from ds_private.invites i where i.campaign_id=new.campaign_id
   and i.issued_by=new.issued_by and i.recipient=new.recipient and i.revoked_at is null
   and i.consumed_at is null and i.expires_at>clock_timestamp())
 then raise exception 'Invito già in attesa' using errcode='PT409';end if;
 return new;
end $$;
revoke execute on function ds_private.record_issuer from public,anon,authenticated;
create trigger record_issuer before insert on ds_private.invites
for each row execute function ds_private.record_issuer();
create index pending_by_campaign on ds_private.invites(campaign_id,expires_at)
 where consumed_at is null and revoked_at is null;

create function public.pending_invites(cid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'recipient',i.recipient,'role',i.role,'expires_at',i.expires_at
 ) order by i.expires_at,i.id),'[]'::jsonb)
 from ds_private.invites i
 where i.campaign_id=cid and i.consumed_at is null and i.revoked_at is null
 and i.expires_at>statement_timestamp()
 and ((select ds_private.campaign_role(cid))='owner'
   or ((select ds_private.campaign_role(cid))='dm' and i.role='player' and i.issued_by=auth.uid()))
$$;
revoke execute on function public.pending_invites from public,anon;
grant execute on function public.pending_invites to authenticated;
