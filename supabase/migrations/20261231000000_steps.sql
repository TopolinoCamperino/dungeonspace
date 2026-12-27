-- A master takes back the last actions of the table, one at a time, and may repeat them.
-- Triggers write what each action changes: the functions of the table stay as they are.
-- Every function already used by the open pages keeps its shape.
create table ds_private.steps(
 id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns on delete cascade,
 n bigint generated always as identity,
 -- By subject, what was there and what came: {"at:<piece>":{"a":…,"b":…}}.
 changes jsonb not null,undone boolean not null default false
);
alter table ds_private.steps enable row level security;
revoke all on ds_private.steps from public,anon,authenticated;
create index steps_by_campaign on ds_private.steps(campaign_id,n desc);

-- All the changes of one transaction are one step. What was undone cannot be repeated after a new one.
create function ds_private.remember(cid uuid,subject text,a jsonb,b jsonb) returns void
language plpgsql set search_path='' as $$
declare step uuid;
begin
 a:=coalesce(a,'null');b:=coalesce(b,'null');
 if a=b or current_setting('ds.still',true)='1' then return;end if;
 update ds_private.steps s set changes=s.changes||jsonb_build_object(subject,jsonb_build_object('a',coalesce(s.changes->subject->'a',a),'b',b))
 where s.campaign_id=cid and s.id=nullif(current_setting('ds.step',true),'')::uuid;
 if found then return;end if;
 delete from ds_private.steps s where s.campaign_id=cid and (s.undone or s.n<=(
  select o.n from ds_private.steps o where o.campaign_id=cid order by o.n desc offset 29 limit 1));
 insert into ds_private.steps(campaign_id,changes) values(cid,jsonb_build_object(subject,jsonb_build_object('a',a,'b',b))) returning id into step;
 perform set_config('ds.step',step::text,true);
end $$;

-- Another scene, a closed session, a deleted piece: what came before can no longer return.
create function ds_private.forget(cid uuid) returns void
language plpgsql set search_path='' as $$
begin
 delete from ds_private.steps where campaign_id=cid;
 perform set_config('ds.still','1',true);
end $$;

create function ds_private.remember_board() returns trigger
language plpgsql security definer set search_path='' as $$
declare piece text;
begin
 if (new.generation,new.scene) is distinct from (old.generation,old.scene) then
  perform ds_private.forget(new.campaign_id);return null;end if;
 if new.positions is distinct from old.positions then
  for piece in select p.id::text from ds_private.pieces p where p.campaign_id=new.campaign_id
   and old.positions->p.id::text is distinct from new.positions->p.id::text order by p.id loop
   perform ds_private.remember(new.campaign_id,'at:'||piece,old.positions->piece,new.positions->piece);
  end loop;
 end if;
 perform ds_private.remember(new.campaign_id,'doors',to_jsonb(old.opened),to_jsonb(new.opened));
 perform ds_private.remember(new.campaign_id,'fight',old.encounter,new.encounter);
 perform ds_private.remember(new.campaign_id,'cutoff',to_jsonb(old.initiative_cutoff),to_jsonb(new.initiative_cutoff));
 return null;
end $$;
create trigger b_remember after update on ds_private.published for each row execute function ds_private.remember_board();

create function ds_private.piece_state(p ds_private.pieces) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('label',p.label,'monster',p.monster,'hp',p.hp,'maximum',p.maximum,'temp',p.temp,'size',p.size,'conditions',p.conditions)
$$;
create function ds_private.remember_piece() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then perform ds_private.forget(old.campaign_id);
 else perform ds_private.remember(new.campaign_id,'piece:'||new.id,ds_private.piece_state(old),ds_private.piece_state(new));end if;
 return null;
end $$;
create trigger b_remember after update or delete on ds_private.pieces for each row execute function ds_private.remember_piece();

-- Of a sheet only the hit points and the death saves belong to the table.
create function ds_private.sheet_state(data jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_object_agg(k,data->'fields'->k) from unnest(array['PF','PF temporanei','Successi contro morte','Fallimenti contro morte']) k
$$;
create function ds_private.sheet_with(data jsonb,state jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_set(data,'{fields}',((data->'fields')-array(select jsonb_object_keys(state)))||jsonb_strip_nulls(state))
$$;
create function ds_private.remember_sheet() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_data jsonb; a jsonb; b jsonb;
begin
 if not exists(select from ds_private.pieces where campaign_id=new.campaign_id and sheet=new.sheet_id) then return null;end if;
 select data into old_data from ds_private.sheets where sheet_id=new.sheet_id and revision=new.revision-1 and campaign_id=new.campaign_id;
 if not found then return null;end if;
 a:=ds_private.sheet_state(old_data);b:=ds_private.sheet_state(new.data);
 if ds_private.sheet_with(old_data,b) is distinct from ds_private.sheet_with(new.data,b) then return null;end if;
 perform ds_private.remember(new.campaign_id,'sheet:'||new.sheet_id,a,b);
 return null;
end $$;
create trigger b_remember after insert on ds_private.sheets for each row when (new.campaign_id is not null) execute function ds_private.remember_sheet();

create function ds_private.remember_roll() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform ds_private.remember(new.campaign_id,'roll:'||new.author||':'||new.request,old.detail->'applied',new.detail->'applied');
 return null;
end $$;
create trigger b_remember after update on ds_private.messages for each row
when (old.detail->'applied' is distinct from new.detail->'applied') execute function ds_private.remember_roll();

create function ds_private.forget_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform ds_private.forget(new.campaign_id);
 return null;
end $$;
-- After the trigger that takes the fight off the table.
create trigger z_forget after update of status on ds_private.sessions for each row when (new.status='closed') execute function ds_private.forget_session();

-- A turn that returns does not give back the legendary actions.
create or replace function ds_private.renew_legendary() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if current_setting('ds.still',true)='1' then return null;end if;
 update ds_private.pieces p set monster=p.monster #- '{used,Azioni leggendarie}'
 where p.campaign_id=new.campaign_id and p.monster#>'{used,Azioni leggendarie}' is not null
  and p.id=(new.encounter->'order'->((new.encounter->>'at')::int)->>'id')::uuid;
 return null;
end $$;

-- The step in one word and its pieces: the page finds the names.
create function ds_private.step_of(step ds_private.steps) returns jsonb
language plpgsql stable set search_path='' as $$
declare c jsonb:=step.changes; a jsonb:=c#>'{fight,a}'; b jsonb:=c#>'{fight,b}'; what text; who jsonb;
begin
 if jsonb_typeof(b)='null' then what:='end';
 elsif jsonb_typeof(a)='null' then what:='start';
 elsif a->'order' is distinct from b->'order' then what:='order';
 elsif (a->'at',a->'round') is distinct from (b->'at',b->'round') then what:='turn';
 elsif c ? 'cutoff' then what:='initiative';end if;
 if what is null then
  with parts as (
   select split_part(e.key,':',2) as id,case split_part(e.key,':',1)
    when 'sheet' then 'points'
    when 'piece' then case
     when (e.value#>'{a,hp}',e.value#>'{a,temp}') is distinct from (e.value#>'{b,hp}',e.value#>'{b,temp}') then 'points'
     when e.value#>'{a,conditions}' is distinct from e.value#>'{b,conditions}' then 'condition' else 'creature' end
    when 'at' then case
     when jsonb_typeof(e.value->'a')='null' then 'put' when jsonb_typeof(e.value->'b')='null' then 'take'
     when (e.value->'a')-'shared'=(e.value->'b')-'shared' then 'sight' else 'move' end
    when 'doors' then 'door' else 'roll' end as kind
   from jsonb_each(c) e where e.key not in ('fight','cutoff')
  ), first as (select kind from parts order by array_position(array['points','condition','creature','put','take','move','sight','door','roll'],kind) limit 1)
  select first.kind,jsonb_agg(distinct p.id) filter (where p.id is not null) into what,who from first join parts using(kind)
   left join ds_private.pieces p on p.campaign_id=step.campaign_id and parts.id in (p.id::text,p.sheet::text) group by first.kind;
 end if;
 return jsonb_build_object('id',step.id,'what',what,'pieces',coalesce(who,'[]'));
end $$;

-- The step the page has shown, and no other. False when something else has changed it since: then it is let go.
create function public.step_back(cid uuid,step uuid,again boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare s ds_private.steps; board ds_private.published; one record; id text; was jsonb; back jsonb; p ds_private.pieces;
 sheet ds_private.sheets; sid uuid; good boolean:=true; hits int; piece uuid;
begin
 perform 1 from public.campaigns where campaigns.id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if again is null then raise invalid_parameter_value;end if;
 if again then select * into s from ds_private.steps x where x.campaign_id=cid and x.undone order by x.n limit 1;
 else select * into s from ds_private.steps x where x.campaign_id=cid and not x.undone order by x.n desc limit 1;end if;
 if s.id is distinct from step or step is null then raise exception 'Azione cambiata' using errcode='PT409';end if;
 select * into board from ds_private.published where campaign_id=cid for update;
 -- With the session paused the fight stays as it is.
 if exists(select from ds_private.sessions x where x.status<>'active' and x.id in
  ((board.encounter->>'sid')::uuid,(s.changes#>>'{fight,a,sid}')::uuid,(s.changes#>>'{fight,b,sid}')::uuid))
 then raise invalid_parameter_value;end if;
 for one in select e.key,e.value from jsonb_each(s.changes) e loop
  id:=split_part(one.key,':',2);was:=one.value->case when again then 'a' else 'b' end;
  good:=good and was=coalesce(case split_part(one.key,':',1)
   when 'at' then board.positions->id
   when 'doors' then to_jsonb(board.opened)
   when 'fight' then board.encounter
   when 'cutoff' then to_jsonb(board.initiative_cutoff)
   when 'piece' then (select ds_private.piece_state(x) from ds_private.pieces x where x.campaign_id=cid and x.id::text=split_part(one.key,':',2))
   when 'sheet' then (select ds_private.sheet_state(x.data) from ds_private.sheets x where x.campaign_id=cid and x.sheet_id::text=split_part(one.key,':',2) order by x.revision desc limit 1)
   when 'roll' then (select x.detail->'applied' from ds_private.messages x where x.campaign_id=cid
    and x.author::text=split_part(one.key,':',2) and x.request::text=split_part(one.key,':',3)) end,'null');
 end loop;
 if not good then
  -- Nor can what lies beyond it return.
  delete from ds_private.steps x where x.campaign_id=cid and case when again then x.undone else not x.undone end;
  return false;
 end if;
 select x.id into sid from ds_private.sessions x where x.campaign_id=cid and x.status='active' limit 1;
 perform set_config('ds.still','1',true);
 for one in select e.key,e.value from jsonb_each(s.changes) e loop
  id:=split_part(one.key,':',2);back:=one.value->case when again then 'b' else 'a' end;hits:=null;
  case split_part(one.key,':',1)
   when 'at' then board.positions:=case when jsonb_typeof(back)='null' then board.positions-id else board.positions||jsonb_build_object(id,back) end;
   when 'doors' then board.opened:=array(select x::int from jsonb_array_elements_text(back) with ordinality t(x,k) order by k);
   when 'fight' then board.encounter:=nullif(back,'null');
   when 'cutoff' then board.initiative_cutoff:=back::text::bigint;
   when 'piece' then
    p:=jsonb_populate_record(null::ds_private.pieces,back);
    update ds_private.pieces x set label=p.label,monster=nullif(back->'monster','null'),hp=p.hp,maximum=p.maximum,temp=p.temp,size=p.size,conditions=p.conditions
     where x.campaign_id=cid and x.id=split_part(one.key,':',2)::uuid;
    if one.value#>'{a,hp}' is distinct from one.value#>'{b,hp}' then hits:=p.hp;piece:=split_part(one.key,':',2)::uuid;end if;
   when 'sheet' then
    select * into sheet from ds_private.sheets x where x.campaign_id=cid and x.sheet_id::text=split_part(one.key,':',2) order by x.revision desc limit 1;
    perform public.save_sheet(cid,sheet.sheet_id,sheet.revision,sheet.player,ds_private.sheet_with(sheet.data,back),
     case when again then 'Azione ripetuta' else 'Azione annullata' end);
    if one.value#>'{a,PF}' is distinct from one.value#>'{b,PF}' then hits:=ds_private.whole(back->>'PF');
     select x.id into piece from ds_private.pieces x where x.campaign_id=cid and x.sheet=sheet.sheet_id limit 1;end if;
   when 'roll' then
    update ds_private.messages x set detail=case when jsonb_typeof(back)='null' then x.detail-'applied' else x.detail||jsonb_build_object('applied',back) end
    where x.campaign_id=cid and x.author::text=split_part(one.key,':',2) and x.request::text=split_part(one.key,':',3);
  end case;
  -- The register keeps what happened and tells how it ended.
  if hits is not null and sid is not null then
   insert into ds_private.combat(campaign_id,session_id,piece_id,author,request,action,amount,detail)
   values(cid,sid,piece,auth.uid(),gen_random_uuid(),'correction',hits,case when again then 'Azione ripetuta' else 'Azione annullata' end);
  end if;
 end loop;
 update ds_private.published set positions=board.positions,opened=board.opened,encounter=board.encounter,
  initiative_cutoff=board.initiative_cutoff,board_version=gen_random_uuid() where campaign_id=cid;
 update ds_private.steps x set undone=not again where x.id=s.id;
 return true;
end $$;

-- A piece takes another place in the order. Who is acting goes on acting.
create function public.set_turn(cid uuid,sid uuid,expected uuid,piece uuid,spot int) returns void
language plpgsql security definer set search_path='' as $$
declare board ds_private.published; roster jsonb; one jsonb; acting text; n int; at int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into board from ds_private.published where campaign_id=cid;
 if not found or board.board_version is distinct from expected then raise exception 'Scena cambiata' using errcode='PT409';end if;
 if board.encounter->>'sid' is distinct from sid::text or not exists(select from ds_private.sessions where campaign_id=cid and id=sid and status='active')
 then raise invalid_parameter_value;end if;
 roster:=board.encounter->'order';n:=jsonb_array_length(roster);acting:=roster->((board.encounter->>'at')::int)->>'id';
 select o,k-1 into one,at from jsonb_array_elements(roster) with ordinality t(o,k) where o->>'id'=piece::text;
 if one is null or spot is null or spot not between 0 and n-1 then raise invalid_parameter_value;end if;
 if spot=at then return;end if;
 roster:=roster-at;
 roster:=case when spot=n-1 then roster||jsonb_build_array(one) else jsonb_insert(roster,array[spot::text],one) end;
 select k-1 into at from jsonb_array_elements(roster) with ordinality t(o,k) where o->>'id'=acting;
 update ds_private.published set encounter=encounter||jsonb_build_object('order',roster,'at',at),board_version=gen_random_uuid() where campaign_id=cid;
end $$;

create or replace function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text; fog ds_private.fogged;
begin
 if snapshot is null then return null;end if;
 snapshot:=snapshot||jsonb_build_object('marks',(select coalesce(jsonb_agg(m.sketch||jsonb_build_object('id',m.id,'by',m.author) order by m.made),'[]')
  from ds_private.marks m join ds_private.published p using(campaign_id)
  where m.campaign_id=cid and m.scene is not distinct from p.scene));
 -- Only masters learn which map of the manuals is in use.
 if snapshot->>'dm'='true' then
  snapshot:=snapshot||jsonb_strip_nulls(jsonb_build_object(
   'undo',(select ds_private.step_of(s) from ds_private.steps s where s.campaign_id=cid and not s.undone order by s.n desc limit 1),
   'redo',(select ds_private.step_of(s) from ds_private.steps s where s.campaign_id=cid and s.undone order by s.n limit 1)));
  snapshot:=snapshot||coalesce((select jsonb_build_object('library',library) from ds_private.maps
   where id=(snapshot->>'image')::uuid and library is not null),'{}');
  fog:=ds_private.fog_ground(cid);
  if fog.unit is not null then
   snapshot:=snapshot||jsonb_build_object('fog',jsonb_build_object(
    'key',fog.key,'map',fog.map_id,'unit',fog.unit,'cols',fog.cols,'rows',fog.rows,
    'ready',(select cut is not distinct from fog.key from ds_private.maps where id=fog.map_id),
    'sight',(select sight from ds_private.scenes where id=fog.scene),
    'seen',(select encode(g.tiles,'hex') from ds_private.fog g where g.scene=fog.scene and g.player is null and g.grid=concat_ws('x',fog.unit,fog.cols,fog.rows)),
    'each',(select coalesce(jsonb_object_agg(g.player,encode(g.tiles,'hex')),'{}') from ds_private.fog g
     where g.scene=fog.scene and g.player is not null and g.grid=concat_ws('x',fog.unit,fog.cols,fog.rows))));
  end if;
 end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 select id,status into sid,state from ds_private.sessions where campaign_id=cid
 and (case when fight is null then status='active' else id=(fight->>'sid')::uuid end);
 if sid is null then return snapshot;end if;
 roster:=coalesce(fight->'order',ds_private.initiative_order(cid,sid));
 current_id:=roster->((fight->>'at')::int)->>'id';
 select coalesce(jsonb_agg(r.item order by r.n),'[]') into visible
 from jsonb_array_elements(roster) with ordinality r(item,n)
 where exists(select from jsonb_array_elements(snapshot->'tokens') t where t->>'id'=r.item->>'id');
 if not visible @> jsonb_build_array(jsonb_build_object('id',current_id)) then current_id:=null;end if;
 return snapshot || jsonb_build_object('combat',jsonb_build_object(
   'sid',sid,'paused',state='paused','round',coalesce((fight->>'round')::int,0),
   'current',current_id,'moved',case when current_id is not null then coalesce((fight->>'moved')::int,0) end,
   'order',visible));
end $$;

revoke all on function ds_private.remember,ds_private.forget,ds_private.remember_board,ds_private.piece_state,ds_private.remember_piece,
 ds_private.sheet_state,ds_private.sheet_with,ds_private.remember_sheet,ds_private.remember_roll,ds_private.forget_session,ds_private.step_of
 from public,anon,authenticated;
revoke all on function public.step_back,public.set_turn from public,anon;
grant execute on function public.step_back,public.set_turn to authenticated;
