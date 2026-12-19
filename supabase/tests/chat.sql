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
rid uuid:=gen_random_uuid();r jsonb;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 r:=public.post_message(cid,rid,'/r 1d20-2',true,'advantage');
 if r is distinct from public.post_message(cid,rid,'/r 1d20-2',true,'advantage') or
 (r->>'total')::int<>greatest((r#>>'{dice,0}')::int,(r#>>'{dice,1}')::int)-2 or (select count(*) from public.messages(cid))<>1 then raise exception 'retry';end if;
 begin perform public.post_message(cid,gen_random_uuid(),'/r 200d20',false);raise exception 'invalid';exception when invalid_parameter_value then null;end;
 perform public.post_message(cid,gen_random_uuid(),'Salve',false);
 perform set_config('request.jwt.claim.sub',player,true);
 if (select count(*) from public.messages(cid))<>1 or exists(select from public.messages(cid) where whispered) then raise exception 'private';end if;
end $$;
rollback;
