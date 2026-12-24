-- Only for the in-memory fixture: sheets written before the characters belonged to their players.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('50000000-0000-0000-0000-00000000000'||n)::uuid,'before'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('50000000-0000-0000-0000-000000000001','Prima')::text,true);
insert into public.profiles(id) select ('50000000-0000-0000-0000-00000000000'||n)::uuid from generate_series(2,3) n;
insert into public.memberships values
 (current_setting('test.table')::uuid,'50000000-0000-0000-0000-000000000002','player'),
 (current_setting('test.table')::uuid,'50000000-0000-0000-0000-000000000003','dm');
select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000001',true);
select set_config('test.payload','{"formula":"manual-v1","fields":{"Nome":"Ada","PF":"9"}}',true);
select public.save_sheet(current_setting('test.table')::uuid,('51000000-0000-0000-0000-00000000000'||n)::uuid,0,
 ('50000000-0000-0000-0000-00000000000'||n)::uuid,current_setting('test.payload')::jsonb,'Prima') from generate_series(1,3) n;
select public.save_sheet(current_setting('test.table')::uuid,'51000000-0000-0000-0000-000000000002',1,
 '50000000-0000-0000-0000-000000000002',current_setting('test.payload')::jsonb,'Ancora prima');
select public.place_piece(current_setting('test.table')::uuid,'Sala','51000000-0000-0000-0000-000000000002');

-- apply migration

do $$
declare cid uuid:=current_setting('test.table')::uuid;
begin
 if (select count(*) from public.sheets(cid))<>3 or (select count(*) from public.sheets(cid,'51000000-0000-0000-0000-000000000002'))<>2
  or (select count(*) from public.pieces(cid))<>1 then raise exception 'La migrazione ha spostato qualcosa';end if;
 if exists(select from ds_private.sheets where personal is distinct from (player='50000000-0000-0000-0000-000000000002'))
 then raise exception 'Proprietà errata';end if;
 perform public.delete_campaign(cid,'Prima');
 perform set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000002',true);
 if (select count(*) from public.sheets(null,'51000000-0000-0000-0000-000000000002'))<>2 then raise exception 'Personaggio perso';end if;
 if (select count(*) from ds_private.sheets)<>2 then raise exception 'Schede del master rimaste';end if;
end $$;
rollback;
