-- Keep measures and previous sketches readable. The 2024 format adds the
-- dimensions, placement mode and token anchor of an area.
create or replace function ds_private.sketch(raw jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare spot text; x numeric; y numeric; clean jsonb; point jsonb; form text:=raw->>'shape'; revised boolean;
 stops jsonb:='[]'; stop jsonb;
begin
 revised:=coalesce(raw->'rules'='2024'::jsonb,false);
 if ((case when revised then form in ('Sfera','Cilindro','Cubo','Cono','Linea','Emanazione')
       else form in ('Raggio','Cubo','Cono','Linea','Misura') end)
     and jsonb_typeof(raw->'length')='number' and jsonb_typeof(raw->'from')='object') is not true
 then raise invalid_parameter_value;end if;
 if (raw->>'length')::numeric not between (case when revised then 0.01 else 0 end) and 100
 then raise invalid_parameter_value;end if;
 clean:=jsonb_build_object('shape',raw->'shape','length',raw->'length');
 foreach spot in array array['from','to'] loop
  continue when spot='to' and coalesce(jsonb_typeof(raw->'to'),'null')='null';
  point:=ds_private.sketch_point(raw->spot);
  x:=(point->>'x')::numeric;y:=(point->>'y')::numeric;
  if revised and spot='from' and form<>'Emanazione' and raw->'free' is distinct from 'true'::jsonb
    and (x<>trunc(x) or y<>trunc(y)) then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object(spot,point);
 end loop;
 if not revised then
  if coalesce(jsonb_typeof(raw->'via'),'null')='null' then return clean;end if;
  if (form='Misura' and clean ? 'to' and jsonb_typeof(raw->'via')='array') is not true then raise invalid_parameter_value;end if;
  if jsonb_array_length(raw->'via')>30 then raise invalid_parameter_value;end if;
  for stop in select value from jsonb_array_elements(raw->'via') with ordinality order by ordinality loop
   stops:=stops||jsonb_build_array(ds_private.sketch_point(stop));
  end loop;
  return clean||jsonb_build_object('via',stops);
 end if;
 clean:=clean||jsonb_build_object('rules',2024);
 foreach spot in array array['free','ignoreCover','includeOrigin','follows'] loop
  continue when not (raw ? spot);
  if jsonb_typeof(raw->spot) is distinct from 'boolean' then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object(spot,raw->spot);
 end loop;
 foreach spot in array array['width','height','offset','faceDepth','sourceSize'] loop
  continue when not (raw ? spot);
  if jsonb_typeof(raw->spot) is distinct from 'number' then raise invalid_parameter_value;end if;
  x:=(raw->>spot)::numeric;
  if (case spot when 'offset' then x not between 0 and 1
     when 'faceDepth' then x not between 0 and 1
     when 'sourceSize' then x not between 1 and 20 or x<>trunc(x)
     else x not between 0.01 and 100 end) then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object(spot,raw->spot);
 end loop;
 if form='Cilindro' then
  if (raw->>'base' in ('top','bottom') and raw ? 'height') is not true then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object('base',raw->'base');
 end if;
 if form='Cubo' and raw ? 'face' then
  if (raw->>'face' in ('side','top','bottom') and raw ? 'faceDepth') is not true then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object('face',raw->'face');
 end if;
 if form='Linea' and not (raw ? 'width') then raise invalid_parameter_value;end if;
 if form='Emanazione' then
  if (jsonb_typeof(raw->'source')='string' and raw->>'source' ~
      '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and raw ? 'sourceSize') is not true
  then raise invalid_parameter_value;end if;
  clean:=clean||jsonb_build_object('source',raw->'source');
 end if;
 return clean;
end $$;
