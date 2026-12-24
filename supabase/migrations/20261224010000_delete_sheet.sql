-- Serialize with save_sheet, placement and campaign actions.
create function public.delete_sheet(cid uuid, sid uuid, expected integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor text;
  latest ds_private.sheets;
  token uuid;
begin
  perform 1 from public.campaigns where id=cid for update;
  actor := ds_private.campaign_role(cid);
  select * into latest from ds_private.sheets
    where campaign_id=cid and sheet_id=sid order by revision desc limit 1;
  if not found or actor is null or not (
    actor in ('owner','dm') or (actor='player' and latest.player=auth.uid())
  ) then raise insufficient_privilege; end if;
  if expected is distinct from latest.revision then
    raise exception 'Revisione non corrente' using errcode='PT409';
  end if;
  for token in select id from ds_private.pieces where campaign_id=cid and sheet=sid loop
    if exists (select from ds_private.published where campaign_id=cid and
        encounter->'order' @> jsonb_build_array(jsonb_build_object('id',token))) then
      raise exception 'Concludi lo scontro prima di eliminare la scheda' using errcode='PT409';
    end if;
    update ds_private.published set positions=positions-token::text,board_version=gen_random_uuid()
      where campaign_id=cid and positions ? token::text;
    -- Keep the session log when removing the piece.
    update ds_private.combat set piece_id=null where campaign_id=cid and piece_id=token;
    delete from ds_private.pieces where campaign_id=cid and id=token;
  end loop;
  delete from ds_private.sheets where campaign_id=cid and sheet_id=sid;
end $$;
revoke execute on function public.delete_sheet(uuid,uuid,integer) from public,anon;
grant execute on function public.delete_sheet(uuid,uuid,integer) to authenticated;
