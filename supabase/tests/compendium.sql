begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog values
('XPHB','1',2014,'old','Lume','2014',false,false),
('XPHB','1',2024,'new','Lume','2024',false,false),
('XPHB','1',2024,'dm','Lume','master',true,false),
('XPHB','1',2024,'gone','Lume','ritirato',false,true),
('XPHB','2',2024,'v2','Lume','v2',false,false);
insert into ds_private.campaign_sources values(current_setting('test.table')::uuid,'XPHB','1',2024);
-- Simulate legacy assignments and a misconfigured visibility flag on a master source.
insert into ds_private.catalog(source,version,edition,entry,label,description,category)
values ('XDMG','1',2024,'guide','Segreto','Solo master','reference'),
 ('XMM','1',2024,'enemy','Nemico','Solo master','monster'),
 ('OTHER','1',2024,'other','Fuori catalogo','Escluso','spell'),
 ('PHB','1',2014,'old','Storico','Escluso','spell');
insert into ds_private.campaign_sources
select current_setting('test.table')::uuid,source,version,edition
from ds_private.catalog where source<>'XPHB';
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 if (select array_agg(entry order by entry) from public.compendium(cid))
    is distinct from array['dm','enemy','guide','new'] then raise exception 'owner'; end if;
 if (select count(*) from public.session_options(cid))<>3 then raise exception 'scope'; end if;
 perform public.schedule_session(cid,now(),'UTC','','');
 if (select jsonb_array_length(sources) from public.session_list(cid))<>3 then raise exception 'snapshot'; end if;
 begin
   perform public.schedule_with_sources(cid,now(),'UTC','','','[{"source":"OTHER","version":"1"}]');
   raise exception 'supplement';
 exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',player,true);
 if (select array_agg(entry) from public.compendium(cid,'LU')) is distinct from array['new'] then raise exception 'edition'; end if;
 if exists(select from public.compendium(cid,'','dm')) then raise exception 'private'; end if;
 if exists(select from public.compendium(cid,'','enemy')) or exists(select from public.compendium(cid,'','guide'))
 or exists(select from public.available_spells(cid)) then raise exception 'forbidden'; end if;
 begin perform 1 from ds_private.beta_entries;raise exception 'direct';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
 if exists(select from public.compendium(cid)) then raise exception 'outsider'; end if;
end $$;
rollback;
