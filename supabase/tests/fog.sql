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
 mid:=public.save_map(cid,'Test','Sintetico',img,'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=');
 perform public.save_plan(cid,mid,0,'{"step":20,"edges":[]}');
 perform public.publish_plan(cid,mid,1,0);
 perform public.share_view(cid,player::uuid,1,img);
 perform set_config('request.jwt.claim.sub',player,true);
 if public.player_view(cid) is null or public.player_view(cid,owner_id::uuid) is not null or public.map_image(cid,mid) is not null or exists(select from public.plan_draft(cid,mid)) then raise exception 'isolation';end if;
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
 if public.player_view(cid,player::uuid) is not null then raise exception 'outsider'; end if;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.publish_plan(cid,mid,1,1);
 perform set_config('request.jwt.claim.sub',player,true);
 if public.player_view(cid) is not null then raise exception 'stale';end if;
end $$;
rollback;
