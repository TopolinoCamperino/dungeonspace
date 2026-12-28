begin;
insert into auth.users(id,email,email_confirmed_at)
select ('37000000-0000-0000-0000-00000000000'||n)::uuid,'torch'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.torch',ds_private.bootstrap('37000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('torch2@example.test','torch3@example.test');
insert into public.memberships select current_setting('test.torch')::uuid,id,'player' from auth.users where email in ('torch2@example.test','torch3@example.test');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.torch')::uuid;
dm uuid:='37000000-0000-0000-0000-000000000001'; ada uuid:='37000000-0000-0000-0000-000000000002'; ugo uuid:='37000000-0000-0000-0000-000000000003';
sa uuid:=gen_random_uuid(); su uuid:=gen_random_uuid(); a uuid; u uuid; ogre uuid; mid uuid; sid uuid; gen int; board jsonb;
sheet text:='{"formula":"manual-v1","fields":{"Nome":"%s","PF":"11","Velocità":"30","Unità di misura":"ft"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":600,"h":100,"width":600,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[{"kind":"wall","a":{"x":300,"y":0},"b":{"x":300,"y":100},"width":0.1,"height":2}]}');
 sid:=public.add_scene(cid,mid,'Corridoio',2);
 perform public.set_dark(cid,sid,true);
 perform public.save_sheet(cid,sa,0,ada,format(sheet,'Ada')::jsonb,'test');
 perform public.save_sheet(cid,su,0,ugo,format(sheet,'Ugo')::jsonb,'test');
 a:=public.place_piece(cid,'Eroi',sa);u:=public.place_piece(cid,'Eroi',su);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,1))[1];
 gen:=public.open_scene(cid,sid,0);
 perform public.board_place(cid,gen,array[a],20,5);
 perform public.board_place(cid,gen,array[u],12,5);
 perform public.board_place(cid,gen,array[ogre],2,5);
 -- In the dark she cannot walk, until she lights her torch.
 perform set_config('request.jwt.claim.sub',ada::text,true);
 begin perform public.board_walk(cid,gen,a,'[[20,5],[21,5]]');raise exception 'blind walk';exception when sqlstate 'PT422' then null;end;
 begin perform public.set_torch(cid,u,true);raise exception 'torch of another';exception when insufficient_privilege then null;end;
 perform public.set_torch(cid,a,true);
 board:=public.read_board(cid);
 if get_bit(decode(board#>>'{fog,seen}','hex'),5*60+24)<>1 or get_bit(decode(board#>>'{fog,dim}','hex'),5*60+24)<>0
  or get_bit(decode(board#>>'{fog,dim}','hex'),5*60+28)<>1 or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+30)<>0
  or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+11)<>0 then raise exception 'torch light';end if;
 if not (select (t->>'torch')::boolean from jsonb_array_elements(board->'tokens') t where t->>'id'=a::text) then raise exception 'token';end if;
 if public.board_walk(cid,gen,a,'[[20,5],[21,5],[22,5],[23,5]]')<>3 then raise exception 'walk';end if;
 -- Her companion sees by it, and sees it go away.
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 board:=public.read_board(cid);
 if get_bit(decode(board#>>'{fog,seen}','hex'),5*60+20)<>1 or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+14)<>0 or board::text not like '%Ada%' then raise exception 'companion';end if;
 -- A hidden creature is not given away by its torch.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_torch(cid,ogre,true);
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 if get_bit(decode(public.read_board(cid)#>>'{fog,seen}','hex'),5*60+4)<>0 then raise exception 'hidden torch';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.board_action(cid,(public.read_board(cid)->>'version')::uuid,'share',ogre);
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 board:=public.read_board(cid);
 if get_bit(decode(board#>>'{fog,seen}','hex'),5*60+4)<>1 or board::text not like '%Ogre%' then raise exception 'shown torch';end if;
 -- Taken off the map or deleted, it lights nothing.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.remove_piece(cid,ogre);
 perform public.set_torch(cid,a,false);
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 board:=public.read_board(cid);
 if get_bit(decode(board#>>'{fog,seen}','hex'),5*60+4)<>0 or get_bit(decode(board#>>'{fog,seen}','hex'),5*60+22)<>0 or board::text like '%Ada%' then raise exception 'put out';end if;
 perform set_config('request.jwt.claim.sub','37000000-0000-0000-0000-000000000004',true);
 begin perform public.set_torch(cid,a,true);raise exception 'stranger';exception when insufficient_privilege then null;end;
end $$;
rollback;
