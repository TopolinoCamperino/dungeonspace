begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'walls'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
create temp table map_of_test(id uuid);
grant all on map_of_test to authenticated;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
mid uuid; img text:='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
many jsonb; good jsonb:='{"engine":1,"step":20,"clicks":[{"x":3,"y":4}],"edges":[{"kind":"wall","a":{"x":0,"y":0},"b":{"x":9,"y":0}}]}';
bad jsonb;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 mid:=public.save_map(cid,'Test','Sintetico',img);
 insert into map_of_test values(mid);
 select jsonb_agg(jsonb_build_object('kind','wall','a',jsonb_build_object('x',n,'y',0),'b',jsonb_build_object('x',n,'y',9))) into many from generate_series(1,1500) n;
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',20,'edges',many));
 begin perform public.save_plan(cid,mid,1,jsonb_build_object('step',20,'edges',many||many->0));raise exception 'too many';exception when invalid_parameter_value then null;end;
 foreach bad in array array['{"step":20}','{"step":20,"edges":{}}','{"step":0,"edges":[]}',
  '{"step":20,"edges":[{"kind":"moat","a":{"x":0,"y":0},"b":{"x":9,"y":0}}]}',
  '{"step":20,"edges":[{"kind":"wall","a":{"x":0,"y":0},"b":{"x":0,"y":0}}]}',
  '{"step":20,"edges":[{"kind":"wall","a":{"x":0,"y":0},"b":{"x":9000,"y":0}}]}']::jsonb[] loop
  begin perform public.save_plan(cid,mid,1,bad);raise exception 'accepted %',bad;exception when invalid_parameter_value then null;end;
 end loop;
 perform public.keep_proposal(cid,mid,1,good);
 perform public.keep_proposal(cid,mid,1,good); -- sent twice, kept once
 begin perform public.keep_proposal(cid,mid,2,good);raise exception 'no draft';exception when insufficient_privilege then null;end;
 foreach bad in array array[good-'edges',good-'clicks',good||'{"clicks":[{"x":-1,"y":0}]}'] loop
  begin perform public.keep_proposal(cid,mid,1,bad);raise exception 'accepted %',bad;exception when invalid_parameter_value then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.keep_proposal(cid,mid,1,good);raise exception 'player';exception when insufficient_privilege then null;end;
 begin perform 1 from ds_private.wall_proposals;raise exception 'readable';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if (select count(*) from ds_private.wall_proposals p join map_of_test t on t.id=p.map_id)<>1 then raise exception 'proposal';end if;
 delete from ds_private.maps where id in (select id from map_of_test);
 if exists(select from ds_private.wall_proposals p join map_of_test t on t.id=p.map_id) then raise exception 'orphan';end if;
end $$;
rollback;
