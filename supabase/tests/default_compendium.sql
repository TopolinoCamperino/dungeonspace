begin;
insert into auth.users(id,email,email_confirmed_at)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid,'catalog'||n||'@example.test',now()
from generate_series(1,4) n;
insert into public.profiles(id)
select ('35000000-0000-0000-0000-00000000000'||n)::uuid from generate_series(1,4) n;

-- Synthetic entries exercise the same release gate as the verified package.
select set_config('test.version','01b77a4f43acd1de2822250d1046f1a4d83334ec-4a88ba34725d6190d06975bdd6e789773e9af71f4e2a793b1d1ec3cd5c7ff8de',true);
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
select book,current_setting('test.version'),2024,book||n,'Test '||n,'Fixture',book <> 'XPHB',kind
from (values ('XPHB',360,'spell'),('XDMG',199,'item'),('XMM',306,'monster')) as books(book,amount,kind)
cross join lateral generate_series(1,amount) n;
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
values ('XPHB','other',2024,'extra','Private','Fixture',false,'spell');

set local role authenticated;
select set_config('request.jwt.claim.sub','35000000-0000-0000-0000-000000000001',true);
select set_config('test.new_campaign',public.create_campaign('Prova')::text,true);
reset role;
insert into public.memberships values
(current_setting('test.new_campaign')::uuid,'35000000-0000-0000-0000-000000000002','dm'),
(current_setting('test.new_campaign')::uuid,'35000000-0000-0000-0000-000000000003','player');

set local role authenticated;
do $$
declare
  cid uuid := current_setting('test.new_campaign')::uuid;
  payload jsonb;
  expected int;
begin
  for i in 1..4 loop
    perform set_config('request.jwt.claim.sub','35000000-0000-0000-0000-00000000000'||i,true);
    expected := case when i <= 2 then 865 when i = 3 then 360 else 0 end;
    payload := public.compendium_page(cid,download=>true);
    assert jsonb_array_length(payload->'rows') = expected;
    assert (public.compendium_page(cid)->>'total')::int = expected;
    if i >= 3 then
      assert not exists (select from jsonb_array_elements(payload->'rows') r where r->>'source'<>'XPHB');
      assert (public.compendium_page(cid,book=>'XMM')->>'total')::int = 0;
      assert not exists (select from public.compendium(cid) where source <> 'XPHB');
    end if;
    assert (select count(*) from public.available_spells(cid)) = case when i = 4 then 0 else 360 end;
  end loop;
end $$;
reset role;

insert into ds_private.campaign_indexes values
(current_setting('test.new_campaign')::uuid,current_setting('test.version'),'other');
insert into ds_private.catalog_details values
('other','XPHB','extra','{"record":{"name":"Test"}}'),
('other','XMM','XMM1','{"record":{"name":"Privato"}}');
set local role authenticated;
select set_config('request.jwt.claim.sub','35000000-0000-0000-0000-000000000003',true);
do $$
declare cid uuid := current_setting('test.new_campaign')::uuid;
begin
  assert public.compendium_detail(cid,'XPHB','other','extra') #>> '{record,name}' = 'Test';
  assert public.compendium_detail(cid,'XMM',current_setting('test.version'),'XMM1') is null;
  assert public.compendium_detail(cid,'XPHB','wrong','extra') is null;
  assert not has_table_privilege('authenticated','ds_private.catalog_details','SELECT');
end $$;
reset role;
do $$
declare
  cid uuid := current_setting('test.new_campaign')::uuid;
  second_id uuid;
begin
  second_id := ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Separata');
  assert (select count(*) from ds_private.beta_entries where campaign_id=cid)=866;
  assert (select count(*) from ds_private.beta_entries where campaign_id=second_id)=865;
  assert not has_table_privilege('authenticated','ds_private.campaign_indexes','INSERT');
end $$;
delete from ds_private.catalog where version=current_setting('test.version') and entry='XMM1';
do $$
declare
  incomplete uuid;
begin
  incomplete := ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Incompleta');
  assert not exists (select from ds_private.campaign_sources where campaign_id=incomplete);
end $$;
insert into ds_private.catalog(source,version,edition,entry,label,description,dm_only,category)
values ('XMM',current_setting('test.version'),2024,'XMM1','Test 1','Fixture',true,'monster');
update ds_private.catalog set withdrawn=true where version=current_setting('test.version');
do $$
declare
  after_withdrawal uuid;
begin
  after_withdrawal := ds_private.bootstrap('35000000-0000-0000-0000-000000000001','Ritiro');
  assert not exists (select from ds_private.campaign_sources where campaign_id=after_withdrawal);
  assert not exists (select from ds_private.beta_entries where campaign_id=current_setting('test.new_campaign')::uuid);
end $$;
rollback;
