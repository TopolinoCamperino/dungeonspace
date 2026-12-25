-- Only for the in-memory fixture: two players with campaigns and characters before the reset.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('60000000-0000-0000-0000-00000000000'||n)::uuid,'reset'||n||'@example.test',now() from generate_series(1,2) n;
select set_config('test.table',ds_private.bootstrap('60000000-0000-0000-0000-000000000001','Prima')::text,true);
insert into public.profiles(id,display_name) values('60000000-0000-0000-0000-000000000002','Ada');
insert into public.memberships values(current_setting('test.table')::uuid,'60000000-0000-0000-0000-000000000002','player');
-- One sheet of the master, one character in the campaign and a free one.
alter table ds_private.sheets disable trigger user;
insert into ds_private.sheets(campaign_id,sheet_id,revision,author,player,reason,data,personal)
select case when n<3 then current_setting('test.table')::uuid end,('61000000-0000-0000-0000-00000000000'||n)::uuid,1,
 u,u,'Prima','{"formula":"manual-v1","fields":{"Nome":"Ada"}}',n>1
from generate_series(1,3) n cross join lateral (select ('60000000-0000-0000-0000-00000000000'||least(n,2))::uuid u) p;
select set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000001',true);
select public.place_piece(current_setting('test.table')::uuid,'Sala','61000000-0000-0000-0000-000000000002');
select public.schedule_session(current_setting('test.table')::uuid,now()+interval '1 day','Europe/Rome','','');
select set_config('test.catalog',(select count(*) from ds_private.catalog)::text,true);

-- apply migration

do $$
declare t record; n bigint;
begin
 -- Every table that belongs to a campaign.
 for t in select table_schema s,table_name r from information_schema.columns join information_schema.tables using(table_schema,table_name)
  where column_name='campaign_id' and table_type='BASE TABLE' and table_schema in ('public','ds_private') loop
  execute format('select count(*) from %I.%I',t.s,t.r) into n;
  if n<>0 then raise exception 'Righe rimaste in %',t.r;end if;
 end loop;
 if exists(select from public.campaigns) then raise exception 'Campagne rimaste';end if;
 if (select count(*) from auth.users where email like 'reset%')<>2
  or (select display_name from public.profiles where id='60000000-0000-0000-0000-000000000002')<>'Ada'
 then raise exception 'Account toccati';end if;
 if (select count(*) from ds_private.catalog)::text<>current_setting('test.catalog') then raise exception 'Compendio toccato';end if;
 perform set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000002',true);
 if exists(select from public.my_characters()) then raise exception 'Personaggi rimasti';end if;
 perform public.create_campaign('Nuova');
end $$;
rollback;
