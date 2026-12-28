begin;
insert into auth.users(id,email,email_confirmed_at)
select ('36000000-0000-0000-0000-00000000000'||n)::uuid,'dusk'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.dusk',ds_private.bootstrap('36000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('dusk2@example.test','dusk3@example.test');
insert into public.memberships select current_setting('test.dusk')::uuid,id,'player' from auth.users where email in ('dusk2@example.test','dusk3@example.test');
-- What a sheet may say about its senses.
do $$
declare r record;
begin
 for r in select * from (values
  ('Scurovisione 60 ft','ft',12),('Scurovisione 120 ft','ft',24),('scurovisione 18 m','ft',12),('Scurovisione (36 metri)',null,24),
  ('Percezione passiva 14, Scurovisione 60','ft',12),('Scurovisione 18',null,12),('Scurovisione, percezione passiva 14','ft',12),
  ('Darkvision 300 feet','ft',24),('Scurovisione 6 caselle','ft',6),('Nessuna scurovisione','ft',0),('Vista cieca 10 ft','ft',0),('','ft',0),(null,null,0)) t(raw,unit,squares) loop
  if ds_private.darkvision(jsonb_strip_nulls(jsonb_build_object('Sensi',r.raw,'Unità di misura',r.unit)))<>r.squares then raise exception 'senses % %',r.raw,
   ds_private.darkvision(jsonb_build_object('Sensi',r.raw,'Unità di misura',r.unit));end if;
 end loop;
end $$;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.dusk')::uuid;
dm uuid:='36000000-0000-0000-0000-000000000001'; elf uuid:='36000000-0000-0000-0000-000000000002'; man uuid:='36000000-0000-0000-0000-000000000003';
lira uuid:=gen_random_uuid(); borin uuid:=gen_random_uuid(); a uuid; b uuid; ogre uuid; mid uuid; sid uuid; day uuid; gen int; board jsonb; s jsonb;
seen text; dim text;
sheet text:='{"formula":"manual-v1","fields":{"Nome":"%s","PF":"11","Velocità":"30","Unità di misura":"ft","Sensi":"%s"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":600,"h":100,"width":600,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 -- 60 x 10 squares. A closed door at 30. A lamp at 25 (3 squares bright, 6 dim) and one past the door at 35.
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[
  {"kind":"wall","a":{"x":300,"y":0},"b":{"x":300,"y":40},"width":0.1,"height":2},
  {"kind":"door","a":{"x":300,"y":40},"b":{"x":300,"y":60},"width":0.1,"height":2},
  {"kind":"wall","a":{"x":300,"y":60},"b":{"x":300,"y":100},"width":0.1,"height":2},
  {"kind":"light","a":{"x":255,"y":55},"b":{"x":285,"y":55},"width":0.1,"height":2},
  {"kind":"light","a":{"x":325,"y":55},"b":{"x":365,"y":55},"width":0.1,"height":2}]}');
 sid:=public.add_scene(cid,mid,'Corridoio',2);day:=public.add_scene(cid,mid,'Di giorno',2);
 if (public.read_scene(cid,sid)->>'dark')::boolean then raise exception 'dark by itself';end if;
 perform public.set_dark(cid,sid,true);
 perform public.save_sheet(cid,lira,0,elf,format(sheet,'Lira','Scurovisione 30 ft')::jsonb,'test');
 perform public.save_sheet(cid,borin,0,man,format(sheet,'Borin','')::jsonb,'test');
 a:=public.place_piece(cid,'Eroi',lira);b:=public.place_piece(cid,'Eroi',borin);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,1))[1];
 gen:=public.open_scene(cid,sid,0);
 board:=public.read_board(cid);
 if board#>>'{fog,dark}'<>'true' or board#>>'{fog,scene}'<>sid::text then raise exception 'master %',board->'fog';end if;
 perform public.board_place(cid,gen,array[a],15,5);
 perform public.board_place(cid,gen,array[b],15,7);
 perform public.board_place(cid,gen,array[ogre],10,5);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',ogre);
 -- Lira sees the ogre in the dark within 6 squares, badly, and what the lamp reaches.
 perform set_config('request.jwt.claim.sub',elf::text,true);
 board:=public.read_board(cid);seen:=board#>>'{fog,seen}';dim:=board#>>'{fog,dim}';
 if board::text not like '%Ogre%' or get_bit(decode(seen,'hex'),5*60+10)<>1 or get_bit(decode(dim,'hex'),5*60+10)<>1 then raise exception 'darkvision';end if;
 if get_bit(decode(seen,'hex'),5*60+8)<>0 or get_bit(decode(seen,'hex'),5*60+5)<>0 then raise exception 'past darkvision';end if;
 if get_bit(decode(seen,'hex'),5*60+25)<>1 or get_bit(decode(dim,'hex'),5*60+25)<>0 then raise exception 'bright';end if;
 -- Dim light is bright for her nearby, and stays dim far away.
 if get_bit(decode(seen,'hex'),5*60+20)<>1 or get_bit(decode(dim,'hex'),5*60+20)<>0 then raise exception 'dim within darkvision';end if;
 if board::text like '%"light"%' or board->'fog' ? 'scene' or board->'fog' ? 'each' then raise exception 'lamps told %',board;end if;
 if public.seen_tiles(cid,mid)->>'tiles'<>seen then raise exception 'bucket';end if;
 begin perform public.set_dark(cid,sid,false);raise exception 'player light';exception when insufficient_privilege then null;end;
 -- Borin has no darkvision: himself, and the light. The ogre is not told.
 perform set_config('request.jwt.claim.sub',man::text,true);
 board:=public.read_board(cid);seen:=board#>>'{fog,seen}';dim:=board#>>'{fog,dim}';
 if board::text like '%Ogre%' or board::text like '%Lira%' or board::text not like '%Borin%' then raise exception 'blind %',board->'tokens';end if;
 if get_bit(decode(seen,'hex'),7*60+15)<>1 or get_bit(decode(seen,'hex'),7*60+16)<>0 then raise exception 'own square';end if;
 if get_bit(decode(seen,'hex'),5*60+25)<>1 or get_bit(decode(seen,'hex'),5*60+20)<>1 or get_bit(decode(dim,'hex'),5*60+20)<>1
  or get_bit(decode(seen,'hex'),5*60+18)<>0 then raise exception 'light and half light';end if;
 -- The lamp past the door lights nothing here until the door opens.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_place(cid,gen,array[b],27,5);
 perform set_config('request.jwt.claim.sub',man::text,true);
 seen:=public.read_board(cid)#>>'{fog,seen}';
 if get_bit(decode(seen,'hex'),5*60+32)<>0 then raise exception 'closed door';end if;
 -- What was seen from the old place is dark again.
 if get_bit(decode(seen,'hex'),7*60+15)<>0 then raise exception 'memory';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'door',null,null,null,1);
 perform set_config('request.jwt.claim.sub',man::text,true);
 seen:=public.read_board(cid)#>>'{fog,seen}';
 if get_bit(decode(seen,'hex'),5*60+32)<>1 or get_bit(decode(seen,'hex'),5*60+45)<>0 then raise exception 'open door';end if;
 -- A sheet that gains darkvision counts at once.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_place(cid,gen,array[b],3,5);
 perform public.save_sheet(cid,borin,1,man,format(sheet,'Borin','Scurovisione 60 ft')::jsonb,'test');
 perform set_config('request.jwt.claim.sub',man::text,true);
 if public.read_board(cid)::text not like '%Ogre%' then raise exception 'new senses';end if;
 -- The master uncovers for one, and what he uncovers stays while they walk.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.reveal(cid,gen,man,array[59],true);
 perform public.board_place(cid,gen,array[b],4,5);
 board:=public.read_board(cid);
 if get_bit(decode(board#>>array['fog','each',man::text],'hex'),59)<>1 or get_bit(decode(board#>>array['fog','each',elf::text],'hex'),59)<>0 then raise exception 'uncovered';end if;
 perform public.reveal(cid,gen,null,null,false);
 perform set_config('request.jwt.claim.sub',man::text,true);
 if public.read_board(cid)#>>'{fog,seen}' ~ '[^0]' then raise exception 'covered';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_sight(cid,gen,0);
 if public.read_board(cid)#>>'{fog,seen}' ~ '[^0]' then raise exception 'eyes shut';end if;
 perform public.set_sight(cid,gen,12);
 if public.read_board(cid)#>>'{fog,seen}' !~ '[^0]' then raise exception 'eyes open';end if;
 -- With the light on it is a scene like the others.
 perform public.set_dark(cid,sid,false);
 board:=public.read_board(cid);
 if board->'fog' ? 'dim' or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+8)<>1 then raise exception 'light on';end if;
 perform public.set_dark(cid,sid,true);
 -- Another scene, by day, does not change. The dark one is still dark on return.
 gen:=public.open_scene(cid,day,gen);
 perform public.board_place(cid,gen,array[b],15,5);
 perform set_config('request.jwt.claim.sub',man::text,true);
 board:=public.read_board(cid);
 if board->'fog' ? 'dark' or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+4)<>1 or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+27)<>1 then raise exception 'day';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 gen:=public.open_scene(cid,sid,gen);
 perform set_config('request.jwt.claim.sub',elf::text,true);
 board:=public.read_board(cid);
 if board#>>'{fog,dark}'<>'true' or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+25)<>1 then raise exception 'back';end if;
end $$;
rollback;
