-- Stat positions are zero-based, in the same order as packages/domain/sheet.ts.
-- Use a server-owned allowlist even for manual or R2 backgrounds.
create function ds_private.score_stats(bg text) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce($rules${
  "aberrant heir": [0, 2, 5],
  "acolyte": [3, 4, 5],
  "agent of the ninth quill": [1, 3, 5],
  "archaeologist": [1, 3, 4],
  "artisan": [0, 1, 3],
  "bejeweled conclave spy": [1, 4, 5],
  "charlatan": [1, 2, 5],
  "chondathan freebooter": [0, 1, 4],
  "cosmic dawn experiment": [0, 1, 2],
  "covenant of the grave recruit": [0, 3, 4],
  "criminal": [1, 2, 3],
  "crucible storm chaser": [0, 2, 3],
  "dead magic dweller": [0, 2, 4],
  "dragon cultist": [1, 2, 3],
  "emerald enclave caretaker": [2, 3, 4],
  "entertainer": [0, 1, 5],
  "familiar trainer": [2, 3, 4],
  "farmer": [0, 2, 4],
  "flaming fist mercenary": [0, 2, 5],
  "genie touched": [1, 4, 5],
  "guard": [0, 3, 4],
  "guide": [1, 2, 4],
  "harper": [1, 3, 5],
  "haunted one": [2, 4, 5],
  "hermit": [2, 4, 5],
  "horizon weaver initiate": [1, 2, 4],
  "house agent": [0, 3, 5],
  "house cannith heir": [0, 1, 3],
  "house deneith heir": [0, 2, 4],
  "house ghallanda heir": [1, 4, 5],
  "house jorasco heir": [1, 2, 4],
  "house kundarak heir": [0, 2, 3],
  "house lyrandar heir": [0, 1, 5],
  "house medani heir": [1, 3, 4],
  "house orien heir": [1, 2, 3],
  "house phiarlan heir": [1, 4, 5],
  "house sivis heir": [3, 4, 5],
  "house tharashk heir": [2, 3, 4],
  "house thuranni heir": [1, 3, 5],
  "house vadalis heir": [2, 4, 5],
  "ice fisher": [0, 1, 2],
  "inquisitive": [2, 3, 5],
  "investigator": [3, 4, 5],
  "knight of the gauntlet": [0, 3, 4],
  "lords' alliance vassal": [0, 3, 5],
  "merchant": [2, 3, 5],
  "mist wanderer": [1, 2, 4],
  "moonwell pilgrim": [2, 4, 5],
  "mulhorandi tomb raider": [1, 2, 3],
  "mythalkeeper": [3, 4, 5],
  "noble": [0, 3, 5],
  "phantasmic circus trouper": [1, 2, 5],
  "purple dragon squire": [0, 4, 5],
  "rashemi wanderer": [0, 2, 5],
  "sage": [2, 3, 4],
  "sailor": [0, 1, 4],
  "scribe": [1, 3, 4],
  "seer apprentice": [3, 4, 5],
  "shadowmasters exile": [1, 3, 5],
  "soldier": [0, 1, 2],
  "spellfire initiate": [2, 3, 5],
  "spirit medium": [2, 3, 4],
  "ward of the sheltering hands": [2, 4, 5],
  "wayfarer": [1, 4, 5],
  "zhentarim mercenary": [0, 1, 5],
  "artigiano": [0, 1, 3],
  "ciarlatano": [1, 2, 5],
  "intrattenitore": [0, 1, 5],
  "contadino": [0, 2, 4],
  "agricoltore": [0, 2, 4],
  "guardia": [0, 3, 4],
  "eremita": [2, 4, 5],
  "mercante": [2, 3, 5],
  "nobile": [0, 3, 5],
  "marinaio": [0, 1, 4],
  "scriba": [1, 3, 4],
  "viandante": [1, 4, 5],
  "vagabondo": [1, 4, 5],
  "accolito": [3, 4, 5],
  "criminale": [1, 2, 3],
  "sapiente": [2, 3, 4],
  "saggio": [2, 3, 4],
  "soldato": [0, 1, 2],
  "guida": [1, 2, 4]
}$rules$::jsonb ->
    lower(replace(btrim(bg), '’', '''')), '[]'::jsonb)
$$;
revoke all on function ds_private.score_stats(text) from public, anon, authenticated;

create function ds_private.validate_scores() returns trigger
language plpgsql set search_path='' as $$
declare
  prior jsonb;
  f jsonb := new.data->'fields';
  plan jsonb := new.data->'abilities';
  labels text[] := array['Forza','Destrezza','Costituzione','Intelligenza','Saggezza','Carisma'];
  allowed jsonb;
  vals int[] := '{}';
  costs int[] := array[0,1,2,3,4,5,7,9];
  points int := 0;
  increases int := 0;
  base int;
  bonus int;
  label text;
  i int;
begin
  if ds_private.campaign_role(new.campaign_id) is distinct from 'player' then return new; end if;
  if new.revision > 1 then
    select data into strict prior from ds_private.sheets
      where campaign_id=new.campaign_id and sheet_id=new.sheet_id and revision=new.revision-1;
    -- Allow normal play on existing sheets, including legacy and DM-edited scores.
    foreach label in array labels loop
      if f->label is distinct from (prior->'fields')->label or
         f->('mod-v1/'||label) is distinct from (prior->'fields')->('mod-v1/'||label) then
        raise sqlstate 'PT400' using message='Caratteristiche riservate al master';
      end if;
    end loop;
    if plan is distinct from prior->'abilities' then
      raise sqlstate 'PT400' using message='Assegnazione iniziale non modificabile';
    end if;
    if plan is not null and
       ds_private.score_stats(coalesce(new.data#>>'{origins,background,label}', f->>'Background')) is distinct from
       ds_private.score_stats(coalesce(prior#>>'{origins,background,label}', prior#>>'{fields,Background}')) then
      raise sqlstate 'PT400' using message='Cambio di bonus riservato al master';
    end if;
    return new;
  end if;
  if jsonb_typeof(plan->'base') is distinct from 'array' or
     jsonb_typeof(plan->'bonus') is distinct from 'array' or
     coalesce(plan->>'method','') not in ('standard','points') then
    raise sqlstate 'PT400' using message='Metodo mancante o non valido';
  end if;
  if jsonb_array_length(plan->'base')<>6 or jsonb_array_length(plan->'bonus')<>6 then
    raise sqlstate 'PT400' using message='Sono richiesti sei punteggi';
  end if;
  allowed := ds_private.score_stats(coalesce(new.data#>>'{origins,background,label}', f->>'Background'));
  for i in 0..5 loop
    label := labels[i+1];
    if jsonb_typeof(plan->'base'->i) is distinct from 'number' or
       jsonb_typeof(plan->'bonus'->i) is distinct from 'number' or
       (plan->'base'->>i) !~ '^(8|9|1[0-5])$' or
       (plan->'bonus'->>i) !~ '^[012]$' then
      raise sqlstate 'PT400' using message='Valore non ammesso';
    end if;
    base := (plan->'base'->>i)::int;
    bonus := (plan->'bonus'->>i)::int;
    if (bonus>0 and not (allowed @> jsonb_build_array(i))) or
       f->label is distinct from to_jsonb((base+bonus)::text) or f ? ('mod-v1/'||label) then
      raise sqlstate 'PT400' using message='Totale o bonus non valido';
    end if;
    vals := array_append(vals,base);
    points := points + costs[base-7];
    increases := increases + bonus;
  end loop;
  if increases<>jsonb_array_length(allowed) or points<>27 or
     (plan->>'method'='standard' and not (vals @> array[15,14,13,12,10,8])) then
    raise sqlstate 'PT400' using message='Distribuzione non valida';
  end if;
  return new;
end $$;
revoke all on function ds_private.validate_scores() from public, anon, authenticated;
create trigger validate_scores before insert on ds_private.sheets
for each row execute function ds_private.validate_scores();
