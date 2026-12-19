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
model uuid:=gen_random_uuid();rid uuid:=gen_random_uuid();sid uuid;a uuid;b uuid;pc uuid;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 sid:=public.schedule_session(cid,now(),'UTC','','');
 perform public.change_session(cid,sid,'planned','active');
 perform public.save_sheet(cid,model,0,player::uuid,'{"formula":"manual-v1","fields":{"Nome":"Nira","PF":"12","PF temporanei":"2"}}','Inizio');
 pc:=public.place_piece(cid,'A',model);
 a:=public.place_piece(cid,'A',model,true);
 b:=public.place_piece(cid,'A',model,true);
 perform public.combat_command(cid,sid,pc,gen_random_uuid(),'initiative',12,'Partenza');
 perform public.combat_command(cid,sid,a,rid,'damage',6,'Colpo');
 perform public.combat_command(cid,sid,a,rid,'damage',6,'Colpo');
 perform public.change_session(cid,sid,'active','paused');
 begin perform public.combat_command(cid,sid,a,gen_random_uuid(),'heal',1,'Cura');raise exception 'paused';exception when invalid_parameter_value then null;end;
 perform public.change_session(cid,sid,'paused','active');
 if (select count(*) from public.combat_log(cid,sid))<>2 or (select hp from public.pieces(cid) where id=a) is distinct from '8' or (select hp from public.pieces(cid) where id=b) is distinct from '12' then raise exception 'retry';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.combat_command(cid,sid,a,gen_random_uuid(),'heal',1,'Cura');raise exception 'dm';exception when insufficient_privilege then null;end;
end $$;
rollback;
