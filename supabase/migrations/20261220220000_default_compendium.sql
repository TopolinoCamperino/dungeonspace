-- Share only the reviewed SRD 5.2.1 projection. Never infer defaults from
-- another campaign or from the most recent private import.
create function ds_private.assign_default_compendium() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  package_version constant text := '01b77a4f43acd1de2822250d1046f1a4d83334ec-4a88ba34725d6190d06975bdd6e789773e9af71f4e2a793b1d1ec3cd5c7ff8de';
begin
  -- Empty installations and withdrawn or incomplete packages stay unassigned.
  insert into ds_private.campaign_sources(campaign_id, source, version, edition)
  select new.id, book, package_version, 2024
  from (values ('XPHB'), ('XDMG'), ('XMM')) as books(book)
  where (
    select count(*) = 865
       and count(*) filter (where source = 'XPHB' and not dm_only) = 360
       and count(*) filter (where source = 'XDMG' and dm_only) = 199
       and count(*) filter (where source = 'XMM' and dm_only) = 306
       and bool_and(not withdrawn)
    from ds_private.catalog
    where version = package_version and edition = 2024
  );
  return new;
end $$;

revoke all on function ds_private.assign_default_compendium() from public, anon, authenticated;
create trigger assign_default_compendium
after insert on public.campaigns
for each row execute function ds_private.assign_default_compendium();
