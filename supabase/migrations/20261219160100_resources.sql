create function ds_private.validate_resource() returns trigger
language plpgsql set search_path='' as $$
declare balance bigint;
begin
 if new.action='resource' then
   select coalesce(sum(amount),0) into balance from ds_private.combat
   where campaign_id=new.campaign_id and session_id=new.session_id and piece_id=new.piece_id
     and action='resource' and detail=new.detail;
   if new.amount=0 or balance+new.amount<0 then raise invalid_parameter_value;end if;
 end if;
 return new;
end $$;
revoke execute on function ds_private.validate_resource from public,anon,authenticated;
create trigger check_balance before insert on ds_private.combat
for each row execute function ds_private.validate_resource();
