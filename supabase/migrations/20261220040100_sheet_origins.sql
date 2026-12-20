-- Choices on a character sheet must also be available to the player receiving it.
create view ds_private.origin_choices as
 select campaign_id,category,description,jsonb_build_object(
   'entry',entry,'version',version,'source',source,'edition',edition,'label',label
 ) as ref
 from ds_private.beta_entries
 where source='XPHB' and not dm_only and category in ('class','race','background','feat');
revoke all on ds_private.origin_choices from public,anon,authenticated;

create function public.sheet_origins(cid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('category',category,'ref',ref,'description',description)
   order by category,ref->>'label',ref->>'entry'),'[]'::jsonb)
 from ds_private.origin_choices
 where campaign_id=cid and (select ds_private.campaign_role(cid)) is not null
$$;
revoke execute on function public.sheet_origins from public,anon;
grant execute on function public.sheet_origins to authenticated;

-- This covers save_sheet and revisions created by combat, spell imports and cloning.
create function ds_private.validate_origins() returns trigger
language plpgsql set search_path='' as $$
declare prior jsonb; choice record;
begin
 if not (new.data ? 'origins') then return new; end if;
 if jsonb_typeof(new.data->'origins') is distinct from 'object' then raise invalid_parameter_value; end if;
 select data->'origins' into prior from ds_private.sheets
 where campaign_id=new.campaign_id and sheet_id=new.sheet_id and player=new.player
 and revision=new.revision-1;
 for choice in select * from jsonb_each(new.data->'origins') loop
   if choice.key not in ('class','race','background','feat') then raise invalid_parameter_value;end if;
   if prior->choice.key is not distinct from choice.value then continue;end if;
   if not exists(select from ds_private.origin_choices
     where campaign_id=new.campaign_id and category=choice.key and ref=choice.value)
   then raise exception 'Scelta non disponibile per la scheda' using errcode='PT422';end if;
 end loop;
 return new;
end $$;
revoke execute on function ds_private.validate_origins from public,anon,authenticated;
create trigger validate_origins before insert on ds_private.sheets
for each row execute function ds_private.validate_origins();
