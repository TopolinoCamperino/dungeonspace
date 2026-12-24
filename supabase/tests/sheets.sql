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
sid uuid:=gen_random_uuid(); data jsonb:='{"formula":"manual-v1","abilities":{"method":"standard","base":[15,14,13,12,10,8],"bonus":[0,0,0,0,0,0]},"fields":{"Forza":"15","Destrezza":"14","Costituzione":"13","Intelligenza":"12","Saggezza":"10","Carisma":"8","Nome":"Nira"},"library":[{"category":"spell","label":"Luce","entry":"test-1","source":"test","revision":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","level":0}]}';
begin
 perform set_config('request.jwt.claim.sub',player,true);
 declare
   valid jsonb := '{"formula":"manual-v1","abilities":{"method":"points","base":[15,15,15,8,8,8],"bonus":[0,1,0,0,2,0]},"fields":{"Nome":"Ada","Background":"Guida","Forza":"15","Destrezza":"16","Costituzione":"15","Intelligenza":"8","Saggezza":"10","Carisma":"8"}}';
   bad jsonb; other uuid := gen_random_uuid();
 begin
   foreach bad in array array[
     valid-'abilities',
     jsonb_set(valid,'{abilities,method}','"standard"'),
     jsonb_set(valid,'{abilities,method}','"free"'),
     jsonb_set(valid,'{fields,Forza}','"30"'),
     jsonb_set(valid,'{fields,mod-v1/Forza}','"Extra +4"'),
     jsonb_set(valid,'{fields,Background}','"Soldato"'),
     jsonb_set(jsonb_set(valid,'{abilities,base,3}','9'),'{fields,Intelligenza}','"9"'),
     jsonb_set(jsonb_set(valid,'{abilities,base,0}','14'),'{fields,Forza}','"14"'),
     jsonb_set(valid,'{abilities,bonus}','[0,0,0,0,3,0]'),
     jsonb_set(valid,'{abilities,base,1}','null')
   ] loop
     begin
       perform public.save_sheet(cid,other,0,player::uuid,bad,'Alterata');
       raise exception 'Assegnazione illegale accettata';
     exception when sqlstate 'PT400' then null;
     end;
   end loop;
   perform public.save_sheet(cid,other,0,player::uuid,valid,'Acquisto');
   foreach bad in array array[
     valid-'abilities',
     jsonb_set(valid,'{fields,Forza}','"20"'),
     jsonb_set(valid,'{fields,Background}','"Nobile"'),
     jsonb_set(valid,'{fields,mod-v1/Forza}','"Extra +4"')
   ] loop
     begin
       perform public.save_sheet(cid,other,1,player::uuid,bad,'Modifica');
       raise exception 'Modifica illegale accettata';
     exception when sqlstate 'PT400' then null;
     end;
   end loop;
   perform public.save_sheet(cid,other,1,player::uuid,jsonb_set(valid,'{fields,PF}','"5"'),'PF');
   perform set_config('request.jwt.claim.sub',owner_id,true);
   perform public.save_sheet(cid,other,2,player::uuid,jsonb_set(valid,'{fields,Forza}','"16"'),'Master');
   perform set_config('request.jwt.claim.sub',player,true);
 end;
 perform public.save_sheet(cid,sid,0,player::uuid,data,'Creazione');
 if (select s.data->'library' from public.sheets(cid) s where s.sheet_id=sid) is distinct from data->'library'
 then raise exception 'library reference lost'; end if;
 begin perform public.save_sheet(cid,sid,0,player::uuid,data,'Doppio');raise exception 'stale';exception when sqlstate 'PT409' then null;end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 -- The master edits the character of a player, but cannot take or delete it.
 perform public.save_sheet(cid,sid,1,player::uuid,data,'Correzione');
 if (select count(*) from public.sheets(cid,sid))<>2 then raise exception 'history';end if;
 begin perform public.save_sheet(cid,sid,2,owner_id::uuid,data,'Ritiro');raise exception 'taken';exception when insufficient_privilege then null;end;
 begin perform public.delete_sheet(cid,sid,2);raise exception 'character deleted by the master';exception when insufficient_privilege then null;end;
 perform public.place_piece(cid,'Sala',sid);
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.delete_sheet(cid,sid,1);raise exception 'stale deletion';exception when sqlstate 'PT409' then null;end;
 perform public.delete_sheet(cid,sid,2);
 if exists(select from public.sheets(cid,sid)) then raise exception 'own sheet still visible';end if;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 if exists(select from public.pieces(cid) p where p.sheet=sid) then raise exception 'piece still visible';end if;
 -- The sheets of the master stay private to the masters.
 perform public.save_sheet(cid,sid,0,owner_id::uuid,data,'PNG');
 perform set_config('request.jwt.claim.sub',player,true);
 if exists(select from public.sheets(cid,sid)) or exists(select from public.my_characters() m where m.sheet_id=sid) then raise exception 'private';end if;
 begin perform public.save_sheet(cid,sid,1,player::uuid,data,'Tentativo');raise exception 'stolen';exception when insufficient_privilege then null;end;
 begin perform public.delete_sheet(cid,sid,1);raise exception 'foreign sheet deleted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.delete_sheet(cid,sid,1);
 if exists(select from public.sheets(cid,sid)) then raise exception 'sheet still visible';end if;
 if has_function_privilege('anon','public.delete_sheet(uuid,uuid,integer)','execute') then raise exception 'anon';end if;
end $$;
rollback;
