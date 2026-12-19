create table ds_private.messages(
 campaign_id uuid references public.campaigns on delete cascade, author uuid, request uuid,
 sent timestamptz not null default clock_timestamp(), content text not null check(length(btrim(content)) between 1 and 500),
 whispered boolean not null, mode text not null, result jsonb,
 primary key(campaign_id,author,request)
);
alter table ds_private.messages enable row level security;
revoke all on ds_private.messages from public,anon,authenticated;

create function public.post_message(cid uuid,rid uuid,body text,hidden boolean,style text default 'normal')
returns jsonb language plpgsql security definer set search_path='' as $$
declare old ds_private.messages; parts text[]; dice int[]:='{}'; sides int; amount int; bonus int;
 outcome jsonb; total int:=0; sample int;
begin
 perform 1 from public.campaigns where id=cid for update;
 if ds_private.campaign_role(cid) is null then raise insufficient_privilege;end if;
 select * into old from ds_private.messages where campaign_id=cid and request=rid and author=auth.uid();
 if found then
  if (old.content,old.whispered,old.mode) is distinct from (body,hidden,style) then raise invalid_parameter_value;end if;
  return old.result;
 end if;
 if style not in ('normal','advantage','disadvantage') or length(body)>500 then raise invalid_parameter_value;end if;
 if left(body,1)='/' then
  parts:=regexp_match(body,'^/r ([1-9]|1[0-9]|20)d(4|6|8|10|12|20|100)([+-][0-9]{1,2})?$');
  if parts is null then raise invalid_parameter_value;end if;
  amount:=parts[1]::int;sides:=parts[2]::int;bonus:=coalesce(parts[3]::int,0);
  if style<>'normal' then
   if amount<>1 or sides<>20 then raise invalid_parameter_value;end if;
   amount:=2;
  end if;
  for i in 1..amount loop
   -- The first byte of a random v4 UUID contains no version or variant bits.
   loop
    sample:=get_byte(uuid_send(gen_random_uuid()),0);
    exit when sample<256-256%sides;
   end loop;
   dice:=array_append(dice,1+sample%sides);total:=total+dice[i];
  end loop;
  if style='advantage' then total:=greatest(dice[1],dice[2]);
  elsif style='disadvantage' then total:=least(dice[1],dice[2]);end if;
  outcome:=jsonb_build_object('dice',dice,'bonus',bonus,'total',total+bonus);
 elsif style<>'normal' then raise invalid_parameter_value;
 end if;
 insert into ds_private.messages(campaign_id,author,request,content,whispered,mode,result) values(cid,auth.uid(),rid,body,hidden,style,outcome);
 return outcome;
end $$;

create function public.messages(cid uuid) returns table(sender uuid,request uuid,sent timestamptz,content text,whispered boolean,mode text,result jsonb)
language sql stable security definer set search_path='' as $$
 select m.author,m.request,m.sent,m.content,m.whispered,m.mode,m.result from ds_private.messages m
 where campaign_id=cid and ds_private.campaign_role(cid) is not null
 and (not m.whispered or m.author=auth.uid() or ds_private.campaign_role(cid) in ('owner','dm'))
 order by m.sent desc,m.request limit 100
$$;
revoke execute on function public.messages, public.post_message from public,anon;
grant execute on function public.messages, public.post_message to authenticated;
