begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog(source,version,edition,entry,label,description,category)
values('XPHB','1',2024,'s','Lume','prova','spell');
insert into ds_private.catalog(source,version,edition,entry,label,description,category)
select 'XPHB','1',2024,'test-'||n,'Prova numero '||n,'prova','spell' from generate_series(1,318) n;
insert into ds_private.campaign_sources values(current_setting('test.table')::uuid,'XPHB','1',2024);
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
player text:='30000000-0000-0000-0000-000000000002';
sid uuid:=gen_random_uuid();
payload jsonb; book jsonb; bad jsonb;
begin
 perform set_config('request.jwt.claim.sub',player,true);
 payload:='{"formula":"manual-v1","abilities":{"method":"standard","base":[15,14,13,12,10,8],"bonus":[0,0,0,0,0,0]},"fields":{"Forza":"15","Destrezza":"14","Costituzione":"13","Intelligenza":"12","Saggezza":"10","Carisma":"8","Nome":"Nira","Incantesimi":"Nota e voce (XPHB v0)"}}';
 perform public.save_sheet(cid,sid,0,player::uuid,payload,'Inizio');
 begin perform public.learn_spell(cid,sid,1,'XPHB','2','s');raise exception 'version';exception when insufficient_privilege then null;end;
 perform public.learn_spell(cid,sid,1,'XPHB','1','s');
 if public.learn_spell(cid,sid,1,'XPHB','1','s')<>2 then raise exception 'retry';end if;
 select data into payload from public.sheets(cid);
 if payload#>>'{fields,Incantesimi appresi}' is distinct from 'Lume'
 or payload#>>'{spellbook,1,s}' is distinct from 'Lume'
 or payload#>>'{fields,Incantesimi}' is distinct from 'Nota e voce (XPHB v0)' then raise exception 'spell'; end if;
 for bad in select * from jsonb_array_elements('[{"1":{"s":"Falso"}},{"1":{"fake":"Lume"}},{"2":{"s":"Lume"}},{"1":{"s":null}}]') loop
   begin perform public.save_sheet(cid,sid,2,player::uuid,jsonb_set(payload,'{spellbook}',bad),'Test');
   raise exception 'forged';exception when sqlstate 'PT422' then null;end;
 end loop;
 select jsonb_build_object('1',jsonb_object_agg(entry,label)) into book from public.available_spells(cid);
 perform public.save_sheet(cid,sid,2,player::uuid,jsonb_set(payload,'{spellbook}',book),'Elenco');
 select data into payload from public.sheets(cid);
 if length(payload#>>'{fields,Incantesimi appresi}')<=3000 or payload->'spellbook' is distinct from book then raise exception 'truncated';end if;
end $$;
reset role;
update ds_private.catalog set withdrawn=true where source='XPHB' and entry='s';
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid; sid uuid; payload jsonb;
player uuid:='30000000-0000-0000-0000-000000000002';
begin
 perform set_config('request.jwt.claim.sub',player::text,true);
 select sheet_id,data into sid,payload from public.sheets(cid);
 perform public.save_sheet(cid,sid,3,player,jsonb_set(payload,'{fields,PF}','"8"'),'PF');
 begin perform public.save_sheet(cid,gen_random_uuid(),0,player,payload,'Copia');
 raise exception 'clone';exception when sqlstate 'PT422' then null;end;
 perform public.save_sheet(cid,sid,4,player,payload #- '{spellbook,1,s}','Rimozione');
 if (select data#>>'{fields,Incantesimi appresi}' from public.sheets(cid)) like '%Lume%' then raise exception 'stale';end if;
 begin perform public.save_sheet(cid,sid,5,player,payload,'Reinserimento');
 raise exception 'restored';exception when sqlstate 'PT422' then null;end;
end $$;
rollback;
