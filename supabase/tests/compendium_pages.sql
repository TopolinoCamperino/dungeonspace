begin;
insert into auth.users(id,email,email_confirmed_at)
select ('34000000-0000-0000-0000-00000000000'||n)::uuid,'pages'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.pages',ds_private.bootstrap('34000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('34000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.pages')::uuid,'34000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
select 'XPHB','1',2024,'s'||n,'Lume','Test',false,'spell' from generate_series(1,127) n;
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category) values
('XPHB','1',2024,'p','Alba','Test',false,'feat'),
('XPHB','1',2024,'d','Lume','Test',true,'secret'),
('XMM','1',2024,'m','Lume','Test',false,'monster'),
('OTHER','1',2024,'x','Lume','Test',false,'other');
insert into ds_private.compendium_details(source,version,edition,entry,data) values
('XMM','1',2024,'m','{"page":1,"fields":[["AC","12"]]}'),
('XPHB','1',2024,'s1','{"page":2,"fields":[["Range","30 feet"]]}');
insert into ds_private.compendium_equipment(source,version,edition,entry,category,label,description,data) values
('XPHB','1',2024,'srd-equipment-weapon-prova','weapon','Lama di prova','Test','{"page":3,"fields":[["Damage","1d4"]]}'),
('XPHB','2',2024,'srd-equipment-armor-prova','armor','Corazza di prova','Test','{"page":3,"fields":[["AC","12"]]}');
insert into ds_private.campaign_sources select distinct current_setting('test.pages')::uuid,source,version,edition from ds_private.catalog;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.pages')::uuid;
  payload jsonb; combined jsonb:='[]'; i int;
begin
 perform set_config('request.jwt.claim.sub','34000000-0000-0000-0000-000000000001',true);
 payload:=public.compendium_page(cid,'','XMM','monster');
 if payload->>'total' is distinct from '1' or payload#>>'{rows,0,entry}' is distinct from 'm'
   or payload#>>'{rows,0,details,page}' is distinct from '1' then raise exception 'master';end if;
 perform set_config('request.jwt.claim.sub','34000000-0000-0000-0000-000000000002',true);
 for i in 1..6 loop
   payload:=public.compendium_page(cid,' LuMe ','XPHB','spell',i);
   if payload->>'total' is distinct from '127' or jsonb_array_length(payload->'rows')<>(case when i=6 then 2 else 25 end)
     then raise exception 'page %',i;end if;
   combined:=combined || (payload->'rows');
 end loop;
 payload:=public.compendium_page(cid,'lume',null,null,3,true);
 if payload->'rows' is distinct from combined or (select count(distinct r->>'entry') from jsonb_array_elements(combined) r)<>127
   or (select r#>>'{details,page}' from jsonb_array_elements(combined) r where r->>'entry'='s1') is distinct from '2'
   or payload->'books' is distinct from '["XPHB"]'::jsonb or payload->'kinds' is distinct from '["feat","spell","weapon"]'::jsonb
   then raise exception 'download';end if;
 payload:=public.compendium_page(cid,'lama','XPHB','weapon',1,true);
 if payload->>'total' is distinct from '1' or payload#>>'{rows,0,details,page}' is distinct from '3'
   or (payload->'kinds') ? 'armor' then raise exception 'equipment assignment and export';end if;
 if public.compendium_page(cid,'','XMM',null,1,true)->'rows' is distinct from '[]'::jsonb then raise exception 'filtered download';end if;
 begin perform public.compendium_page(cid,page=>0);raise exception 'invalid';exception when invalid_parameter_value then null;end;
 begin perform 1 from ds_private.visible_catalog(cid);raise exception 'direct';exception when insufficient_privilege then null;end;
 begin perform 1 from ds_private.compendium_details;raise exception 'direct details';exception when insufficient_privilege then null;end;
 begin perform 1 from ds_private.compendium_equipment;raise exception 'direct equipment';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','34000000-0000-0000-0000-000000000003',true);
 payload:=public.compendium_page(cid,download=>true);
 if payload->>'total' is distinct from '0' or payload->'books'<>'[]' or payload->'kinds'<>'[]' or payload->'rows'<>'[]'
   then raise exception 'outsider'; end if;
end $$;
reset role;
update ds_private.catalog set withdrawn=true where source='XPHB' and version='1';
set local role authenticated;
do $$
begin
 perform set_config('request.jwt.claim.sub','34000000-0000-0000-0000-000000000002',true);
 if public.compendium_page(current_setting('test.pages')::uuid,kind=>'weapon')->>'total' is distinct from '0'
 then raise exception 'withdrawn Player’s Handbook equipment';end if;
end $$;
rollback;
