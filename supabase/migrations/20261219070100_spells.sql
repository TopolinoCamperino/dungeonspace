alter table ds_private.catalog add column category text not null default 'reference';
create function public.available_spells(cid uuid) returns table(entry text,label text,source text,version text)
language sql stable security definer set search_path='' as $$
 select c.entry,c.label,c.source,c.version from ds_private.catalog c
 join ds_private.campaign_sources s using(source,version,edition)
 where s.campaign_id=cid and ds_private.campaign_role(cid) is not null
 and c.category='spell' and c.edition=2024 and not c.withdrawn and not c.dm_only
 order by c.label,c.source,c.entry
$$;
create function public.learn_spell(cid uuid,sid uuid,expected int,source_id text,release_id text,spell text) returns int
language plpgsql security definer set search_path='' as $$
declare prev ds_private.sheets; item text; learned text;
begin
 perform 1 from public.campaigns where id=cid for update;
 select label||' ('||source||' v'||version||')' into item from public.available_spells(cid)
 where source=source_id and version=release_id and entry=spell;
 if not found then raise insufficient_privilege; end if;
 select * into prev from ds_private.sheets where sheet_id=sid and campaign_id=cid order by revision desc limit 1;
 if not found then raise insufficient_privilege;end if;
 learned:=concat_ws(chr(10),nullif(prev.data#>>'{fields,Incantesimi}',''),item);
 if length(learned)>3000 then raise invalid_parameter_value;end if;
 return public.save_sheet(cid,sid,expected,prev.player,jsonb_set(prev.data,'{fields,Incantesimi}',to_jsonb(learned)),'Compendio · '||left(spell,200));
end $$;
revoke execute on function public.available_spells,public.learn_spell from public,anon;
grant execute on function public.available_spells,public.learn_spell to authenticated;
