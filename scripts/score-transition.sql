-- Only for the in-memory fixture, immediately before validate_scores is installed.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,'compat'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.table',ds_private.bootstrap('30000000-0000-0000-0000-000000000001','Test')::text,true);
insert into public.profiles(id) values ('30000000-0000-0000-0000-000000000002');
insert into public.memberships values(current_setting('test.table')::uuid,'30000000-0000-0000-0000-000000000002','player');
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',true);
select set_config('test.legacy',gen_random_uuid()::text,true);
select set_config('test.payload','{"formula":"manual-v1","fields":{"Nome":"Ada","Forza":"15","Destrezza":"14","Costituzione":"13","Intelligenza":"12","Saggezza":"10","Carisma":"8"}}',true);
select public.save_sheet(current_setting('test.table')::uuid,current_setting('test.legacy')::uuid,0,auth.uid(),current_setting('test.payload')::jsonb,'Precedente');
select public.save_sheet(current_setting('test.table')::uuid,gen_random_uuid(),0,auth.uid(),current_setting('test.payload')::jsonb ||
  '{"abilities":{"method":"standard","base":[15,14,13,12,10,8],"bonus":[0,0,0,0,0,0]}}'::jsonb,'Nuovo');
reset role;

-- apply migration

set local role authenticated;
do $$
declare
  cid uuid := current_setting('test.table')::uuid;
  sid uuid := current_setting('test.legacy')::uuid;
  payload jsonb := current_setting('test.payload')::jsonb;
begin
  perform public.save_sheet(cid,sid,1,auth.uid(),jsonb_set(payload,'{fields,PF}','"8"'),'In partita');
  if (select count(*) from public.sheets(cid,sid)) <> 2 then raise exception 'Revisioni mancanti'; end if;
  begin
    perform public.save_sheet(cid,gen_random_uuid(),0,auth.uid(),payload,'Precedente');
    raise exception 'Creazione senza distribuzione accettata';
  exception when sqlstate 'PT400' then
    if sqlerrm <> 'Metodo mancante o non valido' then raise; end if;
  end;
end $$;
rollback;
