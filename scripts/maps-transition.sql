-- Only for the in-memory fixture: maps prepared when each campaign had its own.
begin;
insert into auth.users(id,email,email_confirmed_at) values('52000000-0000-0000-0000-000000000001','prima@example.test',now());
select set_config('test.old',ds_private.bootstrap('52000000-0000-0000-0000-000000000001','Prima')::text,true),
 set_config('test.new',ds_private.bootstrap('52000000-0000-0000-0000-000000000001','Seconda')::text,true),
 set_config('request.jwt.claim.sub','52000000-0000-0000-0000-000000000001',true),
 set_config('test.picture','{"x":0,"y":0,"w":400,"h":200,"width":400,"height":200,"dm":"book/XDMG/a.webp","player":"book/XDMG/a.webp"}',true);
select set_config('test.bare',public.add_library_map(current_setting('test.old')::uuid,'Torre','XDMG',current_setting('test.picture')::jsonb,20)::text,true),
 set_config('test.drawn',public.add_library_map(current_setting('test.new')::uuid,'Torre','XDMG',current_setting('test.picture')::jsonb,20)::text,true);
select public.save_plan(current_setting('test.new')::uuid,current_setting('test.drawn')::uuid,1,
 '{"step":20,"edges":[{"kind":"wall","a":{"x":0,"y":0},"b":{"x":9,"y":0},"width":0.1,"height":2}]}');
select public.open_scene(current_setting('test.old')::uuid,
 public.add_scene(current_setting('test.old')::uuid,current_setting('test.bare')::uuid,'Di notte',1),0);

-- apply migration

do $$
declare old uuid:=current_setting('test.old')::uuid; new uuid:=current_setting('test.new')::uuid; drawn uuid:=current_setting('test.drawn')::uuid;
begin
 if (select count(*)<>1 or not bool_and(edited and id=drawn) from public.atlas()) then raise exception 'Doppione sbagliato';end if;
 if not exists(select from public.campaign_maps(old) x where x.title='Di notte' and x.live) or public.read_board(old) is null
  or (select count(*)<>2 from public.campaign_maps(old)) then raise exception 'Scena persa';end if;
 if (select count(*)<>1 from public.campaign_maps(new)) then raise exception 'Mappa assente';end if;
 perform public.delete_campaign(new,'Seconda');
 if not exists(select from public.atlas()) then raise exception 'Mappa persa con la campagna';end if;
end $$;
rollback;
