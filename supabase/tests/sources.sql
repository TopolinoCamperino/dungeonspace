begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
insert into ds_private.catalog(source,version,edition,entry,label,description) values('XPHB','2',2024,'s','Nome','Nota');
insert into ds_private.campaign_sources values(current_setting('test.table')::uuid,'XPHB','2',2024);
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
sid uuid;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 sid:=public.schedule_with_sources(cid,now(),'Europe/Rome','','','[{"source":"XPHB","version":"2"}]');
 begin perform public.schedule_with_sources(cid,now(),'UTC','','','[{"source":"XPHB","version":"1"}]');raise exception 'version';exception when invalid_parameter_value then null;end;
 if (select count(*) from public.session_list(cid))<>1 then raise exception 'partial';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if exists(select from public.session_options(cid)) then raise exception 'disclosure';end if;
 if (select sources->0->>'version' from public.session_list(cid) where id=sid) is distinct from '2' then raise exception 'snapshot';end if;
end $$;
rollback;
