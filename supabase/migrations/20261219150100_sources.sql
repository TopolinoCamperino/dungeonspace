create function public.session_options(cid uuid) returns table(source text,version text)
language sql stable security definer set search_path='' as $$
 select s.source,s.version from ds_private.campaign_sources s
 where s.campaign_id=cid and s.edition=2024 and ds_private.campaign_role(cid) in ('owner','dm')
 and exists(select from ds_private.catalog c where (c.source,c.version,c.edition)=(s.source,s.version,s.edition) and not c.withdrawn)
 order by s.source,s.version
$$;

create function public.schedule_with_sources(cid uuid,starts_at timestamptz,tz text,meeting text,memo text,choices jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 sid:=public.schedule_session(cid,starts_at,tz,meeting,memo);
 if jsonb_typeof(choices) is distinct from 'array' or jsonb_array_length(choices)>100
 or exists(select from jsonb_array_elements(choices) e where not exists(
 select from public.session_options(cid) s where to_jsonb(s)=e))
 or (select count(distinct e) from jsonb_array_elements(choices) e)<>jsonb_array_length(choices)
 then raise invalid_parameter_value;end if;
 update ds_private.sessions set sources=choices where id=sid;
 return sid;
end $$;
revoke execute on function public.session_options,public.schedule_with_sources from public,anon;
grant execute on function public.session_options,public.schedule_with_sources to authenticated;
