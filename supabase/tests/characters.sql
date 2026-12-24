begin;
insert into auth.users(id,email,email_confirmed_at)
select ('40000000-0000-0000-0000-00000000000'||n)::uuid,'hero'||n||'@example.test',now() from generate_series(1,4) n;
select set_config('test.a',ds_private.bootstrap('40000000-0000-0000-0000-000000000001','Abbazia')::text,true);
select set_config('test.b',ds_private.bootstrap('40000000-0000-0000-0000-000000000001','Bosco')::text,true);
set local role authenticated;
do $$
declare
 a uuid:=current_setting('test.a')::uuid; b uuid:=current_setting('test.b')::uuid;
 master text:='40000000-0000-0000-0000-000000000001';
 player text:='40000000-0000-0000-0000-000000000002';
 rival text:='40000000-0000-0000-0000-000000000003';
 helper text:='40000000-0000-0000-0000-000000000004';
 hero uuid:=gen_random_uuid(); npc uuid:=gen_random_uuid(); guest uuid:=gen_random_uuid(); pass text; token text; place jsonb;
 data jsonb:='{"formula":"manual-v1","abilities":{"method":"standard","base":[15,14,13,12,10,8],"bonus":[0,0,0,0,0,0]},"fields":{"Forza":"15","Destrezza":"14","Costituzione":"13","Intelligenza":"12","Saggezza":"10","Carisma":"8","Nome":"Nira"}}';
begin
 -- Created without a campaign, with the same rules on the scores.
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.save_sheet(null,hero,0,player::uuid,jsonb_set(data,'{fields,Forza}','"30"'),'Alterata');raise exception 'scores';exception when sqlstate 'PT400' then null;end;
 begin perform public.save_sheet(null,hero,0,rival::uuid,data,'Altrui');raise exception 'assignee';exception when insufficient_privilege then null;end;
 perform public.save_sheet(null,hero,0,player::uuid,data,'Creazione');
 perform public.save_sheet(null,hero,1,player::uuid,jsonb_set(data,'{fields,PF}','"9"'),'PF');
 begin perform public.save_sheet(null,hero,2,player::uuid,jsonb_set(data,'{fields,Forza}','"18"'),'Forza');raise exception 'raised';exception when sqlstate 'PT400' then null;end;
 begin perform public.save_sheet(null,hero,1,player::uuid,data,'Vecchia');raise exception 'stale';exception when sqlstate 'PT409' then null;end;
 if (select count(*) from public.sheets(null,hero))<>2 or not exists(select from public.my_characters() m
  where m.sheet_id=hero and m.revision=2 and m.campaign_id is null) then raise exception 'free';end if;
 perform set_config('request.jwt.claim.sub',rival,true);
 if exists(select from public.my_characters()) or exists(select from public.sheets(null,hero)) then raise exception 'private';end if;
 begin perform public.save_sheet(null,hero,2,rival::uuid,data,'Furto');raise exception 'stolen';exception when insufficient_privilege then null;end;
 begin perform public.delete_sheet(null,hero,2);raise exception 'deleted';exception when insufficient_privilege then null;end;

 -- The invitation is used only together with a free character of the player.
 perform set_config('request.jwt.claim.sub',master,true);
 select code into token from public.invite_member(a,'hero2@example.test');
 if exists(select from public.sheets(null,hero)) then raise exception 'master of nothing';end if;
 perform set_config('request.jwt.claim.sub',rival,true);
 if public.invite_preview(token) is not null then raise exception 'preview';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if public.invite_preview(token) is distinct from '{"campaign":"Abbazia","role":"player"}'::jsonb then raise exception 'preview content';end if;
 begin perform public.join_campaign(token);raise exception 'alone';exception when sqlstate 'PT422' then null;end;
 begin perform public.join_campaign(token,gen_random_uuid());raise exception 'nobody';exception when sqlstate 'PT409' then null;end;
 if public.invite_preview(token) is null or ds_private.campaign_role(a) is not null then raise exception 'half joined';end if;
 if public.join_campaign(token,hero)<>a then raise exception 'join';end if;
 if (select campaign from public.my_characters())<>'Abbazia' or (select count(*) from public.sheets(a,hero))<>2
  or exists(select from public.sheets(null)) then raise exception 'inside';end if;

 -- One campaign at a time.
 perform set_config('request.jwt.claim.sub',master,true);
 select code into token from public.invite_member(b,'hero2@example.test');
 perform set_config('request.jwt.claim.sub',player,true);
 begin perform public.join_campaign(token,hero);raise exception 'twice';exception when sqlstate 'PT409' then null;end;
 begin perform public.save_sheet(null,hero,2,player::uuid,data,'Fuori');raise exception 'outside';exception when insufficient_privilege then null;end;
 perform public.save_sheet(a,hero,2,player::uuid,jsonb_set(data,'{fields,PF}','"7"'),'Danno');

 -- Leaving removes the pieces and keeps the history.
 perform set_config('request.jwt.claim.sub',master,true);
 perform public.place_piece(a,'Sala',hero);
 perform public.save_sheet(a,npc,0,master::uuid,data,'PNG');
 begin perform public.release_character(a,npc);raise exception 'npc';exception when insufficient_privilege then null;end;

 -- Players read the characters of the others, and nothing else.
 if exists(select from public.party_sheets(a)) then raise exception 'party of the master';end if;
 select code into pass from public.invite_member(a,'hero3@example.test');
 perform set_config('request.jwt.claim.sub',rival,true);
 if exists(select from public.party_sheets(a)) then raise exception 'party of a stranger';end if;
 perform public.save_sheet(null,guest,0,rival::uuid,data,'Creazione');
 perform public.join_campaign(pass,guest);
 if (select array_agg(p.sheet_id||' '||p.revision||p.reason) from public.party_sheets(a) p) is distinct from array[hero||' 3'] then raise exception 'party';end if;
 if exists(select from public.sheets(a,hero)) or (select count(*) from public.sheets(a))<>1 then raise exception 'history of others';end if;
 begin perform public.save_sheet(a,hero,3,rival::uuid,data,'Furto');raise exception 'edited';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',player,true);
 if (select array_agg(p.sheet_id) from public.party_sheets(a) p) is distinct from array[guest] then raise exception 'party back';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.release_character(a,hero);
 if (select campaign_id from public.my_characters()) is not null or (select count(*) from public.sheets(null,hero))<>3 then raise exception 'released';end if;
 perform set_config('request.jwt.claim.sub',master,true);
 if exists(select from public.sheets(a,hero)) or exists(select from public.pieces(a)) then raise exception 'left behind';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.join_campaign(token,hero);
 perform public.release_character(b,hero);
 -- Still a member: a new invitation brings the character back.
 perform set_config('request.jwt.claim.sub',master,true);
 select code into token from public.invite_member(a,'hero2@example.test');
 perform set_config('request.jwt.claim.sub',player,true);
 if public.join_campaign(token,hero)<>a or ds_private.campaign_role(a)<>'player' then raise exception 'back';end if;

 -- Who is removed, or loses the campaign, keeps the character.
 perform set_config('request.jwt.claim.sub',master,true);
 perform public.remove_member(a,player::uuid);
 if exists(select from public.sheets(a,hero)) then raise exception 'kept by the master';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if (select campaign_id from public.my_characters()) is not null then raise exception 'not free';end if;
 perform set_config('request.jwt.claim.sub',master,true);
 select code into token from public.invite_member(b,'hero2@example.test');
 perform set_config('request.jwt.claim.sub',player,true);
 perform public.join_campaign(token,hero);
 perform set_config('request.jwt.claim.sub',master,true);
 perform public.delete_campaign(b,'Bosco');
 perform public.delete_campaign(a,'Abbazia');
 perform set_config('request.jwt.claim.sub',player,true);
 if (select campaign_id from public.my_characters() where revision=3) is not null or not exists(select from public.my_characters()) then raise exception 'lost';end if;
 perform public.delete_sheet(null,hero,3);
 if exists(select from public.my_characters()) then raise exception 'still there';end if;
 if has_function_privilege('anon','public.my_characters()','execute') or has_function_privilege('anon','public.join_campaign(text,uuid)','execute')
  or has_function_privilege('authenticated','ds_private.detach_character(uuid,uuid)','execute') then raise exception 'grants';end if;
end $$;
reset role;
do $$ begin
 if exists(select from ds_private.sheets where author='40000000-0000-0000-0000-000000000001') then raise exception 'sheets of a deleted campaign';end if;
end $$;
set local role authenticated;
do $$
declare cid uuid; token text;
begin
 perform set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000001',true);
 cid:=public.create_campaign('Torre');
 select code into token from public.invite_member(cid,'hero4@example.test','dm');
 perform set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000004',true);
 if public.join_campaign(token)<>cid then raise exception 'master with a character';end if;
end $$;
rollback;
