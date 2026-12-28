begin;
insert into auth.users(id,email,email_confirmed_at)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid,'order'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.order',ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('order2@example.test','order3@example.test');
insert into public.memberships select current_setting('test.order')::uuid,id,'player' from auth.users where email in ('order2@example.test','order3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.order')::uuid;
dm uuid:='35000000-0000-0000-0000-000000000001'; p uuid:='35000000-0000-0000-0000-000000000002';
other uuid:='35000000-0000-0000-0000-000000000003'; stranger uuid:='35000000-0000-0000-0000-000000000004';
lira uuid:=gen_random_uuid(); guard uuid:=gen_random_uuid(); hero uuid; npc uuid; wolf uuid; mid uuid; rid uuid:=gen_random_uuid(); t jsonb;
own uuid; masters uuid; bad jsonb;
circle jsonb:='{"shape":"Raggio","length":4,"from":{"x":3.5,"y":2},"extra":"no"}';
bent jsonb:='{"shape":"Misura","length":0,"from":{"x":1.5,"y":1.5},"via":[{"x":4.5,"y":1.5,"z":1},{"x":2.5,"y":6.5}],"to":{"x":9.5,"y":6.5}}';
original text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC';
safe text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 begin perform public.pin_sketch(cid,circle);raise exception 'no map';exception when invalid_parameter_value then null;end;
 mid:=public.save_map(cid,'Sala','Originale',original,safe);
 perform public.save_plan(cid,mid,0,'{"step":8,"edges":[]}');
 perform public.publish_plan(cid,mid,1,0);
 perform public.save_sheet(cid,lira,0,p,'{"formula":"manual-v1","fields":{"Nome":"Lira","PF":"11","PF massimi":"11"}}','test');
 perform public.save_sheet(cid,guard,0,dm,'{"formula":"manual-v1","fields":{"Nome":"Custode","PF":"9"}}','test');
 hero:=public.place_piece(cid,'Eroi',lira); npc:=public.place_piece(cid,'Eroi',guard);
 wolf:=(public.add_creatures(cid,'Lupo',1,'{"entry":"wolf"}',11))[1];
 perform public.share_board(cid,other,1,safe,array(select generate_series(0,63)));
 perform public.board_place(cid,1,array[hero],0,0);
 perform public.board_place(cid,1,array[npc],2,2);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',npc);
 -- Hit points without a session: masters only, once for each request.
 perform public.table_points(cid,null,wolf,rid,'damage',4);
 perform public.table_points(cid,null,wolf,rid,'damage',4);
 perform public.table_points(cid,null,hero,gen_random_uuid(),'correction',6);
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=wolf::text;
 if t->>'hp'<>'7' then raise exception 'creature %',t;end if;
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->>'hp'<>'6' then raise exception 'character %',t;end if;
 begin perform public.combat_command(cid,null,wolf,gen_random_uuid(),'initiative',4,'x');raise exception 'initiative';exception when invalid_parameter_value then null;end;
 begin perform public.table_points(cid,gen_random_uuid(),wolf,gen_random_uuid(),'damage',4);raise exception 'unknown session';exception when invalid_parameter_value then null;end;
 masters:=public.pin_sketch(cid,circle);
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin perform public.table_points(cid,null,hero,gen_random_uuid(),'heal',4);raise exception 'player between sessions';exception when invalid_parameter_value then null;end;
 -- A companion names the sheet of a character, not that of anyone else.
 perform set_config('request.jwt.claim.sub',other::text,true);
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->>'sheet'<>lira::text or t ? 'ac' or t->>'hp' is not null then raise exception 'companion %',t;end if;
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=npc::text;
 if t is null or t ? 'sheet' then raise exception 'npc %',t;end if;
 -- Drawings: seen by all, cleaned, taken away by their author or a master.
 t:=public.read_board(cid)->'marks'->0;
 if t->>'id'<>masters::text or t->>'by'<>dm::text or t->>'shape'<>'Raggio' or t#>>'{from,x}'<>'3.5' or t ? 'extra' then raise exception 'mark %',t;end if;
 own:=public.pin_sketch(cid,'{"shape":"Misura","length":0,"from":{"x":1.5,"y":1.5},"to":{"x":4.5,"y":1.5}}');
 -- A measure keeps the points where it turns, in their order and without anything else.
 perform public.board_sketch(cid,bent);
 perform public.unpin_sketches(cid,array[own]);
 own:=public.pin_sketch(cid,bent);
 t:=public.read_board(cid)->'marks'->1;
 if t->'via'<>'[{"x":4.5,"y":1.5},{"x":2.5,"y":6.5}]' or t->'to'<>'{"x":9.5,"y":6.5}' then raise exception 'path %',t;end if;
 foreach bad in array array[bent-'to',bent||'{"shape":"Linea"}',bent||'{"via":{"x":1,"y":1}}',bent||'{"via":[{"x":-1,"y":1}]}',bent||'{"via":[7]}',
  bent||jsonb_build_object('via',(select jsonb_agg('{"x":1,"y":1}'::jsonb) from generate_series(1,31)))] loop
  begin perform public.pin_sketch(cid,bad);raise exception 'accepted %',bad;exception when invalid_parameter_value then null;end;
 end loop;
 perform public.unpin_sketches(cid,array[own,masters]);
 t:=public.read_board(cid)->'marks';
 if jsonb_array_length(t)<>1 or t->0->>'id'<>masters::text then raise exception 'taken away %',t;end if;
 perform public.board_sketch(cid,circle);
 perform public.board_sketch(cid,null);
 foreach bad in array array['{}','[]','{"shape":"Stella","length":1,"from":{"x":1,"y":1}}','{"shape":"Raggio","length":900,"from":{"x":1,"y":1}}',
  '{"shape":"Raggio","length":1,"from":{"x":"1","y":1}}','{"shape":"Linea","length":1,"from":{"x":1,"y":1},"to":{"x":-3,"y":1}}']::jsonb[] loop
  begin perform public.pin_sketch(cid,bad);raise exception 'accepted %',bad;exception when invalid_parameter_value then null;end;
  begin perform public.board_sketch(cid,bad);raise exception 'sent %',bad;exception when invalid_parameter_value then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 begin perform public.board_sketch(cid,circle);raise exception 'stranger draws';exception when insufficient_privilege then null;end;
 begin perform public.pin_sketch(cid,circle);raise exception 'stranger pins';exception when insufficient_privilege then null;end;
 begin perform public.unpin_sketches(cid,array[masters]);raise exception 'stranger removes';exception when insufficient_privilege then null;end;
 -- The drawings stay with their scene, also while another one is on the table.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.open_scene(cid,public.add_scene(cid,mid,'Cripta',1),1);
 if public.read_board(cid)->'marks'<>'[]' then raise exception 'other scene';end if;
 perform public.open_scene(cid,(select s.id from public.scenes(cid) s where s.title='Sala'),2);
 if jsonb_array_length(public.read_board(cid)->'marks')<>1 then raise exception 'scene again';end if;
 perform public.unpin_sketches(cid,array[masters]);
 if public.read_board(cid)->'marks'<>'[]' then raise exception 'left';end if;
 if has_function_privilege('anon','public.board_sketch(uuid,jsonb)','execute') or has_function_privilege('anon','public.pin_sketch(uuid,jsonb)','execute')
  or has_function_privilege('anon','public.unpin_sketches(uuid,uuid[])','execute')
  or has_function_privilege('authenticated','ds_private.sketch(jsonb)','execute') then raise exception 'privileges';end if;
end $$;
rollback;
