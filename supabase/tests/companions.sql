begin;
insert into auth.users(id,email,email_confirmed_at)
select ('40000000-0000-0000-0000-0000000000a'||n)::uuid,'companion'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.companion',ds_private.bootstrap('40000000-0000-0000-0000-0000000000a1','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email='companion2@example.test';
insert into public.memberships select current_setting('test.companion')::uuid,id,'player' from auth.users where email='companion2@example.test';
-- The square n of the middle row, among those of a mask.
create function pg_temp.at(mask text,n int) returns int language sql as $$ select get_bit(decode(mask,'hex'),5*60+n) $$;
grant execute on function pg_temp.at to authenticated;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.companion')::uuid;
dm uuid:='40000000-0000-0000-0000-0000000000a1'; ada uuid:='40000000-0000-0000-0000-0000000000a2';
sa uuid:=gen_random_uuid(); sg uuid:=gen_random_uuid(); a uuid; g uuid; ogre uuid; mid uuid; night uuid; day uuid; gen int; board jsonb; fog jsonb;
sheet text:='{"formula":"manual-v1","fields":{"Nome":"%s","PF":"11","Velocità":"30","Unità di misura":"ft","Sensi":"%s"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":600,"h":100,"width":600,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[{"kind":"wall","a":{"x":300,"y":0},"b":{"x":300,"y":100},"width":0.1,"height":2}]}');
 night:=public.add_scene(cid,mid,'Notte',2);day:=public.add_scene(cid,mid,'Giorno',2);
 perform public.set_dark(cid,night,true);
 perform public.set_vision(cid,night,true,true);
 perform public.save_sheet(cid,sa,0,ada,format(sheet,'Ada','')::jsonb,'test');
 perform public.save_sheet(cid,sg,0,dm,format(sheet,'Guida','Scurovisione 10 ft')::jsonb,'test');
 a:=public.place_piece(cid,'Eroi',sa);g:=public.place_piece(cid,'Eroi',sg);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,1))[1];
 gen:=public.open_scene(cid,night,0);
 perform public.board_place(cid,gen,array[a],10,5);
 perform public.board_place(cid,gen,array[g],20,5);
 perform public.set_torch(cid,g,true);
 -- Until a master says so, it is hidden and sees nothing.
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'seen',20)<>0 or pg_temp.at(fog->>'seen',10)<>1 then raise exception 'of the group by itself';end if;
 begin perform public.set_companion(cid,a,true);raise exception 'of a player';exception when invalid_parameter_value then null;end;
 begin perform public.set_companion(cid,ogre,true);raise exception 'creature';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',ada::text,true);
 begin perform public.set_companion(cid,g,true);raise exception 'player';exception when insufficient_privilege then null;end;

 -- In the group: shown, its torch is for everybody and the group sees what it sees.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_companion(cid,g,true);
 board:=public.read_board(cid);fog:=board->'fog';
 if not (select (t->>'party')::boolean and (t->>'companion')::boolean and (t#>>'{position,shared}')::boolean from jsonb_array_elements(board->'tokens') t where t->>'id'=g::text)
  or (select t ? 'companion' from jsonb_array_elements(board->'tokens') t where t->>'id'=a::text) then raise exception 'token %',board->'tokens';end if;
 if pg_temp.at(fog->>'seen',27)<>1 or pg_temp.at(fog->>'seen',31)<>0 then raise exception 'group';end if;
 perform set_config('request.jwt.claim.sub',ada::text,true);
 board:=public.read_board(cid);fog:=board->'fog';
 if pg_temp.at(fog->>'seen',20)<>1 or board::text not like '%Guida%' then raise exception 'its torch';end if;
 if board::text like '%'||sg::text||'%' or board::text like '%companion%' then raise exception 'sheet told';end if;
 -- Its darkvision is not of the players.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_torch(cid,g,false);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',22)<>1 then raise exception 'darkvision';end if;
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',22)<>0 then raise exception 'eyes of another';end if;

 -- It walks, the group remembers, and it can forget.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_place(cid,gen,array[g],33,5);
 perform public.board_place(cid,gen,array[g],50,5);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'seen',50)<>1 or pg_temp.at(fog->>'seen',33)<>0 or pg_temp.at(fog->>'past',33)<>1 then raise exception 'walk';end if;
 perform public.set_dark(cid,night,false);perform public.set_dark(cid,night,true);
 if pg_temp.at(public.read_board(cid)#>>'{fog,past}',33)<>1 then raise exception 'day and night';end if;
 perform public.forget_seen(cid,g);
 perform public.set_dark(cid,night,false);perform public.set_dark(cid,night,true);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'past',33)<>0 or pg_temp.at(fog->>'past',10)<>1 or pg_temp.at(fog->>'past',50)<>1 then raise exception 'forget';end if;

 -- Hidden again it is like a hidden creature, until it is shown.
 perform public.set_torch(cid,g,true);
 perform public.board_place(cid,gen,array[g],20,5);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',g);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',20)<>0 then raise exception 'hidden';end if;
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',g);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',20)<>1 then raise exception 'shown';end if;

 -- Companions walk past each other. By day it uncovers the map for everybody.
 gen:=public.open_scene(cid,day,gen);
 perform public.board_place(cid,gen,array[a],10,5);
 perform public.board_place(cid,gen,array[g],45,5);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 board:=public.read_board(cid);
 if pg_temp.at(board#>>'{fog,seen}',45)<>1 or board::text not like '%Guida%' then raise exception 'day';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_place(cid,gen,array[g],11,5);
 if public.board_walk(cid,gen,a,'[[10,5],[11,5],[12,5]]')<>2 then raise exception 'in the way';end if;
 perform public.set_companion(cid,g,false);
 begin perform public.board_walk(cid,gen,a,'[[12,5],[11,5],[10,5]]');raise exception 'past a stranger';exception when sqlstate 'PT422' then null;end;

 -- Who leaves the campaign takes its own sight away, not that of the companions.
 perform public.set_companion(cid,g,true);
 gen:=public.open_scene(cid,night,gen);
 perform public.remove_member(cid,ada);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',20)<>1 then raise exception 'without players';end if;
end $$;
rollback;
