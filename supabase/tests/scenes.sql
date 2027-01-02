begin;
insert into auth.users(id,email,email_confirmed_at)
select ('42000000-0000-0000-0000-00000000000'||n)::uuid,'scenes'||n||'@example.test',now() from generate_series(1,3) n;
insert into public.profiles(id) values('42000000-0000-0000-0000-000000000002');
select set_config('test.scenes',ds_private.bootstrap('42000000-0000-0000-0000-000000000001','Scene')::text,true);
insert into public.memberships values(current_setting('test.scenes')::uuid,'42000000-0000-0000-0000-000000000002','player');
set local role authenticated;
do $$
declare
 cid uuid:=current_setting('test.scenes')::uuid; mid uuid; other uuid; a uuid; b uuid; sid uuid; hero uuid; foe uuid; s jsonb; n int;
 dm text:='42000000-0000-0000-0000-000000000001';
 player text:='42000000-0000-0000-0000-000000000002';
 outsider text:='42000000-0000-0000-0000-000000000003';
 image jsonb:='{"x":0,"y":0,"w":400,"h":200,"width":400,"height":200}';
 door jsonb:='{"kind":"door","a":{"x":100,"y":0},"b":{"x":100,"y":20},"width":0.1,"height":2}';
 wall jsonb:='{"kind":"wall","a":{"x":0,"y":100},"b":{"x":40,"y":100},"width":0.1,"height":2}';
 jpeg text:=encode(decode('ffd8ffe0'||repeat('00',120)||'ffd9','hex'),'base64');
begin
 assert not has_function_privilege('anon','public.campaign_map_access(uuid,uuid,text,boolean)','execute');
 assert not has_function_privilege('anon','public.discarded_maps()','execute');
 assert not has_function_privilege('anon','public.open_scene(uuid,uuid,integer)','execute');
 perform set_config('request.jwt.claim.sub',dm,true);

 -- An upload is written once, then only read, and only by masters.
 mid:=public.add_campaign_map(cid,' Cripta ','Uso privato',image,20,true);
 assert not exists(select from public.library_maps(cid));
 begin perform public.add_scene(cid,mid,'Presto',1);raise exception 'incompleta';exception when invalid_parameter_value then null;end;
 assert public.campaign_map_access(cid,mid,'dm',true) and public.campaign_map_access(cid,mid,'player',true);
 assert not public.campaign_map_access(cid,mid,'../dm',true);
 perform set_config('request.jwt.claim.sub',player,true);
 assert not public.campaign_map_access(cid,mid,'dm') and not public.campaign_map_access(cid,mid,'player',true)
  and not public.campaign_map_access(cid,mid,'tiles');
 begin perform public.add_campaign_map(cid,'No','Uso privato',image,20,true);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 begin perform public.finish_campaign_map(cid,mid);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',outsider,true);
 assert not public.campaign_map_access(cid,mid,'dm');
 perform set_config('request.jwt.claim.sub',dm,true);
 perform public.finish_campaign_map(cid,mid);
 assert not public.campaign_map_access(cid,mid,'dm',true) and public.campaign_map_access(cid,mid,'dm')
  and public.campaign_map_access(cid,mid,'tiles',true);
 assert (select library->>'player'='campaign/'||cid||'/'||mid||'/player' and title='Cripta' from public.library_maps(cid));
 other:=public.add_campaign_map(cid,'Bosco','Uso privato',image,20,false);
 assert not public.campaign_map_access(cid,other,'player',true);
 perform public.finish_campaign_map(cid,other);
 begin perform public.add_campaign_map(cid,'Misura','Uso privato',image||'{"width":5000}',20,false);raise exception 'misura';exception when invalid_parameter_value then null;end;

 -- The grid moves until something is drawn on it.
 perform public.align_map(cid,mid,image||'{"x":10,"w":380,"width":380,"dm":"book/XMM/x.webp"}',20);
 assert (select library->>'width'='380' and library->>'dm' like 'campaign/%' from public.library_maps(cid) l where l.id=mid);
 assert (select revision=2 from public.plan_draft(cid,mid));
 perform public.save_plan(cid,mid,2,jsonb_build_object('step',20,'edges',jsonb_build_array(door)));
 begin perform public.align_map(cid,mid,image,20);raise exception 'disegnata';exception when sqlstate 'PT409' then null;end;
 assert public.plan_version(cid,mid,2)->'edges'='[]';

 -- Pieces and doors are set before the scene is played.
 hero:=gen_random_uuid();foe:=gen_random_uuid();
 perform public.save_sheet(cid,hero,0,player::uuid,'{"formula":"manual-v1","fields":{"Nome":"Nira","PF":"12"}}','Creazione');
 perform public.save_sheet(cid,foe,0,dm::uuid,'{"formula":"manual-v1","fields":{"Nome":"Ombra","PF":"9"}}','Creazione');
 hero:=public.place_piece(cid,'Cripta',hero);foe:=public.place_piece(cid,'Cripta',foe);
 a:=public.add_scene(cid,mid,'Ingresso',3);b:=public.add_scene(cid,other,'Radura',1);
 s:=jsonb_build_object(foe,'{"x":3,"y":4,"shared":false}'::jsonb);
 perform public.arrange_scene(cid,a,s,array[0]);
 assert public.read_scene(cid,a)->'positions'=s;
 begin perform public.arrange_scene(cid,a,s||jsonb_build_object(hero,'{"x":3,"y":4,"shared":true}'::jsonb),'{}');raise exception 'sovrapposte';exception when invalid_parameter_value then null;end;
 begin perform public.arrange_scene(cid,a,jsonb_build_object(foe,'{"x":19,"y":0,"shared":false}'::jsonb),'{}');raise exception 'fuori';exception when invalid_parameter_value then null;end;
 begin perform public.arrange_scene(cid,a,jsonb_build_object(gen_random_uuid(),'{"x":1,"y":1,"shared":false}'::jsonb),'{}');raise exception 'ignota';exception when invalid_parameter_value then null;end;
 begin perform public.arrange_scene(cid,b,'{}',array[0]);raise exception 'porta';exception when invalid_parameter_value then null;end;
 assert public.read_board(cid) is null;

 -- Every scene comes back as it was left, with the views shared on it.
 n:=public.open_scene(cid,a,0);
 begin perform public.open_scene(cid,b,0);raise exception 'vecchia';exception when sqlstate 'PT409' then null;end;
 s:=public.read_board(cid);
 assert s->'opened'='[0]' and jsonb_path_exists(s,'$.tokens[*].position ? (@.x==3 && @.y==4)');
 perform public.share_board(cid,player::uuid,n,jpeg,array[0,8]);
 perform public.board_action(cid,(s->>'version')::uuid,'move',hero,1,1);
 begin perform public.arrange_scene(cid,a,'{}','{}');raise exception 'viva';exception when sqlstate 'PT409' then null;end;
 begin perform public.delete_scene(cid,a);raise exception 'viva';exception when sqlstate 'PT409' then null;end;
 n:=public.open_scene(cid,b,n);
 assert not jsonb_path_exists(public.read_board(cid),'$.tokens[*].position.x');
 perform set_config('request.jwt.claim.sub',player,true);
 assert public.read_board(cid) is null and not exists(select from public.scenes(cid)) and public.read_scene(cid,a) is null;
 begin perform public.open_scene(cid,a,n);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 begin perform public.arrange_scene(cid,a,'{}','{}');raise exception 'giocatore';exception when insufficient_privilege then null;end;
 begin perform public.delete_map(cid,mid);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',dm,true);
 assert (select string_agg(title||':'||placed||':'||live,',') from public.scenes(cid))='Ingresso:2:false,Radura:0:true';
 n:=public.open_scene(cid,a,n);
 perform set_config('request.jwt.claim.sub',player,true);
 assert public.read_board(cid)#>>'{fog,seen}' is not null and public.read_board(cid)#>>'{tokens,0,position,x}'='1';
 perform set_config('request.jwt.claim.sub',dm,true);

 -- A new wall keeps the pieces and the open door, wherever it is in the list.
 perform public.save_plan(cid,mid,3,jsonb_build_object('step',20,'edges',jsonb_build_array(wall,door)));
 -- It reaches the table by itself.
 assert (select latest=4 and revision=4 from public.scenes(cid) x where x.id=a);
 perform public.update_scene(cid,a,4);
 s:=public.read_board(cid);
 assert s->'opened'='[1]' and jsonb_array_length(s->'edges')=2 and (s->>'generation')::int=n
  and jsonb_path_exists(s,'$.tokens[*].position ? (@.x==1 && @.y==1)');

 -- A fight holds the scene.
 sid:=public.schedule_session(cid,now(),'UTC','','');
 perform public.change_session(cid,sid,'planned','active');
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'initiative',hero,5,gen_random_uuid());
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'initiative',foe,4,gen_random_uuid());
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'start');
 begin perform public.open_scene(cid,b,n);raise exception 'scontro';exception when sqlstate 'PT409' then null;end;
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'end');

 -- What is deleted leaves an address for the bucket to clear.
 begin perform public.delete_map(cid,other);raise exception 'usata';exception when sqlstate 'PT409' then null;end;
 perform public.rename_scene(cid,b,'Radura di notte');
 perform public.delete_scene(cid,b);
 perform public.delete_map(cid,other);
 assert (select count(*)=1 and min(map_id::text)=other::text from public.discarded_maps());
 perform set_config('request.jwt.claim.sub',player,true);
 assert not exists(select from public.discarded_maps());
 perform public.forget_maps(array[other]);
 perform set_config('request.jwt.claim.sub',dm,true);
 assert (select count(*)=1 from public.discarded_maps());
 perform public.forget_maps(array[other]);
 assert not exists(select from public.discarded_maps());
 perform public.delete_campaign(cid,'Scene');
 -- The campaign is gone, the map is still of the account.
 assert not exists(select from public.discarded_maps()) and (select count(*)=1 and min(id::text)=mid::text from public.atlas());
 perform public.delete_map(null,mid);
 assert (select count(*)=1 and min(map_id::text)=mid::text from public.discarded_maps());
end $$;
rollback;
