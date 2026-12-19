create table ds_private.combat(
 campaign_id uuid references public.campaigns on delete cascade, session_id uuid references ds_private.sessions on delete cascade,
 piece_id uuid references ds_private.pieces on delete cascade,author uuid,request uuid,
 action text not null,amount integer,detail text not null check(length(btrim(detail)) between 1 and 200),
 sequence bigint generated always as identity, primary key(campaign_id,author,request)
);
alter table ds_private.combat enable row level security;
revoke all on ds_private.combat from public,anon,authenticated;

create function public.combat_command(cid uuid,sid uuid,piece uuid,rid uuid,kind text,points int,reason text) returns bigint
language plpgsql security definer set search_path='' as $$
declare prev ds_private.combat; record_id bigint; target record; hp int; temp int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select * into prev from ds_private.combat where campaign_id=cid and request=rid and author=auth.uid();
 if found then
  if (prev.session_id,prev.piece_id,prev.action,prev.amount,prev.detail) is distinct from (sid,piece,kind,points,reason) then raise invalid_parameter_value;end if;
  return prev.sequence;
 end if;
 if not exists(select from ds_private.sessions where id=sid and campaign_id=cid and status='active') then raise invalid_parameter_value;end if;
 select s.* into target from ds_private.pieces p join public.sheets(cid) s on s.sheet_id=p.sheet where p.campaign_id=cid and p.id=piece;
 if not found or kind not in ('initiative','attack','damage','heal','concentration','mastery','reaction','resource','correction')
 or points is null or points not between -1000 and 1000 then raise invalid_parameter_value;end if;
 if kind in ('damage','heal','correction') then
  if points<0 then raise invalid_parameter_value;end if;
  hp:=(target.data#>>'{fields,PF}')::int;
  temp:=greatest(0,nullif(target.data#>>'{fields,PF temporanei}','')::int);
  if hp is null then raise invalid_parameter_value; end if;
  if kind='damage' then
   hp:=greatest(0,hp-greatest(0,points-temp));
   target.data:=jsonb_set(target.data,'{fields,PF temporanei}',to_jsonb(greatest(0,temp-points)::text));
  elsif kind='heal' then hp:=least(hp+points,nullif(target.data#>>'{fields,PF massimi}','')::int);
  else hp:=points;end if;
  target.data:=jsonb_set(target.data,'{fields,PF}',to_jsonb(hp::text));
  perform public.save_sheet(cid,target.sheet_id,target.revision,target.player,target.data,kind||' · '||reason);
 elsif kind='resource' then
  target.data:=jsonb_set(target.data,'{fields,Risorse}',to_jsonb(concat_ws(chr(10),target.data#>>'{fields,Risorse}',reason||' '||points)));
  perform public.save_sheet(cid,target.sheet_id,target.revision,target.player,target.data,'Risorse · '||reason);
 end if;
 insert into ds_private.combat(campaign_id,session_id,piece_id,author,request,action,amount,detail)
 values(cid,sid,piece,auth.uid(),rid,kind,points,reason) returning sequence into record_id;
 return record_id;
end $$;

create function public.combat_log(cid uuid,sid uuid) returns table(piece uuid,actor uuid,kind text,points int,reason text,seq bigint)
language sql stable security definer set search_path='' as $$
 select piece_id,author,action,amount,detail,sequence from ds_private.combat
 where campaign_id=cid and session_id=sid and ds_private.campaign_role(cid) in ('owner','dm') order by sequence desc
$$;
revoke execute on function public.combat_log,public.combat_command from public,anon;
grant execute on function public.combat_log,public.combat_command to authenticated;
