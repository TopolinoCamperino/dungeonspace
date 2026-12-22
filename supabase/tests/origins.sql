begin;
insert into auth.users(id,email,email_confirmed_at)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid,'origin'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.origins',ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('35000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.origins')::uuid,'35000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category) values
('XPHB','1',2024,'a','Esempio','Test',false,'class'),
('XPHB','1',2024,'b','Riservato','Test',true,'feat'),
('XMM','1',2024,'m','Mostro','Test',false,'race'),
('XPHB','1',2024,'s','Altro','Test',false,'spell');
insert into ds_private.campaign_sources select distinct current_setting('test.origins')::uuid,source,version,edition from ds_private.catalog;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.origins')::uuid;
 uid uuid:='35000000-0000-0000-0000-000000000002';
 sid uuid:='35000000-0000-0000-0000-000000000004';
 payload jsonb:='{"formula":"manual-v1","abilities":{"method":"standard","base":[15,14,13,12,10,8],"bonus":[0,0,0,0,0,0]},"fields":{"Forza":"15","Destrezza":"14","Costituzione":"13","Intelligenza":"12","Saggezza":"10","Carisma":"8","Nome":"Nira"}}'; options jsonb; ref jsonb; bad jsonb;
begin
 perform set_config('request.jwt.claim.sub','35000000-0000-0000-0000-000000000003',true);
 if public.sheet_origins(cid) is distinct from '[]'::jsonb then raise exception 'outsider'; end if;
 perform set_config('request.jwt.claim.sub','35000000-0000-0000-0000-000000000001',true);
 if jsonb_array_length(public.sheet_origins(cid))<>1 then raise exception 'master choices'; end if;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 options:=public.sheet_origins(cid);
 ref:=options#>'{0,ref}';
 if jsonb_array_length(options)<>1 or ref->>'entry' is distinct from 'a' then raise exception 'player choices';end if;
 for bad in select * from jsonb_array_elements(jsonb_build_array(
    jsonb_build_object('race',ref),jsonb_build_object('class',ref||'{"label":"Falso"}'),
    jsonb_build_object('class',ref||'{"version":"2"}'),jsonb_build_object('class',ref||'{"source":"XMM"}'),
    jsonb_build_object('class',ref||'{"edition":2014}'),jsonb_build_object('class',ref||'{"extra":"x"}')
 )) loop
   begin perform public.save_sheet(cid,sid,0,uid,payload||jsonb_build_object('origins',bad),'Test');
   raise exception 'forged';exception when sqlstate 'PT422' then null;end;
 end loop;
 perform public.save_sheet(cid,sid,0,uid,payload||jsonb_build_object('origins',jsonb_build_object('class',ref)),'Test');
end $$;
reset role;
update ds_private.catalog set withdrawn=true where entry='a';
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.origins')::uuid;
 uid uuid:='35000000-0000-0000-0000-000000000002';
 sid uuid:='35000000-0000-0000-0000-000000000004';
 payload jsonb;
begin
 perform set_config('request.jwt.claim.sub',uid::text,true);
 if public.sheet_origins(cid) is distinct from '[]'::jsonb then raise exception 'withdrawn';end if;
 select data into payload from public.sheets(cid) where sheet_id=sid;
 perform public.save_sheet(cid,sid,1,uid,jsonb_set(payload,'{fields,PF}','"9"'),'PF');
 begin perform public.save_sheet(cid,gen_random_uuid(),0,uid,payload,'Copia');
 raise exception 'cloned';exception when sqlstate 'PT422' then null;end;
 perform public.save_sheet(cid,sid,2,uid,payload-'origins','Rimozione');
 begin perform public.save_sheet(cid,sid,3,uid,payload,'Ripristino');
 raise exception 'restored';exception when sqlstate 'PT422' then null;end;
 if (select count(*) from public.sheets(cid,sid) where data#>>'{origins,class,entry}'='a')<>2 then raise exception 'history';end if;
end $$;
rollback;
