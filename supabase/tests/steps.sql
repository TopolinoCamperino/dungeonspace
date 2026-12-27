begin;
insert into auth.users(id,email,email_confirmed_at)
select ('37000000-0000-0000-0000-00000000000'||n)::uuid,'step'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.steps',ds_private.bootstrap('37000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('step2@example.test','step3@example.test');
insert into public.memberships select current_setting('test.steps')::uuid,id,'player' from auth.users where email in ('step2@example.test','step3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.steps')::uuid;
dm uuid:='37000000-0000-0000-0000-000000000001'; p uuid:='37000000-0000-0000-0000-000000000002';
other uuid:='37000000-0000-0000-0000-000000000003'; stranger uuid:='37000000-0000-0000-0000-000000000004';
lira uuid:=gen_random_uuid(); hero uuid; wolves uuid[]; ogre uuid; mid uuid; rid uuid:=gen_random_uuid(); cast_id uuid:=gen_random_uuid(); b jsonb; t jsonb; m record; sid uuid; s uuid; hp text;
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
 -- In a test everything is one transaction: each action starts its own step.
 perform set_config('ds.step','',true);
 perform public.group_pieces(cid,1,wolves,'move',1,2);
 b:=public.read_board(cid);
 if b#>>'{undo,what}'<>'move' or jsonb_array_length(b#>'{undo,pieces}')<>3 then raise exception 'walk %',b->'undo';end if;
 perform set_config('ds.step','',true);
 perform public.table_points(cid,null,hero,gen_random_uuid(),'damage',30);
 b:=public.read_board(cid);
 if b#>>'{undo,what}'<>'points' or b#>'{undo,pieces}'<>jsonb_build_array(hero) then raise exception 'points %',b->'undo';end if;
 -- Down with a condition: both return, and once more.
 s:=(b#>>'{undo,id}')::uuid;
 if not public.step_back(cid,s) then raise exception 'refused';end if;
 perform set_config('ds.still','',true);
 b:=public.read_board(cid);
 select x into t from jsonb_array_elements(b->'tokens') x where x->>'id'=hero::text;
 if t->>'hp'<>'30' or t->'conditions'<>'[]' or b#>>'{undo,what}'<>'move' or b#>>'{redo,id}'<>s::text then raise exception 'back % %',t,b->'undo';end if;
 begin perform public.step_back(cid,s);raise exception 'twice';exception when sqlstate 'PT409' then null;end;
 if not public.step_back(cid,s,true) then raise exception 'again refused';end if;
 perform set_config('ds.still','',true);
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->>'hp'<>'0' or t->'conditions'='[]' then raise exception 'again %',t;end if;
 perform public.step_back(cid,s);perform set_config('ds.still','',true);
 -- The walk, then a new action: what was undone is gone.
 s:=(public.read_board(cid)#>>'{undo,id}')::uuid;
 perform public.step_back(cid,s);perform set_config('ds.still','',true);
 b:=public.read_board(cid);
 if (select x#>>'{position,x}' from jsonb_array_elements(b->'tokens') x where x->>'id'=wolves[1]::text)<>'0' then raise exception 'not walked back';end if;
 perform set_config('ds.step','',true);
 perform public.board_condition(cid,ogre,'Prono',true);
 b:=public.read_board(cid);
 if b ? 'redo' or b#>>'{undo,what}'<>'condition' then raise exception 'redo stays %',b->'redo';end if;
 -- The sheet written meanwhile wins, and the step is let go.
 perform set_config('ds.step','',true);
 perform public.table_points(cid,null,hero,gen_random_uuid(),'damage',5);
 s:=(public.read_board(cid)#>>'{undo,id}')::uuid;
 perform public.save_sheet(cid,lira,(select x.revision from public.sheets(cid) x where x.sheet_id=lira),p,
  '{"formula":"manual-v1","fields":{"Nome":"Lira","PF":"12","PF massimi":"40"}}','livello');
 if public.step_back(cid,s) then raise exception 'overwrites the sheet';end if;
 if public.read_board(cid) ? 'undo' then raise exception 'step kept';end if;
 -- Damage given from the chat may be given again.
 perform set_config('ds.step','',true);
 perform public.area_roll(cid,cast_id,'Boato','6+0','Destrezza',14,true,wolves);
 perform public.area_apply(cid,null,dm,cast_id,jsonb_build_object(wolves[1],'full'));
 s:=(public.read_board(cid)#>>'{undo,id}')::uuid;
 if not public.step_back(cid,s) then raise exception 'roll refused';end if;
 perform set_config('ds.still','',true);
 if (select x.detail ? 'applied' from public.messages(cid) x where x.request=cast_id) then raise exception 'still applied';end if;
 -- In a fight: the order, the turn, the legendary actions, the end.
 sid:=public.schedule_session(cid,now(),'UTC','','');
 perform public.change_session(cid,sid,'planned','active');
 for n in 1..3 loop perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'initiative',wolves[n],20-n,gen_random_uuid());end loop;
 perform set_config('ds.step','',true);
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'start');
 if public.read_board(cid)#>>'{undo,what}'<>'start' then raise exception 'start';end if;
 perform set_config('ds.step','',true);
 perform public.set_turn(cid,sid,(public.read_board(cid)->>'version')::uuid,wolves[1],2);
 b:=public.read_board(cid);
 if (select jsonb_agg(x->'id') from jsonb_array_elements(b#>'{combat,order}') x)<>to_jsonb(array[wolves[2],wolves[3],wolves[1]])
  or b#>>'{combat,current}'<>wolves[1]::text or b#>>'{undo,what}'<>'order' then raise exception 'order %',b->'combat';end if;
 perform public.set_turn(cid,sid,(b->>'version')::uuid,wolves[1],0);
 begin perform public.set_turn(cid,sid,(public.read_board(cid)->>'version')::uuid,wolves[1],3);raise exception 'beyond';exception when invalid_parameter_value then null;end;
 begin perform public.set_turn(cid,sid,(public.read_board(cid)->>'version')::uuid,ogre,0);raise exception 'not in the order';exception when invalid_parameter_value then null;end;
 perform public.use_creature(cid,wolves[1],'Azioni leggendarie',2);
 perform set_config('ds.step','',true);
 perform public.end_turn(cid,sid,wolves[1],1);
 b:=public.read_board(cid);
 if b#>>'{undo,what}'<>'turn' then raise exception 'turn %',b->'undo';end if;
 perform public.step_back(cid,(b#>>'{undo,id}')::uuid);perform set_config('ds.still','',true);
 b:=public.read_board(cid);
 if b#>>'{combat,current}'<>wolves[1]::text or (select x#>>'{monster,used,Azioni leggendarie}' from jsonb_array_elements(b->'tokens') x where x->>'id'=wolves[1]::text)<>'2'
 then raise exception 'turn back %',b->'combat';end if;
 perform set_config('ds.step','',true);
 perform public.board_combat(cid,sid,(b->>'version')::uuid,'end');
 s:=(public.read_board(cid)#>>'{undo,id}')::uuid;
 perform public.change_session(cid,sid,'active','paused');
 begin perform public.step_back(cid,s);raise exception 'paused';exception when invalid_parameter_value then null;end;
 perform public.change_session(cid,sid,'paused','active');
 if not public.step_back(cid,s) then raise exception 'end refused';end if;
 perform set_config('ds.still','',true);
 if public.read_board(cid)#>>'{combat,round}'<>'1' then raise exception 'fight not back';end if;
 -- Players know nothing of it and touch nothing.
 foreach t in array array[to_jsonb(p),to_jsonb(stranger)] loop
  perform set_config('request.jwt.claim.sub',t#>>'{}',true);
  begin perform public.step_back(cid,s,true);raise exception 'player undoes';exception when insufficient_privilege then null;end;
  begin perform public.set_turn(cid,sid,gen_random_uuid(),hero,0);raise exception 'player orders';exception when insufficient_privilege then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.read_board(cid);
 if b ? 'undo' or b ? 'redo' then raise exception 'told to the player';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 -- A closed session and a deleted piece close the way back.
 perform public.change_session(cid,sid,'active','closed','Fine');
 if public.read_board(cid) ? 'undo' or public.read_board(cid) ? 'redo' then raise exception 'closed session';end if;
 perform set_config('ds.still','',true);perform set_config('ds.step','',true);
 perform public.group_points(cid,null,gen_random_uuid(),array[ogre],'damage',3);
 if not public.read_board(cid) ? 'undo' then raise exception 'nothing to undo';end if;
 perform public.remove_piece(cid,ogre);
 if public.read_board(cid) ? 'undo' then raise exception 'deleted piece';end if;
 if has_function_privilege('anon','public.step_back(uuid,uuid,boolean)','execute')
  or has_function_privilege('anon','public.set_turn(uuid,uuid,uuid,uuid,int)','execute')
  or has_function_privilege('authenticated','ds_private.forget(uuid)','execute')
  or has_table_privilege('authenticated','ds_private.steps','select') then raise exception 'privileges';end if;
end $$;
rollback;
