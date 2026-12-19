create table ds_private.views(
 campaign_id uuid, player uuid, generation int not null, redacted bytea not null, revised timestamptz not null default now(),
 primary key(campaign_id,player),
 foreign key(campaign_id,player) references public.memberships on delete cascade
);
alter table ds_private.views enable row level security;
revoke all on ds_private.views from public,anon,authenticated;

create function public.share_view(cid uuid,recipient uuid,version int,png text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.campaigns where id=cid for update;
 if coalesce(ds_private.campaign_role(cid),'') not in ('owner','dm') or not exists(select from public.memberships where campaign_id=cid and user_id=recipient and role='player') then raise insufficient_privilege;end if;
 if not exists(select from ds_private.published where campaign_id=cid and generation=version) then raise invalid_parameter_value;end if;
 delete from ds_private.views where campaign_id=cid and player=recipient;
 if png is not null then
  insert into ds_private.views(campaign_id,player,generation,redacted) values(cid,recipient,version,ds_private.png(png));
 end if;
end $$;

create function public.player_view(cid uuid,preview uuid default null) returns text
language sql stable security definer set search_path='' as $$
 select encode(v.redacted,'base64') from ds_private.views v join ds_private.published p using(campaign_id,generation)
 where v.campaign_id=cid and v.player=coalesce(preview,auth.uid())
 and (ds_private.campaign_role(cid) in ('owner','dm') or (preview is null and ds_private.campaign_role(cid)='player'))
$$;
revoke execute on function public.share_view,public.player_view from public,anon;
grant execute on function public.share_view,public.player_view to authenticated;
