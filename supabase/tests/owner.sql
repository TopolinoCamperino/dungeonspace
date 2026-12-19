begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
begin
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.transfer_campaign(cid,player::uuid); raise exception 'transfer'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.transfer_campaign(cid,player::uuid);
 if ds_private.campaign_role(cid) is distinct from 'dm' then raise exception 'former owner'; end if;
 begin perform public.delete_campaign(cid,'Test'); raise exception 'deletion'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',player,true);
 if ds_private.campaign_role(cid) is distinct from 'owner' then raise exception 'new owner'; end if;
 perform public.remove_member(cid,owner_id::uuid);
 begin perform public.delete_campaign(cid,'Other'); raise exception 'title'; exception when insufficient_privilege then null; end;
 perform public.delete_campaign(cid,'Test');
 if exists(select from public.campaigns where id=cid) then raise exception 'campaign'; end if;
end $$;
rollback;
