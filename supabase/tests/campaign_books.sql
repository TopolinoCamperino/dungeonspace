begin;
insert into auth.users(id,email,email_confirmed_at)
select ('41000000-0000-0000-0000-00000000000'||n)::uuid,'books'||n||'@example.test',now() from generate_series(1,3) n;
insert into public.profiles(id) values('41000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000001',true);
select set_config('test.books',public.create_campaign('Scelta',array['VEoR','AU','VEoR'])::text,true);
reset role;
insert into public.memberships values(current_setting('test.books')::uuid,'41000000-0000-0000-0000-000000000002','player');
set local role authenticated;
do $$
declare
 cid uuid:=current_setting('test.books')::uuid; mid uuid; b jsonb;
 dm text:='41000000-0000-0000-0000-000000000001';
 player text:='41000000-0000-0000-0000-000000000002';
 image jsonb:='{"dm":"adventure/VEoR/1-a.webp","player":"adventure/VEoR/2-a.webp","x":5,"y":0,"w":600,"h":400,"width":300,"height":200}';
 jpeg text:=encode(decode('ffd8ffe0'||repeat('00',120)||'ffd9','hex'),'base64');
begin
 assert not has_function_privilege('anon','public.campaign_books(uuid)','execute');
 assert not has_function_privilege('anon','public.set_campaign_books(uuid,text[])','execute');
 assert not has_function_privilege('anon','public.add_library_map(uuid,text,text,jsonb,numeric)','execute');
 assert public.campaign_books(cid)=array['XPHB','XDMG','XMM','AU','VEoR'];
 assert public.campaign_books(public.create_campaign('Di prima')) is null;
 begin perform public.create_campaign('No',array['x;y']);raise exception 'sigla';exception when check_violation then null;end;
 begin perform public.set_campaign_books(cid,array[null]::text[]);raise exception 'nullo';exception when check_violation then null;end;

 mid:=public.add_library_map(cid,'Santuario','VEoR',image,20);
 assert public.add_library_map(cid,'Ancora','VEoR',image,30)=mid;
 assert (select library=image from public.library_maps(cid));
 assert not exists(select from public.map_list(cid));
 assert (select revision=1 and (data->>'step')::int=20 from public.plan_draft(cid,mid));
 begin perform public.add_library_map(cid,'Fuori','RHW',image||'{"dm":"book/RHW/1.webp"}',20);raise exception 'manuale';exception when invalid_parameter_value then null;end;
 begin perform public.add_library_map(cid,'Percorso','VEoR',image||'{"dm":"../segreto.webp"}',20);raise exception 'percorso';exception when invalid_parameter_value then null;end;
 begin perform public.add_library_map(cid,'Misura','VEoR',image||'{"dm":"book/VEoR/3.webp","width":5000}',20);raise exception 'misura';exception when invalid_parameter_value then null;end;

 perform public.publish_plan(cid,mid,1,0);
 b:=public.read_board(cid);
 assert b->'library'=image and b->>'png' is null and (b->>'width')::int=300 and (b->>'height')::int=200;
 perform public.share_board(cid,player::uuid,1,jpeg,array[0]);
 begin perform public.share_board(cid,player::uuid,1,'/9j/'||repeat('A',400),array[0]);raise exception 'jpeg';exception when invalid_parameter_value then null;end;
 -- Leaving a manual out later keeps the scene already prepared.
 perform public.set_campaign_books(cid,array['AU']);
 assert public.campaign_books(cid)=array['XPHB','XDMG','XMM','AU'];
 assert (public.read_board(cid)->>'width')::int=300;

 perform set_config('request.jwt.claim.sub',player,true);
 assert cardinality(public.campaign_books(cid))=4;
 assert not exists(select from public.library_maps(cid));
 b:=public.read_board(cid);
 assert b->'library' is null and b::text not like '%VEoR%' and b->>'png' is not null;
 begin perform public.set_campaign_books(cid,array['AU']);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 begin perform public.add_library_map(cid,'No','AU',image,20);raise exception 'giocatore';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000003',true);
 assert public.campaign_books(cid) is null;
end $$;
rollback;
