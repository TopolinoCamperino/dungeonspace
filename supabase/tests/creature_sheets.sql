begin;
insert into auth.users(id,email,email_confirmed_at)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid,'sheet'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.creature',ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) select id from auth.users where email='sheet2@example.test';
insert into public.memberships values(current_setting('test.creature')::uuid,'35000000-0000-0000-0000-000000000002','player');
do $$
declare cid uuid:=current_setting('test.creature')::uuid;
dm uuid:='35000000-0000-0000-0000-000000000001'; p uuid:='35000000-0000-0000-0000-000000000002';
twins uuid[]; wolf uuid; m jsonb; mid uuid; b text:='{"moves":[{"group":"Azioni","name":"Mazza"}]}';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 twins:=public.add_creatures(cid,'Bruto',2,'{"kin":"a","ac":12,"init":1}',20);
 wolf:=(public.add_creatures(cid,'Lupo',1,'{"entry":"wolf"}',11))[1];
 perform public.save_creature(cid,twins[1],b::jsonb,3,null,false);
 select monster into m from ds_private.pieces where id=twins[1];
 if m->>'init'<>'3' or m->>'ac'<>'12' or m#>>'{block,moves,0,name}'<>'Mazza' then raise exception 'sheet %',m;end if;
 if (select monster ? 'block' from ds_private.pieces where id=twins[2]) then raise exception 'copy written';end if;
 perform public.use_creature(cid,twins[2],'Soffio',1);
 perform public.save_creature(cid,twins[1],b::jsonb,null,30,true);
 select monster into m from ds_private.pieces where id=twins[2];
 if not m ? 'block' or m ? 'init' or m->>'speed'<>'30' or m#>>'{used,Soffio}'<>'1' then raise exception 'copy %',m;end if;
 begin perform public.save_creature(cid,wolf,b::jsonb,null,null);raise exception 'manual';exception when invalid_parameter_value then null;end;
 begin perform public.save_creature(cid,twins[1],'{"moves":1}',null,null);raise exception 'shape';exception when invalid_parameter_value then null;end;
 begin perform public.save_creature(cid,twins[1],jsonb_build_object('moves','[]'::jsonb,'x',repeat('a',9000)),null,null);raise exception 'size';exception when invalid_parameter_value then null;end;
 -- Uses: counted, given back, all together.
 perform public.use_creature(cid,twins[2],'Soffio',0);
 if (select monster->'used' from ds_private.pieces where id=twins[2])<>'{}' then raise exception 'given back';end if;
 perform public.use_creature(cid,wolf,'Morso',2);
 perform public.use_creature(cid,wolf,null,0);
 if (select monster ? 'used' from ds_private.pieces where id=wolf) then raise exception 'all back';end if;
 begin perform public.use_creature(cid,wolf,'Morso',-1);raise exception 'negative';exception when invalid_parameter_value then null;end;
 -- The turn of a creature gives back only its legendary actions.
 perform public.use_creature(cid,wolf,'Azioni leggendarie',2);
 perform public.use_creature(cid,wolf,'Morso',1);
 perform public.use_creature(cid,twins[1],'Azioni leggendarie',1);
 mid:=public.save_map(cid,'Sala','Originale',
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC',
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC');
 perform public.save_plan(cid,mid,0,'{"step":8,"edges":[]}');
 perform public.publish_plan(cid,mid,1,0);
 update ds_private.published set encounter=jsonb_build_object('round',1,'at',0,'order',jsonb_build_array(
  jsonb_build_object('id',twins[2],'score',9),jsonb_build_object('id',wolf,'score',5))) where campaign_id=cid;
 update ds_private.published set encounter=encounter||'{"at":1}' where campaign_id=cid;
 if (select monster->'used' from ds_private.pieces where id=wolf)<>'{"Morso":1}'
  or (select monster#>>'{used,Azioni leggendarie}' from ds_private.pieces where id=twins[1])<>'1' then raise exception 'legendary';end if;
 -- Only for masters.
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin perform public.save_creature(cid,twins[1],b::jsonb,null,null);raise exception 'player writes';exception when insufficient_privilege then null;end;
 begin perform public.use_creature(cid,twins[1],'Soffio',1);raise exception 'player uses';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.save_creature(uuid,uuid,jsonb,int,int,boolean)','execute')
  or has_function_privilege('anon','public.use_creature(uuid,uuid,text,int)','execute') then raise exception 'anonymous';end if;
end $$;
rollback;
