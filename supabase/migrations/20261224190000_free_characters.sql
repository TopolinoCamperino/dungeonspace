-- A player's character belongs to the player and is in one campaign at most.
-- Every revision carries the campaign where the character is now: null when it
-- is free. Sheets of the masters (personal=false) stay part of their campaign.
alter table ds_private.sheets drop constraint sheets_pkey;
alter table ds_private.sheets alter column campaign_id drop not null;
alter table ds_private.sheets add primary key (sheet_id,revision);
alter table ds_private.sheets add column personal boolean not null default false;
alter table ds_private.sheets add constraint free_sheets_are_personal check (campaign_id is not null or personal);
create index sheets_by_campaign on ds_private.sheets(campaign_id,sheet_id,revision desc);
create index characters_by_player on ds_private.sheets(player) where personal;

-- Nothing moves: characters of the current players only become theirs.
update ds_private.sheets s set personal=true
from (select distinct on (sheet_id) sheet_id,campaign_id,player from ds_private.sheets
  order by sheet_id,revision desc) latest
join public.memberships m on m.campaign_id=latest.campaign_id and m.user_id=latest.player and m.role='player'
where s.sheet_id=latest.sheet_id;

-- Serialize what happens to a sheet outside the lock of a campaign.
create function ds_private.lock_sheet(sid uuid) returns void
language sql set search_path='' as $$
 select pg_advisory_xact_lock(hashtextextended(sid::text,0))
$$;

create function ds_private.fighting(cid uuid,sid uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from ds_private.pieces p join ds_private.published b on b.campaign_id=p.campaign_id
  where p.campaign_id=cid and p.sheet=sid
   and b.encounter->'order' @> jsonb_build_array(jsonb_build_object('id',p.id)))
$$;

-- The caller holds the lock of the campaign.
create function ds_private.clear_pieces(cid uuid,sid uuid) returns void
language plpgsql set search_path='' as $$
declare token uuid;
begin
 if ds_private.fighting(cid,sid) then
  raise exception 'Concludi prima lo scontro' using errcode='PT409';
 end if;
 for token in select id from ds_private.pieces where campaign_id=cid and sheet=sid loop
  update ds_private.published set positions=positions-token::text,board_version=gen_random_uuid()
   where campaign_id=cid and positions ? token::text;
  -- Keep the session log when removing the piece.
  update ds_private.combat set piece_id=null where campaign_id=cid and piece_id=token;
  delete from ds_private.pieces where campaign_id=cid and id=token;
 end loop;
end $$;

create function ds_private.detach_character(cid uuid,sid uuid) returns void
language plpgsql set search_path='' as $$
begin
 perform ds_private.lock_sheet(sid);
 perform ds_private.clear_pieces(cid,sid);
 update ds_private.sheets set campaign_id=null where campaign_id=cid and sheet_id=sid;
end $$;

create or replace function public.save_sheet(cid uuid,sid uuid,expected int,assignee uuid,payload jsonb,motive text) returns int
language plpgsql security definer set search_path='' as $$
declare prev ds_private.sheets; actor text; own boolean;
begin
 if auth.uid() is null or sid is null or assignee is null then raise insufficient_privilege;end if;
 if cid is null then
  perform ds_private.lock_sheet(sid);
  if not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null)
  then raise insufficient_privilege;end if;
  actor:='player';
 else
  perform 1 from public.campaigns where id=cid for update;
  actor:=ds_private.campaign_role(cid);
  if actor is null then raise insufficient_privilege;end if;
 end if;
 select * into prev from ds_private.sheets where campaign_id is not distinct from cid and sheet_id=sid
  order by revision desc limit 1;
 if prev.sheet_id is null and exists(select from ds_private.sheets where sheet_id=sid)
 then raise insufficient_privilege;end if;
 if actor='player' and (assignee<>auth.uid() or (prev.player is not null and prev.player<>auth.uid())) then raise insufficient_privilege; end if;
 -- Not even the master takes a character away from its player.
 if prev.personal and assignee<>prev.player then raise insufficient_privilege;end if;
 if cid is not null and assignee is distinct from prev.player
 and not exists(select from public.memberships where campaign_id=cid and user_id=assignee)
 and not exists(select from public.campaigns where id=cid and owner_id=assignee) then raise insufficient_privilege; end if;
 if coalesce(prev.revision,0) is distinct from expected then raise exception 'Revisione non corrente' using errcode='PT409'; end if;
 if pg_column_size(payload)>64000 or payload->>'formula' is distinct from 'manual-v1' or
 jsonb_typeof(payload->'fields') is distinct from 'object' or length(btrim(coalesce(payload->'fields'->>'Nome',''))) not between 1 and 100 then raise invalid_parameter_value;end if;
 own:=cid is null or coalesce(prev.personal,false) or exists(
  select from public.memberships where campaign_id=cid and user_id=assignee and role='player');
 if own and prev.personal=false then
  update ds_private.sheets set personal=true where sheet_id=sid;
 end if;
 insert into ds_private.sheets(campaign_id,sheet_id,revision,author,player,reason,data,personal)
 values(cid,sid,expected+1,auth.uid(),assignee,motive,payload,own);
 return expected+1;
end $$;

-- Without a campaign: the free characters of the caller.
create or replace function public.sheets(cid uuid,history uuid default null)
returns table(sheet_id uuid,revision int,author uuid,player uuid,reason text,data jsonb,saved_at timestamptz)
language sql stable security definer set search_path='' as $$
 with latest as (select distinct on (s.sheet_id) s.sheet_id,s.revision,s.player from ds_private.sheets s
 where s.campaign_id=cid or (cid is null and s.campaign_id is null and s.player=auth.uid())
 order by s.sheet_id,s.revision desc)
 select s.sheet_id,s.revision,s.author,s.player,s.reason,s.data,s.saved_at
 from ds_private.sheets s join latest l on s.sheet_id=l.sheet_id
 where s.campaign_id is not distinct from cid
 and ((history is null and s.revision=l.revision) or s.sheet_id=history)
 and (ds_private.campaign_role(cid) in ('dm','owner') or
 ((cid is null or ds_private.campaign_role(cid)='player') and l.player=auth.uid() and s.player=auth.uid()))
 order by s.saved_at desc,s.revision desc
$$;

-- Players read the characters of the others, never the sheets of the masters.
create function public.party_sheets(cid uuid)
returns table(sheet_id uuid,revision int,author uuid,player uuid,reason text,data jsonb,saved_at timestamptz)
language sql stable security definer set search_path='' as $$
 select s.sheet_id,s.revision,s.author,s.player,'',s.data,s.saved_at
 from (select distinct on (a.sheet_id) a.* from ds_private.sheets a
  where a.campaign_id=cid order by a.sheet_id,a.revision desc) s
 where s.personal and s.player<>auth.uid() and ds_private.campaign_role(cid)='player'
 order by s.saved_at desc,s.sheet_id
$$;

create function public.my_characters()
returns table(sheet_id uuid,revision int,author uuid,player uuid,reason text,data jsonb,saved_at timestamptz,
 campaign_id uuid,campaign text)
language sql stable security definer set search_path='' as $$
 select s.sheet_id,s.revision,s.author,s.player,s.reason,s.data,s.saved_at,s.campaign_id,c.name
 from (select distinct on (a.sheet_id) a.* from ds_private.sheets a
  where a.personal and a.player=auth.uid() order by a.sheet_id,a.revision desc) s
 left join public.campaigns c on c.id=s.campaign_id
 order by s.saved_at desc,s.sheet_id
$$;

create or replace function public.delete_sheet(cid uuid,sid uuid,expected integer) returns void
language plpgsql security definer set search_path='' as $$
declare actor text; latest ds_private.sheets;
begin
 if cid is null then perform ds_private.lock_sheet(sid);
 else perform 1 from public.campaigns where id=cid for update;end if;
 actor:=ds_private.campaign_role(cid);
 select * into latest from ds_private.sheets
  where campaign_id is not distinct from cid and sheet_id=sid order by revision desc limit 1;
 -- A master can only release the character of a player.
 if not found or auth.uid() is null or (cid is not null and actor is null) or not (
  latest.player=auth.uid() or (coalesce(actor,'') in ('owner','dm') and not latest.personal)
 ) then raise insufficient_privilege;end if;
 if expected is distinct from latest.revision then
  raise exception 'Revisione non corrente' using errcode='PT409';
 end if;
 perform ds_private.clear_pieces(cid,sid);
 delete from ds_private.sheets where campaign_id is not distinct from cid and sheet_id=sid;
end $$;

-- A free character enters a campaign where its player already sits.
create function public.release_character(cid uuid,sid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare latest ds_private.sheets;
begin
 perform 1 from public.campaigns where id=cid for update;
 select * into latest from ds_private.sheets where campaign_id=cid and sheet_id=sid order by revision desc limit 1;
 if not found or not latest.personal or not (latest.player=auth.uid()
  or coalesce(ds_private.campaign_role(cid),'') in ('owner','dm')) then raise insufficient_privilege;end if;
 perform ds_private.detach_character(cid,sid);
end $$;

-- What an invitation opens, without using it. Only its recipient can ask.
create function public.invite_preview(code text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('campaign',c.name,'role',i.role)
 from ds_private.invites i join public.campaigns c on c.id=i.campaign_id
 where i.digest=sha256(convert_to(code,'UTF8')) and i.revoked_at is null and i.consumed_at is null
 and i.expires_at>statement_timestamp() and c.owner_id<>auth.uid()
 and i.recipient=(select lower(u.email) from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null)
$$;

-- A player joins with a character, a master alone. Both happen or neither does.
-- redeem_invite stays for the pages opened before this release.
-- A member can be invited again, to come back with a character: the role stays.
create or replace function public.redeem_invite(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target ds_private.invites%rowtype;
begin
  -- Same lock order as issue, revoke and removal, even when two clients race.
  perform 1 from public.campaigns c join ds_private.invites i on i.campaign_id=c.id
    where i.digest=sha256(convert_to(code,'UTF8')) and c.owner_id<>uid for update of c;
  if found then
    update ds_private.invites i set consumed_at=clock_timestamp()
      where i.digest=sha256(convert_to(code,'UTF8')) and i.revoked_at is null
        and i.consumed_at is null and i.expires_at>clock_timestamp()
        and i.recipient=(select lower(u.email) from auth.users u
          where u.id=uid and u.email_confirmed_at is not null)
      returning * into target;
  end if;
  if target.id is null then raise exception 'Invito non valido' using errcode='42501'; end if;
  insert into public.profiles(id) values(uid) on conflict do nothing;
  insert into public.memberships values(target.campaign_id,uid,target.role)
    on conflict do nothing;
  return target.campaign_id;
end $$;

create function public.join_campaign(code text,hero uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare cid uuid:=public.redeem_invite(code);
begin
 if ds_private.campaign_role(cid)='player' then
  if hero is null then raise exception 'Serve un personaggio' using errcode='PT422';end if;
  perform ds_private.lock_sheet(hero);
  if (select s.player from ds_private.sheets s where s.sheet_id=hero and s.campaign_id is null
   order by s.revision desc limit 1) is distinct from auth.uid()
  then raise exception 'Personaggio non libero' using errcode='PT409';end if;
  update ds_private.sheets set campaign_id=cid where sheet_id=hero;
 end if;
 return cid;
end $$;

-- Who leaves takes the characters along. Access ends at once even during a
-- fight: who is fighting stays on the board until the player or a master
-- releases the character.
create or replace function public.remove_member(cid uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns where id=cid and owner_id=auth.uid() for update;
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
  delete from public.memberships where campaign_id=cid and user_id=member;
  if not found then raise exception 'Operazione vietata' using errcode='42501'; end if;
  perform ds_private.detach_character(cid,s.sheet_id) from (
    select distinct sheet_id from ds_private.sheets
    where campaign_id=cid and personal and player=member) s
    where not ds_private.fighting(cid,s.sheet_id);
  update ds_private.invites set revoked_at=clock_timestamp() where campaign_id=cid
    and recipient=(select lower(email) from auth.users where id=member) and consumed_at is null;
  update public.campaigns set channel_id=gen_random_uuid() where id=cid;
end $$;

create function ds_private.free_characters() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update ds_private.sheets set campaign_id=null where campaign_id=old.id and personal;
 return old;
end $$;
create trigger free_characters before delete on public.campaigns
for each row execute function ds_private.free_characters();

revoke all on function ds_private.lock_sheet,ds_private.fighting,ds_private.clear_pieces,ds_private.detach_character,
 ds_private.free_characters from public,anon,authenticated;
revoke execute on function public.party_sheets,public.my_characters,public.release_character,
 public.invite_preview,public.join_campaign from public,anon;
grant execute on function public.party_sheets,public.my_characters,public.release_character,
 public.invite_preview,public.join_campaign to authenticated;

-- The checks on a new revision look at the sheet, wherever it is now. New
-- choices from the catalog of a campaign still need that campaign.
create or replace function ds_private.validate_origins() returns trigger
language plpgsql set search_path='' as $$
declare prior jsonb; choice record;
begin
 if not (new.data ? 'origins') then return new; end if;
 if jsonb_typeof(new.data->'origins') is distinct from 'object' then raise invalid_parameter_value; end if;
 select data->'origins' into prior from ds_private.sheets
 where sheet_id=new.sheet_id and player=new.player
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

create or replace function ds_private.validate_spellbook() returns trigger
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
 where sheet_id=new.sheet_id and player=new.player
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

create or replace function ds_private.validate_scores() returns trigger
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
  -- A free character follows the rules of the players.
  if new.campaign_id is not null and ds_private.campaign_role(new.campaign_id) is distinct from 'player' then return new; end if;
  if new.revision > 1 then
    select data into strict prior from ds_private.sheets
      where sheet_id=new.sheet_id and revision=new.revision-1;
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
