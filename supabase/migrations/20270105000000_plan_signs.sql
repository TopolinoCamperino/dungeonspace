-- Signs and notes that a master draws while preparing a map. They are part of
-- the plan, and reach the scene as contents of its layers: there the database
-- already keeps from the players what is of the masters or not discovered.
alter table ds_private.props
 add column drawing jsonb check(drawing is null or (jsonb_typeof(drawing)='object' and length(drawing::text)<=20000)),
 add column planned boolean not null default false;

-- What was moved while playing stays until the scene takes another version.
create function ds_private.lay_signs() returns trigger
language plpgsql set search_path='' as $$
declare sign jsonb;
begin
 delete from ds_private.props where scene=new.id and planned;
 for sign in select t.value from ds_private.plans p,
  jsonb_array_elements(case when jsonb_typeof(p.data->'signs')='array' then p.data->'signs' else '[]' end) with ordinality t(value,n)
  where p.map_id=new.map_id and p.revision=new.revision order by t.n limit 40 loop
  begin
   insert into ds_private.props(campaign_id,scene,layer,x,y,w,h,body,drawing,planned)
   values(new.campaign_id,new.id,sign->>'layer',(sign->>'x')::numeric,(sign->>'y')::numeric,(sign->>'w')::numeric,(sign->>'h')::numeric,
    btrim(sign->>'body'),nullif(sign->'drawing','null'),true);
  -- A sign written badly must not keep the map away from the table.
  exception when check_violation or not_null_violation or data_exception then null;
  end;
 end loop;
 return null;
end $$;
revoke all on function ds_private.lay_signs from public,anon,authenticated;
create trigger lay_signs after insert on ds_private.scenes for each row execute function ds_private.lay_signs();
create trigger lay_signs_again after update of revision,map_id on ds_private.scenes for each row
 when (old.revision is distinct from new.revision or old.map_id is distinct from new.map_id) execute function ds_private.lay_signs();

create or replace function ds_private.props_of(cid uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'layer',r.layer,'x',r.x,'y',r.y,'w',r.w,'h',r.h,'body',r.body,
  'image',r.picture is not null)||case when r.drawing is null then '{}' else jsonb_build_object('drawing',r.drawing) end order by r.made,r.id),'[]')
 from ds_private.props r where r.id in (select ds_private.seen_props(cid))
$$;
