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
mid uuid; img text:='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 mid:=public.save_map(cid,'Test','Sintetico',img);
 if public.map_image(cid,mid) is null or public.map_image(cid,mid,true) is not null then raise exception 'variant';end if;
 begin perform public.save_map(cid,'Test','Sintetico',repeat('A',2800001));raise exception 'limit';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',player,true);
 if public.map_image(cid,mid) is not null or exists(select from public.map_list(cid)) then raise exception 'private';end if;
end $$;
rollback;
