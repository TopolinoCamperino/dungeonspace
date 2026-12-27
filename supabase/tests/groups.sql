begin;
insert into auth.users(id,email,email_confirmed_at)
select ('36000000-0000-0000-0000-00000000000'||n)::uuid,'group'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.groups',ds_private.bootstrap('36000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('group2@example.test','group3@example.test');
insert into public.memberships select current_setting('test.groups')::uuid,id,'player' from auth.users where email in ('group2@example.test','group3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.groups')::uuid;
dm uuid:='36000000-0000-0000-0000-000000000001'; p uuid:='36000000-0000-0000-0000-000000000002';
other uuid:='36000000-0000-0000-0000-000000000003'; stranger uuid:='36000000-0000-0000-0000-000000000004';
lira uuid:=gen_random_uuid(); hero uuid; wolves uuid[]; ogre uuid; mid uuid; rid uuid:=gen_random_uuid(); cast_id uuid:=gen_random_uuid(); b jsonb; t jsonb; m record; total int;
safe text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.save_map(cid,'Sala','Originale','iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC',safe);
 perform public.save_plan(cid,mid,0,'{"step":8,"edges":[]}');
 perform public.publish_plan(cid,mid,1,0);
 perform public.save_sheet(cid,lira,0,p,'{"formula":"manual-v1","fields":{"Nome":"Lira","PF":"30","PF massimi":"30"}}','test');
 hero:=public.place_piece(cid,'Eroi',lira);
 wolves:=public.add_creatures(cid,'Lupo',3,'{"entry":"wolf"}',11);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',50,2))[1];
 perform public.share_board(cid,p,1,safe,array(select generate_series(0,63)));
 perform public.board_place(cid,1,array[hero],0,7);
 perform public.board_place(cid,1,array[ogre],6,0);
 for n in 1..3 loop perform public.board_place(cid,1,array[wolves[n]],n-1,0);end loop;
 -- The walk of a group: together, or not at all.
 perform public.group_pieces(cid,1,wolves,'move',1,2);
 b:=public.read_board(cid);
 select x->'position' into t from jsonb_array_elements(b->'tokens') x where x->>'id'=wolves[3]::text;
 if t->>'x'<>'3' or t->>'y'<>'2' then raise exception 'walk %',t;end if;
 begin perform public.group_pieces(cid,1,wolves,'move',5,0);raise exception 'outside';exception when sqlstate 'PT422' then null;end;
 begin perform public.group_pieces(cid,1,wolves,'move',3,-1);raise exception 'on the ogre';exception when sqlstate 'PT422' then null;end;
 begin perform public.group_pieces(cid,2,wolves,'move',0,0);raise exception 'scene';exception when sqlstate 'PT409' then null;end;
 begin perform public.group_pieces(cid,1,wolves,'jump');raise exception 'action';exception when invalid_parameter_value then null;end;
 if (select x->'position' from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=wolves[1]::text)->>'x'<>'1' then raise exception 'half moved';end if;
 perform public.group_pieces(cid,1,wolves[1:2],'show');
 -- Hit points and conditions.
 perform public.group_points(cid,null,rid,wolves,'damage',3);
 perform public.group_points(cid,null,rid,wolves,'damage',3);
 if exists(select from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'label' like 'Lupo%' and x->>'hp'<>'8') then raise exception 'points';end if;
 perform public.group_condition(cid,wolves,'Prono',true);
 if (select count(*) from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->'conditions' @> '[{"name":"Prono"}]')<>3 then raise exception 'conditions';end if;
 -- A player strikes who is in sight, a master also hidden pieces.
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin perform public.area_roll(cid,gen_random_uuid(),'Palla di fuoco','8d6','Destrezza',14,true,wolves);raise exception 'hidden target';exception when insufficient_privilege then null;end;
 begin perform public.area_roll(cid,gen_random_uuid(),'Palla di fuoco','8d6','Fortuna',14,true,wolves[1:1]);raise exception 'ability';exception when invalid_parameter_value then null;end;
 begin perform public.area_roll(cid,gen_random_uuid(),'Soffio','8d6','Destrezza',14,true,array[hero],null,wolves[1]);raise exception 'creature';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 t:=public.area_roll(cid,cast_id,'Boato','6+0','Destrezza',14,true,wolves||hero,'tuono');
 if public.area_roll(cid,cast_id,'Boato','6+0','Destrezza',14,true,wolves||hero,'tuono')<>t then raise exception 'repeated';end if;
 total:=(t->>'total')::int;
 perform public.area_saves(cid,dm,cast_id,jsonb_build_array(jsonb_build_object('id',wolves[1],'bonus',40),jsonb_build_object('id',wolves[2],'bonus',-20),jsonb_build_object('id',wolves[3],'bonus',-20)));
 begin perform public.area_saves(cid,dm,cast_id,jsonb_build_array(jsonb_build_object('id',ogre,'bonus',0)));raise exception 'not a target';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',p::text,true);
 select * into m from public.messages(cid) x where x.request=cast_id;
 if m.detail::text like '%'||wolves[3]||'%' then raise exception 'hidden piece told %',m.detail;end if;
 if m.detail#>array['area','saves',wolves[1]::text]<>'{"ok":true}' or m.detail#>array['area','saves',wolves[2]::text]<>'{"ok":false}' then raise exception 'saves %',m.detail;end if;
 begin perform public.area_saves(cid,dm,cast_id,jsonb_build_array(jsonb_build_object('id',wolves[1],'bonus',0)));raise exception 'save of others';exception when insufficient_privilege then null;end;
 begin perform public.area_apply(cid,null,dm,cast_id,jsonb_build_object(hero,'none'));raise exception 'player applies';exception when insufficient_privilege then null;end;
 perform public.area_saves(cid,dm,cast_id,jsonb_build_array(jsonb_build_object('id',hero,'bonus',3,'style','advantage')));
 select * into m from public.messages(cid) x where x.request=cast_id;
 t:=m.detail#>array['area','saves',hero::text];
 if t->>'total' is distinct from ((t->>'die')::int+3)::text then raise exception 'own save %',t;end if;
 -- Rolled once: a second request changes nothing.
 perform public.area_saves(cid,dm,cast_id,jsonb_build_array(jsonb_build_object('id',hero,'bonus',20)));
 if (select x.detail from public.messages(cid) x where x.request=cast_id)<>m.detail then raise exception 'rolled again';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.area_apply(cid,null,dm,cast_id,jsonb_build_object(wolves[1],'half',wolves[2],'full',wolves[3],'none',hero,'double'));
 perform public.area_apply(cid,null,dm,cast_id,jsonb_build_object(wolves[1],'full'));
 b:=public.read_board(cid);
 if (select jsonb_object_agg(x->>'label',x->>'hp') from jsonb_array_elements(b->'tokens') x where x->>'id'<>ogre::text)
  <>jsonb_build_object('Lupo 1','5','Lupo 2','2','Lupo 3','8','Lira','18') then raise exception 'damage %',b->'tokens';end if;
 perform public.group_pieces(cid,1,wolves,'remove');
 if (select count(*) from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->'position'<>'null')<>2 then raise exception 'removed';end if;
 foreach t in array array[to_jsonb(p),to_jsonb(stranger)] loop
  perform set_config('request.jwt.claim.sub',t#>>'{}',true);
  begin perform public.group_pieces(cid,1,array[hero],'move',1,0);raise exception 'moves';exception when insufficient_privilege then null;end;
  begin perform public.group_points(cid,null,gen_random_uuid(),array[hero],'heal',1);raise exception 'heals';exception when insufficient_privilege then null;end;
  begin perform public.group_condition(cid,array[hero],'Prono',true);raise exception 'marks';exception when insufficient_privilege then null;end;
 end loop;
 begin perform public.area_saves(cid,dm,cast_id,'[]');raise exception 'stranger saves';exception when insufficient_privilege then null;end;
 if exists(select from public.messages(cid)) then raise exception 'stranger reads';end if;
 if has_function_privilege('anon','public.group_points(uuid,uuid,uuid,uuid[],text,int)','execute')
  or has_function_privilege('anon','public.area_apply(uuid,uuid,uuid,uuid,jsonb)','execute')
  or has_function_privilege('anon','public.area_saves(uuid,uuid,uuid,jsonb)','execute')
  or has_function_privilege('authenticated','ds_private.area_seen(jsonb,jsonb)','execute') then raise exception 'privileges';end if;
end $$;
rollback;
