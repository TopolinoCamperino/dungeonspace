begin;
insert into auth.users(id,email,email_confirmed_at)
select ('37000000-0000-0000-0000-00000000000'||n)::uuid,'layer'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.layers',ds_private.bootstrap('37000000-0000-0000-0000-000000000001','Test')::text,true);
select set_config('test.elsewhere',ds_private.bootstrap('37000000-0000-0000-0000-000000000004','Altrove')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('layer2@example.test','layer3@example.test');
insert into public.memberships select current_setting('test.layers')::uuid,id,'player' from auth.users where email in ('layer2@example.test','layer3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.layers')::uuid; elsewhere uuid:=current_setting('test.elsewhere')::uuid;
dm uuid:='37000000-0000-0000-0000-000000000001'; near uuid:='37000000-0000-0000-0000-000000000002';
blind uuid:='37000000-0000-0000-0000-000000000003'; stranger uuid:='37000000-0000-0000-0000-000000000004';
mid uuid; floor_id uuid; note uuid; roof uuid; secret uuid; open_mark uuid; b jsonb; who uuid; bad text;
dot text:='data:image/webp;base64,AAAA'; circle jsonb:='{"shape":"Raggio","length":4,"from":{"x":3.5,"y":2}}';
original text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC';
safe text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 begin perform public.add_prop(cid,1,'map',0,0,1,1,'Nota');raise exception 'no map';exception when sqlstate 'PT409' then null;end;
 mid:=public.save_map(cid,'Sala','Originale',original,safe);
 perform public.save_plan(cid,mid,0,'{"step":8,"edges":[]}');
 perform public.publish_plan(cid,mid,1,0);
 perform public.share_board(cid,near,1,safe,array(select generate_series(0,63)));
 floor_id:=public.add_prop(cid,1,'map',1,1,2,2,'Tappeto',dot);
 roof:=public.add_prop(cid,1,'over',3.5,0,2,1,' Tetto ',dot);
 note:=public.add_prop(cid,1,'master',2,2,3,1,'Trappola: CD 15');
 secret:=public.pin_on_layer(cid,circle,'master');
 open_mark:=public.pin_on_layer(cid,circle,'map');
 b:=public.read_board(cid);
 if jsonb_array_length(b->'props')<>3 or jsonb_array_length(b->'marks')<>2 then raise exception 'master %',b;end if;
 -- Found by name: two contents of the same millisecond have no order.
 if not b->'props' @> '[{"body":"Tetto","image":true},{"body":"Trappola: CD 15","image":false}]' or b::text like '%base64%' then raise exception 'shape %',b->'props';end if;
 -- A player receives neither the layer of the masters nor its pictures.
 perform set_config('request.jwt.claim.sub',near::text,true);
 b:=public.read_board(cid);
 if jsonb_array_length(b->'props')<>2 or b::text like '%Trappola%' or jsonb_array_length(b->'marks')<>1
  or b->'marks'->0->>'id'<>open_mark::text then raise exception 'player %',b;end if;
 if public.prop_picture(cid,floor_id)<>dot or public.prop_picture(cid,note) is not null then raise exception 'pictures';end if;
 begin perform public.add_prop(cid,1,'map',0,0,1,1,'Io');raise exception 'player adds';exception when insufficient_privilege then null;end;
 begin perform public.edit_prop(cid,floor_id,x=>4);raise exception 'player moves';exception when insufficient_privilege then null;end;
 begin perform public.drop_prop(cid,floor_id);raise exception 'player drops';exception when insufficient_privilege then null;end;
 begin perform public.pin_on_layer(cid,circle,'master');raise exception 'player hides';exception when insufficient_privilege then null;end;
 begin perform public.move_sketches(cid,array[open_mark],'master');raise exception 'player moves drawing';exception when insufficient_privilege then null;end;
 -- Who has discovered nothing receives nothing, not even by asking.
 perform set_config('request.jwt.claim.sub',blind::text,true);
 if public.prop_picture(cid,floor_id) is not null then raise exception 'undiscovered';end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if public.prop_picture(cid,floor_id) is not null then raise exception 'stranger looks';end if;
 begin perform public.add_prop(cid,1,'map',0,0,1,1,'Io');raise exception 'stranger adds';exception when insufficient_privilege then null;end;
 -- The master of another campaign has no hold on these.
 begin perform public.edit_prop(elsewhere,floor_id,x=>4);raise exception 'other campaign';exception when sqlstate 'PT409' then null;end;
 perform public.drop_prop(elsewhere,floor_id);
 perform public.move_sketches(elsewhere,array[secret],'pieces');
 -- Changing layer hides and shows.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.edit_prop(cid,floor_id,layer=>'master');
 perform public.edit_prop(cid,note,layer=>'map',body=>'Benvenuti',x=>0.5);
 perform public.move_sketches(cid,array[secret],'pieces');
 perform set_config('request.jwt.claim.sub',near::text,true);
 b:=public.read_board(cid);
 if b::text like '%Tappeto%' or b::text not like '%Benvenuti%' or jsonb_array_length(b->'marks')<>2 or public.prop_picture(cid,floor_id) is not null
 then raise exception 'moved %',b;end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 foreach bad in array array['data:image/svg+xml;base64,AAAA','https://example.test/a.png','data:image/png;base64,"><script>'] loop
  begin perform public.add_prop(cid,1,'map',0,0,1,1,'x',bad);raise exception 'accepted %',bad;exception when invalid_parameter_value then null;end;
 end loop;
 begin perform public.add_prop(cid,1,'pieces',0,0,1,1,'x');raise exception 'layer';exception when invalid_parameter_value then null;end;
 begin perform public.add_prop(cid,1,'map',0,0,1,1,'  ');raise exception 'empty';exception when invalid_parameter_value then null;end;
 begin perform public.edit_prop(cid,note,w=>900);raise exception 'huge';exception when invalid_parameter_value then null;end;
 begin perform public.pin_on_layer(cid,circle,'cielo');raise exception 'sky';exception when invalid_parameter_value then null;end;
 -- Contents stay with their scene.
 perform public.open_scene(cid,public.add_scene(cid,mid,'Cripta',1),1);
 if public.read_board(cid)->'props'<>'[]' then raise exception 'other scene';end if;
 perform public.open_scene(cid,(select s.id from public.scenes(cid) s where s.title='Sala'),2);
 perform public.drop_prop(cid,roof);
 if jsonb_array_length(public.read_board(cid)->'props')<>2 then raise exception 'scene again';end if;
 if has_function_privilege('anon','public.prop_picture(uuid,uuid)','execute') or has_function_privilege('anon','public.drop_prop(uuid,uuid)','execute')
  or has_function_privilege('authenticated','ds_private.seen_props(uuid)','execute') or has_table_privilege('authenticated','ds_private.props','select')
 then raise exception 'privileges';end if;
end $$;
rollback;
