begin;
insert into auth.users(id,email,email_confirmed_at)
select ('32000000-0000-0000-0000-00000000000'||n)::uuid,'tactic'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.tactic',ds_private.bootstrap('32000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('tactic2@example.test','tactic3@example.test');
insert into public.memberships select current_setting('test.tactic')::uuid,id,'player' from auth.users where email in ('tactic2@example.test','tactic3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.tactic')::uuid;
dm uuid:='32000000-0000-0000-0000-000000000001'; p uuid:='32000000-0000-0000-0000-000000000002';
other uuid:='32000000-0000-0000-0000-000000000003'; stranger uuid:='32000000-0000-0000-0000-000000000004';
lira uuid:=gen_random_uuid(); borin uuid:=gen_random_uuid(); hero uuid; friend uuid; wolves uuid[]; ogre uuid; late uuid;
mid uuid; sid uuid; rid uuid:=gen_random_uuid(); r jsonb; b jsonb; t jsonb; n int; spare uuid; msg record;
original text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC';
safe text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.save_map(cid,'Sala','Originale',original,safe);
 -- 8 x 8 cells. A wall closes the right side of the first column from row 0 to 2.
 perform public.save_plan(cid,mid,0,'{"step":8,"edges":[{"kind":"wall","a":{"x":8,"y":0},"b":{"x":8,"y":16},"width":0.1,"height":2}]}');
 perform public.publish_plan(cid,mid,1,0);
 perform public.save_sheet(cid,lira,0,p,'{"formula":"manual-v1","fields":{"Nome":"Lira","PF":"11","PF massimi":"11","CA":"15","Destrezza":"16","Velocità":"30","Unità di misura":"ft","Oro":"3","Equipaggiamento":"Corda"}}','test');
 perform public.save_sheet(cid,borin,0,other,'{"formula":"manual-v1","fields":{"Nome":"Borin","PF":"12","PF massimi":"12","Velocità":"9"}}','test');
 hero:=public.place_piece(cid,'Eroi',lira); friend:=public.place_piece(cid,'Eroi',borin);
 wolves:=public.add_creatures(cid,'Lupo',2,'{"entry":"wolf","ac":13,"init":2,"speed":40}',11);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre","ac":11,"init":-1,"speed":40}',68,2))[1];
 begin perform public.add_creatures(cid,'X',1,'{"art":"../secret"}',5);raise exception 'art';exception when invalid_parameter_value then null;end;
 perform public.share_board(cid,p,1,safe,array(select generate_series(0,63)));
 perform public.share_board(cid,other,1,safe,array[0,1,2,3]);
 b:=public.read_board(cid);
 if jsonb_array_length(b->'tokens')<>5 or b::text not like '%Lupo 1%' or b::text not like '%Lupo 2%' then raise exception 'creatures';end if;
 late:=(public.add_creatures(cid,'Lupo',1,'{"entry":"wolf"}',11))[1];
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=late::text;
 if t->>'label'<>'Lupo 3' then raise exception 'numbering %',t;end if;
 perform public.board_place(cid,1,array[hero,friend],0,0);
 if (select count(distinct x->>'position') from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->'position'<>'null')<>2 then raise exception 'group';end if;
 perform public.board_place(cid,1,array[friend],4,0);
 perform public.board_place(cid,1,array[ogre],4,4);
 perform public.board_place(cid,1,array[wolves[1]],4,4);
 b:=public.read_board(cid);
 select x into t from jsonb_array_elements(b->'tokens') x where x->>'id'=wolves[1]::text;
 if t->'position'->>'x' in ('4','5') and t->'position'->>'y' in ('4','5') then raise exception 'overlap %',t;end if;
 if (t#>>'{position,shared}')::boolean then raise exception 'creature shown';end if;
 -- Walks.
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.read_board(cid);
 if b::text like '%Lupo%' or b::text like '%Ogre%' then raise exception 'hidden creature';end if;
 select x into t from jsonb_array_elements(b->'tokens') x where x->>'id'=hero::text;
 if (t->>'speed')<>'30' or t->>'state'<>'fine' or not (t->>'mine')::boolean then raise exception 'own %',t;end if;
 select x into t from jsonb_array_elements(b->'tokens') x where x->>'id'=friend::text;
 if t ? 'ac' or t->>'hp' is not null then raise exception 'companion';end if;
 begin perform public.board_walk(cid,1,hero,'[[0,0],[1,0]]');raise exception 'wall';exception when sqlstate 'PT422' then null;end;
 begin perform public.board_walk(cid,1,hero,'[[0,0],[0,2]]');raise exception 'jump';exception when invalid_parameter_value then null;end;
 begin perform public.board_walk(cid,1,hero,'[[1,1],[2,1]]');raise exception 'elsewhere';exception when sqlstate 'PT409' then null;end;
 begin perform public.board_walk(cid,1,friend,'[[4,0],[5,0]]');raise exception 'companion moved';exception when insufficient_privilege then null;end;
 begin perform public.board_place(cid,1,array[hero],3,3);raise exception 'placed';exception when insufficient_privilege then null;end;
 -- The corner of the wall also stops a diagonal.
 if public.board_walk(cid,1,hero,'[[0,0],[0,1],[1,2]]')<>1 then raise exception 'corner';end if;
 if public.board_walk(cid,1,hero,'[[0,1],[0,2],[1,3],[2,2]]')<>3 then raise exception 'diagonal';end if;
 -- The ogre is in the way: the walk stops before it.
 if public.board_walk(cid,1,hero,'[[2,2],[3,3],[4,4],[5,5]]')<>1 then raise exception 'foe';end if;
 perform set_config('request.jwt.claim.sub',other::text,true);
 begin perform public.board_walk(cid,1,friend,'[[4,0],[4,1]]');raise exception 'dark';exception when sqlstate 'PT422' then null;end;
 -- Fight.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 sid:=public.schedule_session(cid,now(),'UTC','','');
 perform public.change_session(cid,sid,'planned','active');
 perform public.board_place(cid,1,array[wolves[2]],7,7);
 perform public.roll_initiative(cid,sid,gen_random_uuid(),wolves);
 b:=public.read_board(cid);
 if b#>'{combat,order,0,score}'<>b#>'{combat,order,1,score}' then raise exception 'kin';end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 if exists(select from public.messages(cid)) then raise exception 'secret initiative';end if;
 perform public.roll_initiative(cid,sid,rid,array[hero]);
 perform public.roll_initiative(cid,sid,rid,array[hero]);
 select * into msg from public.messages(cid) limit 1;
 if (msg.result->>'total')::int<>(msg.result->>'natural')::int+3 or msg.detail->>'who'<>'Lira' then raise exception 'initiative %',msg;end if;
 begin perform public.roll_initiative(cid,sid,gen_random_uuid(),array[friend]);raise exception 'other initiative';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'initiative',hero,30,gen_random_uuid());
 perform public.board_combat(cid,sid,(public.read_board(cid)->>'version')::uuid,'start');
 if public.read_board(cid)#>>'{combat,current}'<>hero::text then raise exception 'start';end if;
 perform public.board_condition(cid,hero,'Avvelenato',true,null,1);
 perform public.board_condition(cid,hero,'Prono',true);
 perform set_config('request.jwt.claim.sub',p::text,true);
 perform public.board_walk(cid,1,hero,'[[3,3],[2,3],[1,3]]');
 if public.read_board(cid)#>>'{combat,moved}'<>'2' then raise exception 'moved';end if;
 perform public.end_turn(cid,sid,hero,1);
 begin perform public.end_turn(cid,sid,hero,1);raise exception 'twice';exception when sqlstate 'PT409' then null;end;
 begin perform public.board_walk(cid,1,hero,'[[1,3],[2,3]]');raise exception 'out of turn';exception when insufficient_privilege then null;end;
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->'conditions'<>'[{"name":"Prono"}]' then raise exception 'conditions %',t;end if;
 -- Late arrival, defeated creatures, leaving, tie order.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.roll_initiative(cid,sid,gen_random_uuid(),array[ogre]);
 b:=public.read_board(cid);
 if jsonb_array_length(b#>'{combat,order}')<>4 or b#>>'{combat,current}' not in (wolves[1]::text,wolves[2]::text) then raise exception 'late %',b->'combat';end if;
 begin perform public.roll_initiative(cid,sid,gen_random_uuid(),array[ogre]);raise exception 'again';exception when sqlstate 'PT409' then null;end;
 begin perform public.remove_piece(cid,ogre);raise exception 'removed while fighting';exception when sqlstate 'PT409' then null;end;
 perform public.board_combat(cid,sid,(b->>'version')::uuid,'leave',ogre);
 perform public.remove_piece(cid,ogre);
 perform public.table_points(cid,sid,wolves[1],gen_random_uuid(),'damage',50);
 perform public.table_points(cid,sid,wolves[2],gen_random_uuid(),'damage',6);
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=wolves[2]::text;
 if t->>'hp'<>'5' or t->>'state'<>'bloodied' then raise exception 'creature damage %',t;end if;
 b:=public.read_board(cid);
 perform public.end_turn(cid,sid,(b#>>'{combat,current}')::uuid,1);
 b:=public.read_board(cid);
 if b#>>'{combat,current}'=wolves[1]::text then raise exception 'defeated acts';end if;
 perform public.board_combat(cid,sid,(b->>'version')::uuid,'up',wolves[2]);
 if b#>>'{combat,current}' is distinct from public.read_board(cid)#>>'{combat,current}' then raise exception 'order changes the turn';end if;
 -- Rolls.
 b:=public.read_board(cid);
 if not (select (x#>>'{position,shared}')::boolean from jsonb_array_elements(b->'tokens') x where x->>'id'=wolves[2]::text) then
  perform public.board_action(cid,(b->>'version')::uuid,'share',wolves[2]);end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin perform public.table_roll(cid,gen_random_uuid(),'Arco','1d20+5','normal',false,'attack',hero,wolves[1]);raise exception 'hidden target';exception when insufficient_privilege then null;end;
 begin perform public.table_roll(cid,gen_random_uuid(),'Arco','1d20+5','normal',false,'attack',friend,null);raise exception 'other piece';exception when insufficient_privilege then null;end;
 for i in 1..60 loop
  spare:=gen_random_uuid();
  r:=public.table_roll(cid,spare,'Arco','1d20+5','normal',false,'attack',hero,wolves[2],null,'2d6+1d4+3','perforanti');
  if r::text like '%"ac"%' or r#>>'{detail,aim}'<>'Lupo 2' then raise exception 'armour told %',r;end if;
  if r->>'natural'='20' then
   if r#>>'{detail,outcome}'<>'crit' or jsonb_array_length(r#>'{detail,damage,dice}')<>6 then raise exception 'crit %',r;end if;
  elsif r->>'natural'='1' or (r->>'total')::int<13 then
   if r#>>'{detail,outcome}'<>'miss' or r->'detail' ? 'damage' then raise exception 'miss %',r;end if;
  elsif r#>>'{detail,outcome}'<>'hit' or jsonb_array_length(r#>'{detail,damage,dice}')<>3
   or (r#>>'{detail,damage,total}')::int not between 6 and 19 then raise exception 'hit %',r;end if;
 end loop;
 if public.table_roll(cid,spare,'Arco','1d20+5','normal',false,'attack',hero,wolves[2],null,'2d6+1d4+3','perforanti')<>r then raise exception 'idempotence';end if;
 r:=public.table_roll(cid,gen_random_uuid(),'Percezione','1d20-1','advantage',true,'check',hero,null,10);
 if (r->>'natural')::int<>greatest((r#>>'{dice,0}')::int,(r#>>'{dice,1}')::int) or r#>>'{detail,outcome}'<>(array['failure','success'])[1+((r->>'total')::int>=10)::int] then raise exception 'advantage %',r;end if;
 begin perform public.table_roll(cid,gen_random_uuid(),'Troppi','99d6+99d6');raise exception 'too many';exception when invalid_parameter_value then null;end;
 begin perform public.table_roll(cid,gen_random_uuid(),'Male','1d7');raise exception 'd7';exception when invalid_parameter_value then null;end;
 rid:=gen_random_uuid();
 r:=public.table_roll(cid,rid,'Fiamme','2d6','normal',false,'damage',hero);
 begin perform public.apply_roll(cid,sid,p,rid,wolves[2]);raise exception 'player applies';exception when insufficient_privilege then null;end;
 begin perform public.table_points(cid,sid,wolves[2],gen_random_uuid(),'damage',1);raise exception 'player damages';exception when insufficient_privilege then null;end;
 -- Own hit points, concentration and death.
 perform public.board_condition(cid,hero,'Concentrazione',true,'Benedizione');
 perform public.table_points(cid,sid,hero,gen_random_uuid(),'temp',4);
 perform public.table_points(cid,sid,hero,gen_random_uuid(),'damage',6);
 if not exists(select from public.messages(cid) m where m.detail->>'kind'='concentration' and m.detail->>'dc'='10') then raise exception 'concentration';end if;
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->>'hp'<>'9' or t->>'temp'<>'0' then raise exception 'temporary %',t;end if;
 begin perform public.death_save(cid,gen_random_uuid(),hero);raise exception 'alive';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 n:=public.apply_roll(cid,sid,p,rid,wolves[2],'half');
 if n<>(r->>'total')::int/2 then raise exception 'half';end if;
 begin perform public.apply_roll(cid,sid,p,rid,wolves[2]);raise exception 'applied twice';exception when sqlstate 'PT409' then null;end;
 perform public.table_points(cid,sid,hero,gen_random_uuid(),'damage',9);
 select x into t from jsonb_array_elements(public.read_board(cid)->'tokens') x where x->>'id'=hero::text;
 if t->>'state'<>'down' or t->'conditions'<>'[{"name":"Prono"}, {"name":"Privo di sensi"}]' then raise exception 'down %',t;end if;
 perform public.table_points(cid,sid,hero,gen_random_uuid(),'damage',1);
 if (select data#>>'{fields,Fallimenti contro morte}' from public.sheets(cid) where sheet_id=lira)<>'1' then raise exception 'failed save';end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 r:=public.death_save(cid,gen_random_uuid(),hero);
 if r->>'outcome' is null then raise exception 'death save';end if;
 if r->>'outcome'<>'awake' then
  perform set_config('request.jwt.claim.sub',dm::text,true);
  perform public.table_points(cid,sid,hero,gen_random_uuid(),'heal',5);
 end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 if (select data#>>'{fields,Fallimenti contro morte}' from public.sheets(cid) where sheet_id=lira)<>'0' then raise exception 'reset saves';end if;
 -- Loot.
 perform public.add_loot(cid,gen_random_uuid(),'Oro',7,true);
 perform public.add_loot(cid,gen_random_uuid(),'Pozione',3,false,'Cura 2d4+2');
 begin perform public.add_loot(cid,gen_random_uuid(),'Gemme',7,true);raise exception 'coin';exception when check_violation then null;end;
 perform public.split_coins(cid);
 perform set_config('request.jwt.claim.sub',p::text,true);
 if (select quantity from public.loot(cid) where coin)<>1 then raise exception 'rest of the coins';end if;
 begin perform public.add_loot(cid,gen_random_uuid(),'Oro',7,true);raise exception 'player loot';exception when insufficient_privilege then null;end;
 select l.id into spare from public.loot(cid) l where not l.coin;
 begin perform public.take_loot(cid,spare,borin,1);raise exception 'other sheet';exception when insufficient_privilege then null;end;
 perform public.take_loot(cid,spare,lira,2);
 begin perform public.take_loot(cid,spare,lira,2);raise exception 'more than there is';exception when sqlstate 'PT409' then null;end;
 select data->'fields' into t from public.sheets(cid) where sheet_id=lira;
 if t->>'Oro'<>'6' or t->>'Equipaggiamento'<>E'Corda\nPozione × 2 · Cura 2d4+2' then raise exception 'taken %',t;end if;
 -- Names.
 perform public.set_name('  Mara   Rossi ');
 begin perform public.set_name('a@b.it');raise exception 'address';exception when invalid_parameter_value then null;end;
 if (select name from public.table_people(cid) x where x.id=p)<>'Mara Rossi' or not (select online from public.table_people(cid) x where x.id=p)
  or (select online from public.table_people(cid) x where x.id=other) then raise exception 'people';end if;
 perform set_config('request.jwt.claim.sub',other::text,true);
 set local role authenticated;
 if not exists(select from public.profiles where id=p and display_name='Mara Rossi') then raise exception 'companion name';end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if exists(select from public.profiles where id=p) then raise exception 'name outside';end if;
 reset role;
 perform set_config('request.jwt.claim.sub',p::text,true);
 perform public.board_ping(cid,1,1);
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 begin perform public.table_people(cid);raise exception 'people outside';exception when insufficient_privilege then null;end;
 begin perform public.board_ping(cid,1,1);raise exception 'ping outside';exception when insufficient_privilege then null;end;
 begin perform public.table_roll(cid,gen_random_uuid(),'x','1d6');raise exception 'roll outside';exception when insufficient_privilege then null;end;
 if exists(select from public.loot(cid)) or exists(select from public.messages(cid)) then raise exception 'reads outside';end if;
 begin perform public.board_condition(cid,hero,'Prono',true);raise exception 'condition outside';exception when insufficient_privilege then null;end;
end $$;
rollback;
