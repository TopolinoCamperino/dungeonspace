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
sid uuid:=gen_random_uuid(); data jsonb:='{"formula":"manual-v1","fields":{"Nome":"Nira"},"library":[{"category":"spell","label":"Luce","entry":"test-1","source":"test","revision":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","level":0}]}';
begin
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.save_sheet(cid,sid,0,player::uuid,data,'Creazione');
 if (select s.data->'library' from public.sheets(cid) s where s.sheet_id=sid) is distinct from data->'library'
 then raise exception 'library reference lost'; end if;
 begin perform public.save_sheet(cid,sid,0,player::uuid,data,'Doppio');raise exception 'stale';exception when sqlstate 'PT409' then null;end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.save_sheet(cid,sid,1,owner_id::uuid,data,'Ritiro');
 if (select count(*) from public.sheets(cid,sid))<>2 then raise exception 'history';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if exists(select from public.sheets(cid,sid)) then raise exception 'private';end if;
 begin perform public.save_sheet(cid,sid,2,player::uuid,data,'Tentativo');raise exception 'stolen';exception when insufficient_privilege then null;end;
end $$;
rollback;
