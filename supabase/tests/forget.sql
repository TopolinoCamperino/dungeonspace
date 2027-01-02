begin;
insert into auth.users(id,email,email_confirmed_at)
select ('39000000-0000-0000-0000-00000000000'||n)::uuid,'forget'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.forget',ds_private.bootstrap('39000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email in ('forget2@example.test','forget3@example.test');
insert into public.memberships select current_setting('test.forget')::uuid,id,'player' from auth.users where email in ('forget2@example.test','forget3@example.test');
-- The square n of the middle row, among those that the caller remembers.
create function pg_temp.past(cid uuid,n int) returns int language sql as $$ select get_bit(decode(public.read_board(cid)#>>'{fog,past}','hex'),5*60+n) $$;
grant execute on function pg_temp.past to authenticated;
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.forget')::uuid;
dm uuid:='39000000-0000-0000-0000-000000000001'; ada uuid:='39000000-0000-0000-0000-000000000002'; ugo uuid:='39000000-0000-0000-0000-000000000003';
sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); su uuid:=gen_random_uuid(); a uuid; b uuid; u uuid; ogre uuid; mid uuid; sid uuid; gen int;
sheet text:='{"formula":"manual-v1","fields":{"Nome":"%s","PF":"11","Velocità":"30","Unità di misura":"ft","Sensi":"Scurovisione 10 ft"}}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.add_campaign_map(cid,'Corridoio','Mia','{"x":0,"y":0,"w":600,"h":100,"width":600,"height":100}',10,false);
 perform public.finish_campaign_map(cid,mid);
 perform public.save_plan(cid,mid,1,'{"step":10,"edges":[]}');
 sid:=public.add_scene(cid,mid,'Corridoio',2);
 perform public.save_sheet(cid,sa,0,ada,format(sheet,'Ada')::jsonb,'test');
 perform public.save_sheet(cid,sb,0,ada,format(sheet,'Bea')::jsonb,'test');
 perform public.save_sheet(cid,su,0,ugo,format(sheet,'Ugo')::jsonb,'test');
 a:=public.place_piece(cid,'Eroi',sa);b:=public.place_piece(cid,'Eroi',sb);u:=public.place_piece(cid,'Eroi',su);
 ogre:=(public.add_creatures(cid,'Ogre',1,'{"entry":"ogre"}',68,1))[1];
 gen:=public.open_scene(cid,sid,0);
 -- Discovered by day.
 perform public.reveal(cid,gen,null,array[5*60+55],true);
 begin perform public.forget_seen(cid,a);raise exception 'by day';exception when invalid_parameter_value then null;end;
 perform public.set_dark(cid,sid,true);
 perform public.set_vision(cid,sid,null,true);
 -- Ada sees 10 with both her pieces, 20 with the first, 30 with the second. Ugo sees 20 too.
 perform public.board_place(cid,gen,array[a],10,5);
 perform public.board_place(cid,gen,array[a],20,5);
 perform public.board_place(cid,gen,array[a],40,5);
 perform public.board_place(cid,gen,array[b],10,5);
 perform public.board_place(cid,gen,array[b],30,5);
 perform public.board_place(cid,gen,array[b],50,5);
 perform public.board_place(cid,gen,array[u],20,5);
 perform public.board_place(cid,gen,array[u],1,5);
 perform public.reveal(cid,gen,ada,array[5*60+25],true);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.past(cid,10)+pg_temp.past(cid,20)+pg_temp.past(cid,30)+pg_temp.past(cid,55)<>4 then raise exception 'explored';end if;
 begin perform public.forget_seen(cid,a);raise exception 'player';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 begin perform public.forget_seen(cid,ogre);raise exception 'creature';exception when invalid_parameter_value then null;end;
 perform public.forget_seen(cid,a);
 -- The group still knows what Ugo does.
 if pg_temp.past(cid,20)<>1 then raise exception 'group';end if;
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.past(cid,20)<>0 or pg_temp.past(cid,55)<>0 then raise exception 'not forgotten';end if;
 if pg_temp.past(cid,10)<>1 or pg_temp.past(cid,30)<>1 then raise exception 'other piece';end if;
 if pg_temp.past(cid,40)<>1 or pg_temp.past(cid,25)<>1 then raise exception 'seen now';end if;
 perform set_config('request.jwt.claim.sub',ugo::text,true);
 if pg_temp.past(cid,20)<>1 or pg_temp.past(cid,55)<>1 then raise exception 'other player';end if;
 -- The second one forgets too, and what the first sees now stays.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.forget_seen(cid,b);
 if pg_temp.past(cid,30)<>0 then raise exception 'group forgets';end if;
 perform public.board_place(cid,gen,array[a],45,5);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.past(cid,10)<>0 or pg_temp.past(cid,30)<>0 or pg_temp.past(cid,40)<>1 or pg_temp.past(cid,50)<>1 then raise exception 'second piece';end if;
 -- The light does not bring it back.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.set_dark(cid,sid,false);perform public.set_dark(cid,sid,true);
 perform set_config('request.jwt.claim.sub',ada::text,true);
 if pg_temp.past(cid,55)<>0 or pg_temp.past(cid,40)<>1 then raise exception 'back with the light';end if;
end $$;
rollback;
