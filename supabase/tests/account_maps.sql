begin;
insert into auth.users(id,email,email_confirmed_at)
select ('43000000-0000-0000-0000-00000000000'||n)::uuid,'atlas'||n||'@example.test',case when n<5 then now() end from generate_series(1,5) n;
insert into public.profiles(id) select ('43000000-0000-0000-0000-00000000000'||n)::uuid from generate_series(1,5) n;
select set_config('test.one',ds_private.bootstrap('43000000-0000-0000-0000-000000000001','Uno')::text,true),
 set_config('test.two',ds_private.bootstrap('43000000-0000-0000-0000-000000000001','Due')::text,true),
 set_config('test.far',ds_private.bootstrap('43000000-0000-0000-0000-000000000004','Altrui')::text,true);
insert into public.memberships values(current_setting('test.one')::uuid,'43000000-0000-0000-0000-000000000002','player'),
 (current_setting('test.one')::uuid,'43000000-0000-0000-0000-000000000003','dm');
set local role authenticated;
do $$
declare
 one uuid:=current_setting('test.one')::uuid; two uuid:=current_setting('test.two')::uuid; far uuid:=current_setting('test.far')::uuid;
 me text:='43000000-0000-0000-0000-000000000001'; player text:='43000000-0000-0000-0000-000000000002';
 second text:='43000000-0000-0000-0000-000000000003'; other text:='43000000-0000-0000-0000-000000000004'; fresh text:='43000000-0000-0000-0000-000000000005';
 image jsonb:='{"x":0,"y":0,"w":400,"h":200,"width":400,"height":200}';
 book jsonb:='{"x":0,"y":0,"w":400,"h":200,"width":400,"height":200,"dm":"book/XDMG/a.webp","player":"book/XDMG/b.webp"}';
 wall jsonb:='{"kind":"wall","a":{"x":100,"y":0},"b":{"x":100,"y":200},"width":0.1,"height":2}';
 door jsonb:='{"kind":"door","a":{"x":40,"y":0},"b":{"x":40,"y":20},"width":0.1,"height":2}';
 sign jsonb:='{"layer":"map","x":1,"y":1,"w":2,"h":1,"body":"Qui"}';
 mid uuid; meadow uuid; a uuid; b uuid; hero uuid:=gen_random_uuid(); foe uuid:=gen_random_uuid(); n int; seen text; p uuid; sid uuid;
begin
 assert not has_function_privilege('anon','public.atlas()','execute') and not has_function_privilege('anon','public.stage_map(uuid,uuid,uuid)','execute')
  and not has_function_privilege('anon','public.campaign_maps(uuid)','execute') and not has_function_privilege('anon','public.approve_map(uuid)','execute');
 perform set_config('request.jwt.claim.sub',fresh,true);
 begin perform public.add_library_map(null,'Torre','XDMG',book,20);raise exception 'email';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.add_library_map(null,'Torre','XDMG',book,20);raise exception 'nessuno';exception when insufficient_privilege then null;end;

 -- Without walls a map can only be prepared. With them it is in all those of the account.
 perform set_config('request.jwt.claim.sub',me,true);
 mid:=public.add_library_map(null,'Torre','XDMG',book,20);
 assert public.add_library_map(one,'Torre','XDMG',book,20)=mid;
 assert (select not edited and campaigns=0 from public.atlas()) and (select id=mid and not x.edited and scene is null from public.campaign_maps(one) x);
 begin perform public.stage_map(one,mid);raise exception 'intatta';exception when invalid_parameter_value then null;end;
 perform public.save_plan(null,mid,1,jsonb_build_object('step',20,'edges',jsonb_build_array(door)));
 assert (select edited from public.atlas());
 assert (select id=mid and scene is null and x.mine and x.edited and not x.live from public.campaign_maps(one) x) and (select id=mid from public.campaign_maps(two));
 meadow:=public.add_campaign_map(null,'Prato','Uso privato',image,20,false);
 assert public.campaign_map_access(me::uuid,meadow,'dm',true) and not exists(select from public.atlas() x where x.id=meadow);
 perform public.finish_campaign_map(null,meadow);
 assert not public.campaign_map_access(me::uuid,meadow,'dm',true) and public.campaign_map_access(me::uuid,meadow,'dm');
 perform public.approve_map(meadow);
 assert (select count(*)=2 from public.campaign_maps(two));

 -- Nobody else reaches them.
 foreach seen in array array[player,second,other] loop
  perform set_config('request.jwt.claim.sub',seen,true);
  assert not exists(select from public.atlas()) and not exists(select from public.campaign_maps(one)) and not exists(select from public.library_maps(one))
   and not exists(select from public.plan_draft(one,mid)) and public.plan_version(far,mid,1) is null and not public.campaign_map_access(me::uuid,meadow,'dm')
   and not public.campaign_map_access(one,mid,'tiles',true);
  begin perform public.save_plan(one,mid,2,jsonb_build_object('step',20,'edges','[]'::jsonb));raise exception 'altrui';exception when insufficient_privilege then null;end;
  begin perform public.save_plan(null,mid,2,jsonb_build_object('step',20,'edges','[]'::jsonb));raise exception 'altrui';exception when insufficient_privilege then null;end;
  begin perform public.approve_map(mid);raise exception 'altrui';exception when insufficient_privilege then null;end;
  begin perform public.delete_map(null,mid);raise exception 'altrui';exception when insufficient_privilege then null;end;
 end loop;
 begin perform public.stage_map(far,mid);raise exception 'altrui';exception when invalid_parameter_value then null;end;

 -- Each campaign keeps its own pieces and doors on the same map.
 perform set_config('request.jwt.claim.sub',me,true);
 perform public.save_sheet(one,hero,0,player::uuid,'{"formula":"manual-v1","fields":{"Nome":"Nira","PF":"12"}}','Creazione');
 perform public.save_sheet(one,foe,0,me::uuid,'{"formula":"manual-v1","fields":{"Nome":"Ombra","PF":"9"}}','Creazione');
 hero:=public.place_piece(one,'Torre',hero);foe:=public.place_piece(one,'Torre',foe);
 a:=public.stage_map(one,mid);b:=public.stage_map(two,mid);
 assert a<>b and public.stage_map(one,mid)=a and (select campaigns=2 from public.atlas() x where x.id=mid);
 n:=public.open_scene(one,a,0);perform public.open_scene(two,b,0);
 perform public.board_action(one,(public.read_board(one)->>'version')::uuid,'move',hero,1,1);
 perform public.board_action(one,(public.read_board(one)->>'version')::uuid,'move',foe,3,3);
 perform public.board_action(one,(public.read_board(one)->>'version')::uuid,'door',null,null,null,0);
 assert public.read_board(one)->'opened'='[0]' and public.read_board(two)->'opened'='[]';
 assert public.read_board(one)#>>'{undo,key}' is not null or public.read_board(one)->'undo' is not null;

 -- The masters of a campaign work on the maps it uses. A wall reaches every
 -- table of who draws, without moving pieces nor closing doors.
 perform set_config('request.jwt.claim.sub',second,true);
 assert (select id=mid and not x.mine from public.campaign_maps(one) x) and public.campaign_map_access(one,mid,'tiles',true);
 perform public.save_plan(one,mid,2,jsonb_build_object('step',20,'edges',jsonb_build_array(wall,door),'signs',jsonb_build_array(sign)));
 perform set_config('request.jwt.claim.sub',me,true);
 assert public.read_board(one)->'opened'='[1]' and jsonb_array_length(public.read_board(one)->'edges')=2
  and jsonb_path_exists(public.read_board(one),'$.tokens[*].position ? (@.x==1 && @.y==1)') and (public.read_board(one)->>'generation')::int=n;
 assert jsonb_array_length(public.read_board(two)->'edges')=1;
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.save_plan(one,mid,3,jsonb_build_object('step',20,'edges','[]'::jsonb));raise exception 'giocatore';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',me,true);
 perform public.reveal(one,n,null,null,false);
 seen:=public.read_board(one)#>>'{fog,seen}';
 -- A sign moved at the table stays there while only walls change.
 p:=(public.read_board(one)#>>'{props,0,id}')::uuid;
 perform public.save_plan(null,mid,3,jsonb_build_object('step',20,'edges',jsonb_build_array(door),'signs',jsonb_build_array(sign)));
 assert (public.read_board(one)#>>'{props,0,id}')::uuid=p;
 assert jsonb_array_length(public.read_board(one)->'edges')=1 and jsonb_array_length(public.read_board(two)->'edges')=1;
 -- What the wall was hiding is seen at once.
 assert seen<>public.read_board(one)#>>'{fog,seen}';

 -- Other squares wait for the end of a fight, where there is one.
 sid:=public.schedule_session(one,now(),'UTC','','');
 perform public.change_session(one,sid,'planned','active');
 perform public.board_combat(one,sid,(public.read_board(one)->>'version')::uuid,'initiative',hero,5,gen_random_uuid());
 perform public.board_combat(one,sid,(public.read_board(one)->>'version')::uuid,'initiative',foe,4,gen_random_uuid());
 perform public.board_combat(one,sid,(public.read_board(one)->>'version')::uuid,'start');
 perform public.save_plan(null,mid,4,jsonb_build_object('step',40,'edges',jsonb_build_array(door)));
 assert (public.read_board(one)->>'step')::numeric=20 and (public.read_board(two)->>'step')::numeric=40;

 -- A map leaves only when no table shows it, and its campaigns forget it.
 begin perform public.delete_map(null,mid);raise exception 'viva';exception when sqlstate 'PT409' then null;end;
 a:=public.stage_map(two,meadow);
 begin perform public.delete_map(two,meadow);raise exception 'vecchia pagina';exception when sqlstate 'PT409' then null;end;
 perform public.delete_map(null,meadow);
 assert (select count(*)=1 from public.campaign_maps(two));
 -- The campaign goes, the map of the account stays.
 perform public.delete_campaign(two,'Due');
 assert (select campaigns=1 from public.atlas());
 for n in 5..130 loop perform public.save_plan(null,mid,n,jsonb_build_object('step',40,'edges',jsonb_build_array(door)));end loop;
 assert public.plan_version(null,mid,131) is not null and public.plan_version(null,mid,40) is not null and public.plan_version(null,mid,20) is null
  and public.plan_version(null,mid,4) is not null;
end $$;
rollback;
