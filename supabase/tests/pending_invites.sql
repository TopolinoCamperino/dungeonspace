begin;
insert into auth.users(id,email,email_confirmed_at)
select ('36000000-0000-0000-0000-00000000000'||n)::uuid,'pending'||n||'@example.test',now() from generate_series(1,5) n;
select set_config('test.pending',ds_private.bootstrap('36000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('pending2@example.test','pending3@example.test');
insert into public.memberships select current_setting('test.pending')::uuid,id,'dm'
 from auth.users where email in ('pending2@example.test','pending3@example.test');
insert into ds_private.invites(campaign_id,recipient,role,digest,expires_at)
 values(current_setting('test.pending')::uuid,'expired@example.test','player','x',now()-interval '1 day');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.pending')::uuid;
 owner_id text:='36000000-0000-0000-0000-000000000001';
 dm text:='36000000-0000-0000-0000-000000000002';
 other_dm text:='36000000-0000-0000-0000-000000000003';
 player text:='36000000-0000-0000-0000-000000000004';
 outsider text:='36000000-0000-0000-0000-000000000005';
 own_id uuid; first_id uuid; second_id uuid; ticket text; pending jsonb;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 select invite_id into first_id from public.invite_member(cid,'pending5@example.test','dm');
 perform set_config('request.jwt.claim.sub',dm,true);
 select code,invite_id into ticket,second_id from public.invite_member(cid,'pending4@example.test');
 begin perform public.invite_member(cid,' PENDING4@example.test ');
 raise exception 'duplicate issue';exception when sqlstate 'PT409' then null;end;
 pending:=public.pending_invites(cid);
 if jsonb_array_length(pending)<>1 or pending#>>'{0,id}' is distinct from second_id::text
 or (pending->0)-array['id','recipient','role','expires_at'] <> '{}'::jsonb
 or pending#>>'{0,recipient}' is distinct from 'pending4@example.test' then raise exception 'dm';end if;
 perform set_config('request.jwt.claim.sub',other_dm,true);
 if public.pending_invites(cid)<>'[]'::jsonb then raise exception 'other dm';end if;
 begin
   perform public.revoke_invite(cid,second_id);
   raise exception 'revoked another master invitation';
 exception when insufficient_privilege then null;end;
 select invite_id into own_id from public.invite_member(cid,'another@example.test');
 perform public.revoke_invite(cid,own_id);
 if public.pending_invites(cid)<>'[]'::jsonb then raise exception 'own revocation';end if;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 if jsonb_array_length(public.pending_invites(cid))<>2 or public.pending_invites(gen_random_uuid())<>'[]'::jsonb then raise exception 'owner';end if;
 perform set_config('request.jwt.claim.sub',outsider,true);
 if public.pending_invites(cid)<>'[]'::jsonb then raise exception 'outsider'; end if;
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.redeem_invite(ticket);
 if public.pending_invites(cid)<>'[]'::jsonb then raise exception 'player';end if;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 if jsonb_array_length(public.pending_invites(cid))<>1 then raise exception 'consumed';end if;
 perform public.revoke_invite(cid,first_id);
 if public.pending_invites(cid)<>'[]'::jsonb then raise exception 'revoked';end if;
end $$;
rollback;
