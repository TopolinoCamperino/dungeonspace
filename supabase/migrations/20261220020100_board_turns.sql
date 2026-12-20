-- Freeze the initiative order for the duration of a fight.
alter table ds_private.published add column encounter jsonb;

create function ds_private.guard_encounter() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.encounter is not null then
  raise exception 'Concludi lo scontro prima di pubblicare' using errcode='PT409';
 end if;
 return new;
end $$;
create trigger guard_encounter before update of generation on ds_private.published
for each row execute function ds_private.guard_encounter();

create function ds_private.sync_session_board() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.status='active' and exists(
   select from ds_private.published where campaign_id=new.campaign_id and encounter->>'sid'<>new.id::text
 ) then raise exception 'Scontro sospeso' using errcode='PT409'; end if;
 update ds_private.published set board_version=gen_random_uuid(),
   encounter=case when new.status='closed' and encounter->>'sid'=new.id::text then null else encounter end
 where campaign_id=new.campaign_id;
 return new;
end $$;
create trigger sync_session_board after update of status on ds_private.sessions
for each row execute function ds_private.sync_session_board();

create function ds_private.sync_combat_board() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.action='initiative' and exists(
   select from ds_private.published where campaign_id=new.campaign_id and encounter is not null
 ) then raise exception 'Ordine già fissato' using errcode='PT409';end if;
 update ds_private.published set board_version=gen_random_uuid() where campaign_id=new.campaign_id;
 return new;
end $$;
create trigger sync_combat_board after insert on ds_private.combat
for each row execute function ds_private.sync_combat_board();
revoke all on function ds_private.guard_encounter,ds_private.sync_session_board,ds_private.sync_combat_board
 from public,anon,authenticated;

create function ds_private.initiative_order(cid uuid,sid uuid) returns jsonb
language sql stable set search_path='' as $$
 with latest as (
   select distinct on (c.piece_id) c.piece_id,c.amount from ds_private.combat c
   join ds_private.published p on p.campaign_id=c.campaign_id
   where c.campaign_id=cid and c.session_id=sid and c.action='initiative'
     and p.positions ? c.piece_id::text
   order by c.piece_id,c.sequence desc
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',piece_id,'score',amount)
   order by amount desc,piece_id),'[]') from latest
$$;
revoke all on function ds_private.initiative_order from public,anon,authenticated;

-- Reuse the board's existing filtered projection. Only visible participants
-- may contribute IDs or scores to an individual response.
alter function public.read_board(uuid,uuid) set schema ds_private;
revoke all on function ds_private.read_board from public,anon,authenticated;
create function public.read_board(cid uuid,known_image uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 snapshot jsonb:=ds_private.read_board(cid,known_image);
 fight jsonb; sid uuid; state text; roster jsonb; visible jsonb; current_id text;
begin
 if snapshot is null then return null;end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 select id,status into sid,state from ds_private.sessions where campaign_id=cid
 and (case when fight is null then status='active' else id=(fight->>'sid')::uuid end);
 if sid is null then return snapshot;end if;
 roster:=coalesce(fight->'order',ds_private.initiative_order(cid,sid));
 current_id:=roster->((fight->>'at')::int)->>'id';
 select coalesce(jsonb_agg(r.item order by r.n),'[]') into visible
 from jsonb_array_elements(roster) with ordinality r(item,n)
 where exists(select from jsonb_array_elements(snapshot->'tokens') t where t->>'id'=r.item->>'id');
 return snapshot || jsonb_build_object('combat',jsonb_build_object(
   'sid',sid,'paused',state='paused','round',coalesce((fight->>'round')::int,0),
   'current',case when visible @> jsonb_build_array(jsonb_build_object('id',current_id)) then current_id end,
   'order',visible));
end $$;

-- Every action uses the same campaign lock and snapshot version. A second
-- delivery of an old turn or damage command cannot change state again.
create function public.board_combat(cid uuid,sid uuid,expected uuid,action text,
 piece uuid default null,points int default null,rid uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 board ds_private.published; fight jsonb; roster jsonb; idx int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into board from ds_private.published where campaign_id=cid;
 if not found or board.board_version is distinct from expected then
   raise exception 'Scena cambiata' using errcode='PT409';end if;
 if not exists(select from ds_private.sessions where campaign_id=cid and id=sid and status='active')
 then raise invalid_parameter_value;end if;
 fight:=board.encounter;
 if action in ('initiative','damage','heal') then
   if rid is null or piece is null or not (board.positions ? piece::text)
     or (action<>'initiative' and points<=0) then raise invalid_parameter_value;end if;
   perform public.combat_command(cid,sid,piece,rid,action,points,'Mappa di campagna');
   return;
 elsif action='start' and fight is null then
   roster:=ds_private.initiative_order(cid,sid);
   if jsonb_array_length(roster)<2 then raise invalid_parameter_value;end if;
   fight:=jsonb_build_object('sid',sid,'round',1,'at',0,'order',roster);
 elsif action='next' and fight->>'sid'=sid::text then
   idx:=((fight->>'at')::int+1)%jsonb_array_length(fight->'order');
   fight:=fight || jsonb_build_object('at',idx,'round',(fight->>'round')::int+case when idx=0 then 1 else 0 end);
 elsif action='end' and fight->>'sid'=sid::text then
   fight:=null;
 else raise invalid_parameter_value;end if;
 update ds_private.published set encounter=fight,board_version=gen_random_uuid() where campaign_id=cid;
end $$;

alter function public.board_action(uuid,uuid,text,uuid,int,int,int) set schema ds_private;
revoke all on function ds_private.board_action from public,anon,authenticated;
create function public.board_action(cid uuid,expected uuid,action text,piece uuid default null,
 cx int default null,cy int default null,door int default null) returns void
language plpgsql security definer set search_path='' as $$
declare fight jsonb;
begin
 perform 1 from public.campaigns where id=cid for update;
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 select encounter into fight from ds_private.published where campaign_id=cid;
 if fight is not null then
   if not exists(select from ds_private.sessions where id=(fight->>'sid')::uuid and status='active')
     or (action='remove' and fight->'order' @> jsonb_build_array(jsonb_build_object('id',piece)))
     or (action='move' and ds_private.campaign_role(cid)='player'
       and piece::text is distinct from (fight->'order'->((fight->>'at')::int)->>'id'))
   then raise insufficient_privilege;end if;
 end if;
 perform ds_private.board_action(cid,expected,action,piece,cx,cy,door);
end $$;
revoke execute on function public.read_board,public.board_action,public.board_combat from public,anon;
grant execute on function public.read_board,public.board_action,public.board_combat to authenticated;
