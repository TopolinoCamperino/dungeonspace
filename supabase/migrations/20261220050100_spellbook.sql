-- The beta spellbook is XPHB 2024 only. Each release maps entry IDs to display names.
-- Preserve fields.Incantesimi verbatim, including imports from older clients.
create function ds_private.validate_spellbook() returns trigger
language plpgsql set search_path='' as $$
declare
 book jsonb:=new.data->'spellbook';
 prior jsonb;
 names text;
 valid boolean;
begin
 new.data:=new.data #- '{fields,Incantesimi appresi}';
 if book is null then return new; end if;
 if jsonb_typeof(book)<>'object' or exists(
   select from jsonb_each(book) where jsonb_typeof(value)<>'object' or value='{}'
 ) then raise invalid_parameter_value; end if;

 select data->'spellbook' into prior from ds_private.sheets
 where campaign_id=new.campaign_id and sheet_id=new.sheet_id and player=new.player
 and revision=new.revision-1;

 with chosen as (
   select v.key as version, e.key as entry, e.value as label
   from jsonb_each(book) v cross join lateral jsonb_each(v.value) e
 )
 select string_agg(c.label#>>'{}',', ' order by c.label#>>'{}',c.entry),
   count(*)=count(distinct c.entry) and coalesce(bool_and(
     (prior->c.version->c.entry is not distinct from c.label) or
     (s.entry is not null and to_jsonb(s.label)=c.label)
   ),true)
 into names,valid
 from chosen c left join public.available_spells(new.campaign_id) s
 on s.source='XPHB' and s.version=c.version and s.entry=c.entry;
 if not valid then raise exception 'Incantesimo non disponibile' using errcode='PT422';end if;
 if names is not null then
   new.data:=jsonb_set(new.data,'{fields,Incantesimi appresi}',to_jsonb(names));
 end if;
 if pg_column_size(new.data)>64000 then raise invalid_parameter_value;end if;
 return new;
end $$;
revoke execute on function ds_private.validate_spellbook from public,anon,authenticated;
create trigger validate_spellbook before insert on ds_private.sheets
for each row execute function ds_private.validate_spellbook();

create or replace function public.learn_spell(cid uuid,sid uuid,expected int,source_id text,release_id text,spell text) returns int
language plpgsql security definer set search_path='' as $$
declare prev ds_private.sheets; item text; book jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 select label into item from public.available_spells(cid)
 where source=source_id and version=release_id and entry=spell;
 if not found then raise insufficient_privilege;end if;
 select * into prev from ds_private.sheets where sheet_id=sid and campaign_id=cid order by revision desc limit 1;
 if not found or (prev.player<>auth.uid() and ds_private.campaign_role(cid)='player')
 then raise insufficient_privilege;end if;
 book:=coalesce(prev.data->'spellbook','{}');
 if book->release_id->>spell=item then return prev.revision;end if;
 book:=book||jsonb_build_object(release_id,coalesce(book->release_id,'{}')||jsonb_build_object(spell,item));
 return public.save_sheet(cid,sid,expected,prev.player,jsonb_set(prev.data,'{spellbook}',book),'Compendio · '||left(spell,200));
end $$;
