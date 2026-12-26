begin;
insert into auth.users(id,email,email_confirmed_at)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid,'fog'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.fog',ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('fog2@example.test','fog3@example.test');
insert into public.memberships select current_setting('test.fog')::uuid,id,'player' from auth.users where email in ('fog2@example.test','fog3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.fog')::uuid;
dm uuid:='35000000-0000-0000-0000-000000000001'; p uuid:='35000000-0000-0000-0000-000000000002';
other uuid:='35000000-0000-0000-0000-000000000003'; stranger uuid:='35000000-0000-0000-0000-000000000004';
lira uuid:=gen_random_uuid(); hero uuid; ogre uuid; mid uuid; second uuid; sid uuid; next uuid; b jsonb; mine text; gen int;
lamp text:='{"formula":"manual-v1","fields":{"Nome":"Lira","PF":"11","Velocità":"30","Unità di misura":"ft"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":400,"h":100,"width":400,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 -- 40 x 10 squares. A wall at 10 with a closed door in the middle, a secret door at 20.
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[
  {"kind":"wall","a":{"x":100,"y":0},"b":{"x":100,"y":40},"width":0.1,"height":2},
  {"kind":"door","a":{"x":100,"y":40},"b":{"x":100,"y":60},"width":0.1,"height":2},
  {"kind":"wall","a":{"x":100,"y":60},"b":{"x":100,"y":100},"width":0.1,"height":2},
  {"kind":"secret","a":{"x":200,"y":0},"b":{"x":200,"y":100},"width":0.1,"height":2}]}');
 sid:=public.add_scene(cid,mid,'Corridoio',2);
 gen:=public.open_scene(cid,sid,0);
 perform public.save_sheet(cid,lira,0,p,lamp::jsonb,'test');
 hero:=public.place_piece(cid,'Eroi',lira);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,2))[1];
 b:=public.read_board(cid)->'fog';
 if (b->>'unit')::int<>1 or (b->>'cols')::int<>40 or (b->>'rows')::int<>10 or (b->>'ready')::boolean or b->>'seen' is not null or (b->>'sight')::int<>12
 then raise exception 'ground %',b;end if;
 begin perform public.tiles_ready(gen_random_uuid(),mid,gen_random_uuid());raise exception 'other campaign';exception when insufficient_privilege then null;end;
 perform public.tiles_ready(cid,mid,(b->>'key')::uuid);
 if not (public.read_board(cid)#>>'{fog,ready}')::boolean then raise exception 'ready';end if;
 -- Before anything is discovered a player waits.
 perform set_config('request.jwt.claim.sub',p::text,true);
 if public.read_board(cid) is not null or public.seen_tiles(cid,mid) is not null then raise exception 'early';end if;
 begin perform public.reveal(cid,gen,null,null,true);raise exception 'player reveals';exception when insufficient_privilege then null;end;
 begin perform public.set_sight(cid,gen,24);raise exception 'player sight';exception when insufficient_privilege then null;end;
 begin perform public.tiles_ready(cid,mid,gen_random_uuid());raise exception 'player tiles';exception when insufficient_privilege then null;end;
 if exists(select from public.cast_of(cid)) then raise exception 'cast';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_place(cid,gen,array[hero],5,5);
 perform public.board_place(cid,gen,array[ogre],13,4);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',ogre);
 -- The character sees its room, and nothing past the closed door.
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.read_board(cid); mine:=b#>>'{fog,seen}';
 if get_bit(decode(mine,'hex'),5*40+5)<>1 or get_bit(decode(mine,'hex'),0)<>1 or get_bit(decode(mine,'hex'),5*40+11)<>0 then raise exception 'sight';end if;
 if b::text like '%Ogre%' or b->>'png' is not null or b ? 'library' or b->'fog' ? 'each' then raise exception 'leak %',b;end if;
 if jsonb_array_length(b->'edges')<>3 or b->'opened'<>'[]' then raise exception 'walls %',b->'edges';end if;
 if public.seen_tiles(cid,mid)<>jsonb_build_object('key',b->'fog'->'key','tiles',mine) then raise exception 'bucket';end if;
 begin perform public.board_walk(cid,gen,hero,'[[5,5],[6,5],[7,5],[8,5],[9,5],[10,5]]');exception when sqlstate 'PT422' then null;end;
 -- Opening the door shows what is behind, up to the secret door.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'door',null,null,null,1);
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.read_board(cid);
 if b::text not like '%Ogre%' or b->'opened'<>'[1]' then raise exception 'door %',b;end if;
 if get_bit(decode(b#>>'{fog,seen}','hex'),5*40+22)<>0 or b::text like '%secret%' then raise exception 'secret';end if;
 -- The companion shares the discovery. A master can hide it from one player only.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.reveal(cid,gen,other,null,false);
 perform public.reveal(cid,gen,other,array[0,1],true);
 perform public.reveal(cid,gen,null,array[39],true);
 begin perform public.reveal(cid,gen,null,array[400],true);raise exception 'outside';exception when invalid_parameter_value then null;end;
 begin perform public.reveal(cid,gen,dm,null,true);raise exception 'not a player';exception when invalid_parameter_value then null;end;
 begin perform public.reveal(cid,gen-1,null,null,true);raise exception 'old scene';exception when sqlstate 'PT409' then null;end;
 perform set_config('request.jwt.claim.sub',other::text,true);
 b:=public.read_board(cid);
 if left(b#>>'{fog,seen}',12)<>'030000008000' or b::text like '%Ogre%' or b::text like '%Lira%' then raise exception 'one player %',b;end if;
 -- Large creatures and the edges count when a scene is set.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 second:=public.add_campaign_map(cid,'Sala','Mia','{"x":0,"y":0,"w":100,"h":100,"width":100,"height":100}',10,false);
 perform public.finish_campaign_map(cid,second);
 next:=public.add_scene(cid,second,'Sala',1);
 begin perform public.arrange_scene(cid,next,jsonb_build_object(ogre,'{"x":9,"y":0,"shared":true}'::jsonb),'{}');raise exception 'over the edge';exception when invalid_parameter_value then null;end;
 begin perform public.arrange_scene(cid,next,jsonb_build_object(ogre,'{"x":1,"y":1,"shared":true}'::jsonb,hero,'{"x":2,"y":2,"shared":true}'::jsonb),'{}');raise exception 'overlap';exception when invalid_parameter_value then null;end;
 perform public.arrange_scene(cid,next,jsonb_build_object(ogre,'{"x":1,"y":1,"shared":true}'::jsonb,hero,'{"x":5,"y":5,"shared":true}'::jsonb),'{}');
 -- Every scene keeps its own discoveries.
 gen:=public.open_scene(cid,next,gen);
 perform set_config('request.jwt.claim.sub',p::text,true);
 if public.read_board(cid)#>>'{fog,cols}'<>'10' or public.seen_tiles(cid,mid) is not null then raise exception 'new scene';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_sight(cid,gen,0);
 gen:=public.open_scene(cid,sid,gen);
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.read_board(cid);
 if get_bit(decode(b#>>'{fog,seen}','hex'),39)<>1 or b::text not like '%Ogre%' then raise exception 'back';end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if public.seen_tiles(cid,mid) is not null then raise exception 'stranger';end if;
end $$;
rollback;
