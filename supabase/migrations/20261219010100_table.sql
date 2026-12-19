create table ds_private.table_events (
 campaign_id uuid references public.campaigns on delete cascade,
 actor uuid not null,
 request_id uuid not null,
 revision bigint not null,
 action jsonb not null,
 snapshot jsonb not null,
 primary key(campaign_id,actor,request_id),
 unique(campaign_id,revision)
);
alter table ds_private.table_events enable row level security;
revoke all on ds_private.table_events from public, anon, authenticated;

create function ds_private.initial_table() returns jsonb language sql immutable set search_path='' as $$
 select '{"revision":0,"tokens":[{"x":5,"y":4},{"x":9,"y":2}],"turn":0,"round":1,"open":false}'::jsonb
$$;

create function public.read_table(cid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege; end if;
 return coalesce((select snapshot from ds_private.table_events where campaign_id=cid order by revision desc limit 1),ds_private.initial_table());
end $$;

create function public.table_command(cid uuid, request uuid, expected bigint, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); actor_role text; prior ds_private.table_events;
 state jsonb; rev bigint; turn_no int; t jsonb; other_token jsonb;
 x int; y int; kind text:=payload->>'type';
begin
 perform 1 from public.campaigns where id=cid for update;
 actor_role:=ds_private.campaign_role(cid);
 if actor_role is null then raise insufficient_privilege; end if;
 if request is null or expected is null or kind is null or pg_column_size(payload)>2048 then raise invalid_parameter_value; end if;
 select * into prior from ds_private.table_events
 where campaign_id=cid and actor=uid and request_id=request;
 if found then
   if prior.action<>payload or prior.revision<>expected+1 then raise invalid_parameter_value; end if;
   return prior.snapshot;
 end if;
 state:=public.read_table(cid);
 rev:=(state->>'revision')::bigint;
 if rev<>expected then raise exception 'Aggiorna il tavolo' using errcode='PT409'; end if;
 turn_no:=(state->>'turn')::int;
 if actor_role='player' and (kind<>'move' or turn_no<>0 or state->>'controller' is distinct from uid::text) then
   raise insufficient_privilege;
 end if;
 case kind
 when 'door' then state:=state||jsonb_build_object('open',not (state->>'open')::boolean);
 when 'turn' then state:=state||jsonb_build_object('turn',1-turn_no,'round',(state->>'round')::int+turn_no);
 when 'reset' then state:=ds_private.initial_table();
 when 'assign' then
   if not exists(select from public.memberships where campaign_id=cid and user_id::text=payload->>'member' and role='player')
     then raise invalid_parameter_value; end if;
   state:=state||jsonb_build_object('controller',payload->>'member');
 when 'move' then
   if jsonb_typeof(payload->'x') is distinct from 'number' or jsonb_typeof(payload->'y') is distinct from 'number'
     or (payload->>'x') !~ '^([0-9]|1[01])$' or (payload->>'y') !~ '^[0-7]$' then raise invalid_parameter_value; end if;
   x:=(payload->>'x')::int; y:=(payload->>'y')::int;
   t:=state->'tokens'->turn_no;
   other_token:=state->'tokens'->(1-turn_no);
   if abs(x-(t->>'x')::int)+abs(y-(t->>'y')::int)<>1 or
      (x=(other_token->>'x')::int and y=(other_token->>'y')::int) then raise invalid_parameter_value; end if;
   if (x<6)<>((t->>'x')::int<6) and (y<>4 or not (state->>'open')::boolean) then
     raise exception 'Passaggio bloccato' using errcode='PT422';
   end if;
   state:=jsonb_set(state,array['tokens',turn_no::text],jsonb_build_object('x',x,'y',y));
 else raise invalid_parameter_value;
 end case;
 state:=state||jsonb_build_object('revision',rev+1);
 insert into ds_private.table_events values(cid,uid,request,rev+1,payload,state);
 perform realtime.send('{}'::jsonb,'changed','campaign:'||(select channel_id from public.campaigns where id=cid)::text,true);
 return state;
end $$;
revoke execute on function public.read_table,public.table_command,ds_private.initial_table from public,anon,authenticated;
grant execute on function public.read_table,public.table_command to authenticated;
