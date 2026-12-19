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
request uuid:=gen_random_uuid(); response jsonb;
step jsonb:='{"type":"move","x":6,"y":4}';
begin
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
 begin perform public.read_table(cid); raise exception 'outside'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.table_command(cid,request,0,step); raise exception 'unassigned'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.table_command(cid,gen_random_uuid(),0,jsonb_build_object('type','assign','member',player));
 begin perform public.table_command(cid,request,1,step); raise exception 'door'; exception when sqlstate 'PT422' then null; end;
 perform public.table_command(cid,gen_random_uuid(),1,'{"type":"door"}');
 perform set_config('request.jwt.claim.sub',player,true);
 response:=public.table_command(cid,request,2,step);
 if response#>>'{tokens,0,x}'<>'6' or response<>public.table_command(cid,request,2,step) then raise exception 'retry'; end if;
 begin perform public.table_command(cid,gen_random_uuid(),2,step); raise exception 'conflict'; exception when sqlstate 'PT409' then null; end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.table_command(cid,gen_random_uuid(),3,'{"type":"turn"}');
 if public.read_table(cid)->>'turn'<>'1' then raise exception 'turn'; end if;
 perform public.remove_member(cid,player::uuid);
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.table_command(cid,request,2,step); raise exception 'revoked'; exception when insufficient_privilege then null; end;
end $$;
rollback;
