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
sid uuid:=gen_random_uuid();a uuid;b uuid;
payload jsonb:='{"formula":"manual-v1","fields":{"Nome":"Nira","PF":"12"}}';
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.save_sheet(cid,sid,0,player::uuid,payload,'Creazione');
 perform public.place_piece(cid,'A',sid);
 perform public.place_piece(cid,'B',sid);
 a:=public.place_piece(cid,'A',sid,true);
 b:=public.place_piece(cid,'A',sid,true);
 perform public.save_sheet(cid,(select sheet from public.pieces(cid) where id=a),1,owner_id::uuid,jsonb_set(payload,'{fields,PF}','"3"'),'Danno');
 if (select hp from public.pieces(cid) where id=b) is distinct from '12' then raise exception 'clone';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.save_sheet(cid,sid,1,player::uuid,jsonb_set(payload,'{fields,PF}','"8"'),'Danno');
 if (select count(*) from public.pieces(cid) where hp='8')<>2 or (select count(*) from public.pieces(cid))<>2 then raise exception 'hp';end if;
 begin perform public.place_piece(cid,'C',sid);raise exception 'permission';exception when insufficient_privilege then null;end;
end $$;
rollback;
