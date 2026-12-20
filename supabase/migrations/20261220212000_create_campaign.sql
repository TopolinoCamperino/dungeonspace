-- The authenticated caller is always the first master.
create function public.create_campaign(title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select from auth.users where id=uid and email_confirmed_at is not null) then
    raise insufficient_privilege;
  end if;
  title := btrim(title);
  if title is null or length(title) not between 1 and 120 or title !~ '[^[:space:]]' then
    raise invalid_parameter_value;
  end if;
  return ds_private.bootstrap(uid, title);
end $$;
revoke all on function public.create_campaign(text) from public, anon, authenticated;
grant execute on function public.create_campaign(text) to authenticated;
