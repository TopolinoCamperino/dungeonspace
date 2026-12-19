begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'table'||n||'@example.test',now() from generate_series(1,3) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
set local role authenticated;
do $$
declare cid uuid:=current_setting('test.table')::uuid;
owner_id text:='30000000-0000-0000-0000-000000000001';
player text:='30000000-0000-0000-0000-000000000002';
doc uuid;
begin
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.write_journal(cid,'diary','Privato','Nota',false);
 doc:=public.write_journal(cid,'document','Indizio','Testo',false,player::uuid);
 if (select count(*) from public.read_journal(cid,player::uuid))<>1 then raise exception 'preview';end if;
 perform set_config('request.jwt.claim.sub',player,true);
 if (select count(*) from public.read_journal(cid))<>1 then raise exception 'access'; end if;
 if exists(select from public.read_journal(cid,owner_id::uuid)) then raise exception 'preview forbidden';end if;
 perform set_config('request.jwt.claim.sub',owner_id,true);
 perform public.hide_journal(cid,doc);
 perform set_config('request.jwt.claim.sub',player,true);
 if exists(select from public.read_journal(cid)) then raise exception 'revocation';end if;
end $$;
rollback;
