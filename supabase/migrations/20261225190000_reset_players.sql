-- One-time reset asked by the owner on 25 December 2026: everyone starts again
-- from an empty account. Accounts, profiles and the shared compendium stay.
-- One block, so that everything goes or nothing does.
do $$
declare users bigint; profiles bigint; catalog bigint; characters bigint; campaigns bigint;
begin
 lock table public.campaigns,ds_private.sheets in access exclusive mode;
 select count(*) into users from auth.users;
 select count(*) into profiles from public.profiles;
 select count(*) into catalog from ds_private.catalog;
 select count(distinct sheet_id) into characters from ds_private.sheets;
 select count(*) into campaigns from public.campaigns;
 -- Sheets first: deleting a campaign frees the characters of its players.
 delete from ds_private.sheets;
 -- Members, invites, maps, pieces, journal, chat and sessions go along.
 delete from public.campaigns;
 if exists(select from ds_private.sheets) or exists(select from public.campaigns)
  or exists(select from public.memberships) or exists(select from ds_private.maps)
 then raise exception 'Azzeramento incompleto';end if;
 if users<>(select count(*) from auth.users) or profiles<>(select count(*) from public.profiles)
  or catalog<>(select count(*) from ds_private.catalog)
 then raise exception 'Account o compendio toccati';end if;
 raise notice 'Azzeramento: % campagne e % schede eliminate, % account conservati',campaigns,characters,users;
end $$;
