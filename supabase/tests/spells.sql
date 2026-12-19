begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog(source,version,edition,entry,label,description,category)
values('XPHB','1',2024,'s','Lume','prova','spell');
insert into ds_private.campaign_sources values(current_setting('test.table')::uuid,'XPHB','1',2024);
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
sid uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.save_sheet(cid,sid,0,player::uuid,'{"formula":"manual-v1","fields":{"Nome":"Nira"}}','Inizio');
 begin perform public.learn_spell(cid,sid,1,'XPHB','2','s');raise exception 'version';exception when insufficient_privilege then null;end;
 perform public.learn_spell(cid,sid,1,'XPHB','1','s');
 if (select data#>>'{fields,Incantesimi}' from public.sheets(cid)) is distinct from 'Lume (XPHB v1)' then raise exception 'spell'; end if;
end $$;
rollback;
