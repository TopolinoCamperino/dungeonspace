create table ds_private.pieces(
 id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns on delete cascade,
 scene text not null check(length(btrim(scene)) between 1 and 80), sheet uuid not null,
 unique(campaign_id,scene,sheet)
);
alter table ds_private.pieces enable row level security;
revoke all on ds_private.pieces from public,anon,authenticated;

create function public.place_piece(cid uuid,scene_name text,model uuid,clone boolean default false) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid:=model; body jsonb; piece uuid;
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') then raise insufficient_privilege;end if;
 select data into body from public.sheets(cid) where sheet_id=model;
 if not found then raise invalid_parameter_value;end if;
 if clone then
  target:=gen_random_uuid();
  perform public.save_sheet(cid,target,0,auth.uid(),body,'Istanza PNG da '||model);
 end if;
 insert into ds_private.pieces(campaign_id,scene,sheet) values(cid,btrim(scene_name),target) returning id into piece;
 return piece;
end $$;

create function public.pieces(cid uuid) returns table(id uuid,scene text,sheet uuid,label text,hp text,maximum text,controller uuid)
language sql stable security definer set search_path='' as $$
 select p.id,p.scene,p.sheet,s.data#>>'{fields,Nome}',s.data#>>'{fields,PF}',s.data#>>'{fields,PF massimi}',s.player
 from ds_private.pieces p join public.sheets(cid) s on p.sheet=s.sheet_id
 where p.campaign_id=cid order by p.scene,p.id
$$;
revoke execute on function public.pieces,public.place_piece from public,anon;
grant execute on function public.pieces,public.place_piece to authenticated;
