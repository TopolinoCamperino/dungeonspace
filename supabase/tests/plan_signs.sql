begin;
insert into auth.users(id,email,email_confirmed_at)
select ('39000000-0000-0000-0000-00000000000'||n)::uuid,'sign'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.signs',ds_private.bootstrap('39000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values('39000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.signs')::uuid,'39000000-0000-0000-0000-000000000002','player');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.signs')::uuid; dm uuid:='39000000-0000-0000-0000-000000000001'; player uuid:='39000000-0000-0000-0000-000000000002';
mid uuid; sid uuid; note uuid; b jsonb; at int;
original text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BgQAAAADDoPlT3+AEVQEAAAB8AxBAAAFGOA0dAAAAAElFTkSuQmCC';
safe text:='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC';
trap jsonb:='{"layer":"master","x":1,"y":1,"w":3,"h":0.75,"body":"Trappola","drawing":{"t":"note","c":0}}';
arrow jsonb:='{"layer":"map","x":0,"y":0,"w":2,"h":2,"body":"Freccia","drawing":{"t":"arrow","c":1,"pts":[[0,0],[1,1]]}}';
bad jsonb:='[{"layer":"pieces","x":0,"y":0,"w":1,"h":1,"body":"x"},{"layer":"map","x":"no","y":0,"w":1,"h":1,"body":"x"},{"layer":"map"},7]';
begin
 perform set_config('request.jwt.claim.sub',dm::text,true);
 mid:=public.save_map(cid,'Sala','Originale',original,safe);
 perform public.save_plan(cid,mid,0,jsonb_build_object('step',8,'edges','[]'::jsonb,'signs',jsonb_build_array(trap,arrow)||bad));
 sid:=public.add_scene(cid,mid,'Sala',1);
 at:=public.open_scene(cid,sid,0);
 b:=public.read_board(cid)->'props';
 if jsonb_array_length(b)<>2 or not b @> jsonb_build_array(trap,arrow) then raise exception 'laid %',b;end if;
 -- Something added while playing, and a planned note moved by hand.
 perform public.add_prop(cid,at,'map',4,4,1,1,'Aggiunta');
 select (p->>'id')::uuid into note from jsonb_array_elements(b) p where p->>'body'='Trappola';
 perform public.edit_prop(cid,note,x=>5);
 -- Players get what is for everybody, where the map is discovered.
 perform set_config('request.jwt.claim.sub',player::text,true);
 if public.read_board(cid)::text like '%Freccia%' then raise exception 'undiscovered';end if;
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.share_board(cid,player,at,safe,array(select generate_series(0,63)));
 perform set_config('request.jwt.claim.sub',player::text,true);
 b:=public.read_board(cid);
 if b::text like '%Trappola%' or not b->'props' @> jsonb_build_array(arrow) then raise exception 'player %',b;end if;
 -- A new version takes the place of the planned ones only.
 perform set_config('request.jwt.claim.sub',dm::text,true);
 perform public.save_plan(cid,mid,1,jsonb_build_object('step',8,'edges','[]'::jsonb,'signs',jsonb_build_array(trap)));
 perform public.update_scene(cid,sid,2);
 b:=public.read_board(cid)->'props';
 if jsonb_array_length(b)<>2 or not b @> jsonb_build_array(trap,'{"body":"Aggiunta"}'::jsonb) then raise exception 'again %',b;end if;
 -- A plan of before, without signs, takes them away.
 perform public.save_plan(cid,mid,2,'{"step":8,"edges":[]}');
 perform public.update_scene(cid,sid,3);
 if jsonb_array_length(public.read_board(cid)->'props')<>1 then raise exception 'old plan';end if;
end $$;
rollback;
