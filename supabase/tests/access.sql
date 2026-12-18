begin;
insert into auth.users(id,email,email_confirmed_at)
select ('10000000-0000-0000-0000-00000000000'||n)::uuid,'user'||n||'@example.test',now()
from generate_series(1,5) n;
select set_config('test.cid',ds_private.bootstrap('10000000-0000-0000-0000-000000000001','Test')::text,true);
select ds_private.bootstrap('10000000-0000-0000-0000-000000000005','Other');
insert into storage.objects(bucket_id,name) values ('campaign-private',current_setting('test.cid')||'/secret');
set local role authenticated;
do $$
declare
  cid uuid := current_setting('test.cid')::uuid;
  owner_id uuid := '10000000-0000-0000-0000-000000000001';
  dm uuid := '10000000-0000-0000-0000-000000000002';
  player uuid := '10000000-0000-0000-0000-000000000003';
  second_player uuid := '10000000-0000-0000-0000-000000000004';
  stranger uuid := '10000000-0000-0000-0000-000000000005';
  token text; invitation uuid; old_channel uuid;
begin
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  select channel_id into strict old_channel from public.campaigns where id=cid;
  select code into token from public.invite_member(cid,'user2@example.test','dm');
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  if exists(select from public.campaigns where id=cid) or exists(select from storage.objects where bucket_id='campaign-private') then raise exception 'cross campaign read'; end if;
  begin perform public.redeem_invite(token); raise exception 'wrong email'; exception when insufficient_privilege then null; end;
  begin insert into public.memberships values(cid,stranger,'dm'); raise exception 'direct write'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.redeem_invite(token);
  if not exists(select from storage.objects where bucket_id='campaign-private') then raise exception 'dm storage'; end if;
  begin perform public.invite_member(cid,'user4@example.test','dm'); raise exception 'promotion'; exception when insufficient_privilege then null; end;
  select code,invite_id into token,invitation from public.invite_member(cid,'user3@example.test');
  perform public.revoke_invite(cid,invitation);
  perform set_config('request.jwt.claim.sub',player::text,true);
  begin perform public.redeem_invite(token); raise exception 'revoked'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  select code into token from public.invite_member(cid,'user3@example.test', 'player',interval '1 millisecond');
  perform pg_sleep(0.01);
  perform set_config('request.jwt.claim.sub',player::text,true);
  begin perform public.redeem_invite(token); raise exception 'expired'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',dm::text,true);
  select code into token from public.invite_member(cid,'user3@example.test');
  perform set_config('request.jwt.claim.sub',player::text,true);
  perform public.redeem_invite(token);
  begin perform public.redeem_invite(token); raise exception 'duplicate'; exception when insufficient_privilege then null; end;
  begin perform public.invite_member(cid,'user4@example.test'); raise exception 'player invite'; exception when insufficient_privilege then null; end;
  if exists(select from storage.objects where bucket_id='campaign-private') or (select count(*) from public.memberships)<>1 then raise exception 'player visibility'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  select code into token from public.invite_member(cid,'user4@example.test');
  perform set_config('request.jwt.claim.sub',second_player::text,true);
  perform public.redeem_invite(token);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.remove_member(cid,player);
  if (select count(*) from public.memberships where campaign_id=cid)<>2 or exists(select from public.campaigns where channel_id=old_channel) then raise exception 'rotation'; end if;
  perform set_config('request.jwt.claim.sub',player::text,true);
  if exists(select from public.campaigns where id=cid) then raise exception 'removed'; end if;
end $$;
rollback;
