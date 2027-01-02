begin;
insert into auth.users(id,email,email_confirmed_at)
select ('38000000-0000-0000-0000-00000000000'||n)::uuid,'vision'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.vision',ds_private.bootstrap('38000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('vision2@example.test','vision3@example.test');
insert into public.memberships select current_setting('test.vision')::uuid,id,'player' from auth.users where email in ('vision2@example.test','vision3@example.test');
-- The square n of the middle row, among those of a mask.
create function pg_temp.at(mask text,n int) returns int language sql as $$ select get_bit(decode(mask,'hex'),5*60+n) $$;
grant execute on function pg_temp.at to authenticated;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.vision')::uuid;
dm uuid:='38000000-0000-0000-0000-000000000001'; ada uuid:='38000000-0000-0000-0000-000000000002'; ugo uuid:='38000000-0000-0000-0000-000000000003';
sa uuid:=gen_random_uuid(); su uuid:=gen_random_uuid(); a uuid; u uuid; ogre uuid; mid uuid; sid uuid; gen int; fog jsonb; board jsonb;
sheet text:='{"formula":"manual-v1","fields":{"Nome":"%s","PF":"11","Velocità":"30","Unità di misura":"ft"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":600,"h":100,"width":600,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 -- A lamp at 45, bright for 2 squares and dim for 4.
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[{"kind":"light","a":{"x":455,"y":55},"b":{"x":475,"y":55},"width":0.1,"height":2}]}');
 sid:=public.add_scene(cid,mid,'Corridoio',2);
 perform public.set_dark(cid,sid,true);
 if public.read_scene(cid,sid) @> '{"own":false,"recall":false}' is not true then raise exception 'choices by themselves';end if;
 perform public.save_sheet(cid,sa,0,ada,format(sheet,'Ada')::jsonb,'test');
 perform public.save_sheet(cid,su,0,ugo,format(sheet,'Ugo')::jsonb,'test');
 a:=public.place_piece(cid,'Eroi',sa);u:=public.place_piece(cid,'Eroi',su);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,1))[1];
 gen:=public.open_scene(cid,sid,0);
 perform public.set_sight(cid,gen,24);
 perform public.board_place(cid,gen,array[a],20,5);
 perform public.board_place(cid,gen,array[u],30,5);
 perform public.board_place(cid,gen,array[ogre],15,5);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',ogre);
 perform public.set_torch(cid,a,true);
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'seen',20)<>1 or pg_temp.at(fog->>'seen',45)<>1 or fog ? 'past' then raise exception 'torch for all';end if;
 begin perform public.set_vision(cid,sid,true);raise exception 'player choice';exception when insufficient_privilege then null;end;

 -- Each with its own torch: Ugo loses the light of Ada, not that of the map.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_vision(cid,sid,true);
 if public.read_scene(cid,sid) @> '{"own":true,"recall":false}' is not true or public.read_board(cid)->'fog' @> '{"own":true,"recall":false}' is not true then raise exception 'own saved';end if;
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 board:=public.read_board(cid);fog:=board->'fog';
 if pg_temp.at(fog->>'seen',20)<>0 or pg_temp.at(fog->>'seen',45)<>1 or pg_temp.at(fog->>'seen',30)<>1 or board::text like '%Ada%' then raise exception 'light of another';end if;
 perform set_config('request.jwt.claim.sub',ada::text,true);
 board:=public.read_board(cid);fog:=board->'fog';
 if pg_temp.at(fog->>'seen',20)<>1 or pg_temp.at(fog->>'seen',27)<>1 or board::text not like '%Ogre%' then raise exception 'own light';end if;
 -- The torch of who nobody plays is a light like the others.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_torch(cid,ogre,true);
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',15)<>1 then raise exception 'torch of a creature';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_torch(cid,ogre,false);

 -- What was seen stays, without who is there. Each player has its own memory.
 perform public.set_vision(cid,sid,null,true);
 if public.read_scene(cid,sid) @> '{"own":true,"recall":true}' is not true then raise exception 'recall saved';end if;
 perform public.board_place(cid,gen,array[a],35,5);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 board:=public.read_board(cid);fog:=board->'fog';
 if pg_temp.at(fog->>'seen',15)<>0 or pg_temp.at(fog->>'past',15)<>1 or pg_temp.at(fog->>'past',35)<>1 or pg_temp.at(fog->>'past',5)<>0
  or board::text like '%Ogre%' then raise exception 'memory';end if;
 if public.seen_tiles(cid,mid)->>'tiles'<>fog->>'past' then raise exception 'bucket';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'past',15)<>1 or pg_temp.at(fog#>>array['pasts',ada::text],15)<>1 or pg_temp.at(fog->>'seen',15)<>0 then raise exception 'memory of the master';end if;

 -- By day it stays discovered, and at night it is remembered again.
 perform public.set_dark(cid,sid,false);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.at(public.read_board(cid)#>>'{fog,seen}',15)<>1 then raise exception 'day';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_dark(cid,sid,true);
 -- The same choice again forgets nothing.
 perform public.set_dark(cid,sid,true);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'seen',15)<>0 or pg_temp.at(fog->>'past',15)<>1 then raise exception 'night again';end if;

 -- What the master covers is forgotten.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.reveal(cid,gen,ada,array[5*60+15],false);
 perform public.reveal(cid,gen,ada,array[5*60+2],true);
 perform public.reveal(cid,gen,ada,array[5*60+2],false);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 fog:=public.read_board(cid)->'fog';
 if pg_temp.at(fog->>'past',15)<>0 or pg_temp.at(fog->>'past',2)<>0 or pg_temp.at(fog->>'past',16)<>1 then raise exception 'covered';end if;
 -- Without the choice only what is seen now is told.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_vision(cid,sid,null,false);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 fog:=public.read_board(cid)->'fog';
 if fog ? 'past' or public.seen_tiles(cid,mid)->>'tiles'<>fog->>'seen' then raise exception 'forgotten';end if;
end $$;
rollback;
