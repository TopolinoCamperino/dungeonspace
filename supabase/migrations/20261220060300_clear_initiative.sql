-- A cutoff keeps the original rolls in the session history.
alter table ds_private.published add column initiative_cutoff bigint not null default 0;

create or replace function ds_private.initiative_order(cid uuid,sid uuid) returns jsonb
language sql stable set search_path='' as $$
 with latest as (
   select distinct on (c.piece_id) c.piece_id,c.amount from ds_private.combat c
   join ds_private.published p on p.campaign_id=c.campaign_id
   where c.campaign_id=cid and c.session_id=sid and c.action='initiative'
     and c.sequence > p.initiative_cutoff and p.positions ? c.piece_id::text
   order by c.piece_id,c.sequence desc
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',piece_id,'score',amount)
   order by amount desc,piece_id),'[]') from latest
$$;

create function public.clear_initiative(cid uuid,sid uuid,expected uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.sessions where campaign_id=cid and id=sid and status='active')
 then raise invalid_parameter_value;end if;
 update ds_private.published set board_version=gen_random_uuid(),
   initiative_cutoff=greatest(initiative_cutoff,coalesce((
     select max(sequence) from ds_private.combat
     where campaign_id=cid and session_id=sid and action='initiative'
   ),0))
 where campaign_id=cid and board_version=expected and encounter is null;
 if not found then raise exception 'Scena cambiata o scontro in corso' using errcode='PT409';end if;
end $$;
revoke execute on function public.clear_initiative from public,anon;
grant execute on function public.clear_initiative to authenticated;
