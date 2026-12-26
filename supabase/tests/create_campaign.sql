begin;
insert into auth.users(id,email,email_confirmed_at)
select ('20000000-0000-0000-0000-00000000000'||n)::uuid,'creator'||n||'@example.test',now()
from generate_series(1,2) n;
set local role authenticated;
do $$
declare
  first_id uuid := '20000000-0000-0000-0000-000000000001';
  other_id uuid := '20000000-0000-0000-0000-000000000002';
  cid uuid;
begin
  assert not has_function_privilege('anon','public.create_campaign(text,text[])','execute');
  perform set_config('request.jwt.claim.sub',first_id::text,true);
  cid := public.create_campaign('  La valle  ');
  assert (select owner_id = first_id and name = 'La valle' from public.campaigns where id=cid);
  assert ds_private.campaign_role(cid) = 'owner';
  assert public.create_campaign('La torre') <> cid;
  begin
    perform public.create_campaign('   ');
    raise exception 'Titolo vuoto accettato';
  exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  assert not exists (select from public.campaigns where id=cid);
  cid := public.create_campaign('La foresta');
  assert ds_private.campaign_role(cid) = 'owner';
end $$;
rollback;
