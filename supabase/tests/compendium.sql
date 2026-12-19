begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog values
('test','1',2014,'old','Lume','2014',false,false),
('test','1',2024,'new','Lume','2024',false,false),
('test','1',2024,'dm','Lume','master',true,false),
('test','1',2024,'gone','Lume','ritirato',false,true),
('test','2',2024,'v2','Lume','v2',false,false);
insert into ds_private.campaign_sources values(current_setting('test.table')::uuid,'test','1',2024);
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 if (select count(*) from public.compendium(cid))<>2 then raise exception 'owner'; end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if (select array_agg(entry) from public.compendium(cid,'LU')) is distinct from array['new'] then raise exception 'edition'; end if;
 if exists(select from public.compendium(cid,'','dm')) then raise exception 'private'; end if;
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
 if exists(select from public.compendium(cid)) then raise exception 'outsider'; end if;
end $$;
rollback;
