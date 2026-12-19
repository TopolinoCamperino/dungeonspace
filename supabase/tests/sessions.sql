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
a uuid;b uuid;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 a:=public.schedule_session(cid,'2027-03-28 03:00:00+02','Europe/Rome','','Privato');
 b:=public.schedule_session(cid,now(),'UTC','','');
 perform public.change_session(cid,a,'planned','active');
 begin perform public.change_session(cid,b,'planned','active');raise exception 'two';exception when unique_violation then null;end;
 perform public.change_session(cid,a,'active','paused');
 perform public.change_session(cid,a,'paused','active');
 perform public.change_session(cid,a,'active','closed','Rientro');
 perform set_config('request.jwt.claim.sub',player,true);
 if exists(select from public.session_list(cid) where notes is not null) then raise exception 'private'; end if;
 if not exists(select from public.session_list(cid) where summary='Rientro' and starts='2027-03-28 01:00:00+00') then raise exception 'time'; end if;
 begin perform public.change_session(cid,b,'planned','active');raise exception 'player';exception when insufficient_privilege then null;end;
end $$;
rollback;
