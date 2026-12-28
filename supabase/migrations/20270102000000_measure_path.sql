-- A measure may turn: the squares it passes through, between the first and the last.
-- Drawings already fixed, and pages still open, keep their shape.
create or replace function ds_private.sketch(raw jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare spot text; clean jsonb; stops jsonb:='[]'; stop jsonb;
begin
 if (raw->>'shape' in ('Raggio','Cubo','Cono','Linea','Misura') and jsonb_typeof(raw->'length')='number' and jsonb_typeof(raw->'from')='object') is not true
 then raise invalid_parameter_value;end if;
 if (raw->>'length')::numeric not between 0 and 100 then raise invalid_parameter_value;end if;
 clean:=jsonb_build_object('shape',raw->'shape','length',raw->'length');
 foreach spot in array array['from','to'] loop
  continue when spot='to' and coalesce(jsonb_typeof(raw->'to'),'null')='null';
  clean:=clean||jsonb_build_object(spot,ds_private.sketch_point(raw->spot));
 end loop;
 if coalesce(jsonb_typeof(raw->'via'),'null')='null' then return clean;end if;
 if (raw->>'shape'='Misura' and clean ? 'to' and jsonb_typeof(raw->'via')='array') is not true then raise invalid_parameter_value;end if;
 if jsonb_array_length(raw->'via')>30 then raise invalid_parameter_value;end if;
 for stop in select value from jsonb_array_elements(raw->'via') with ordinality order by ordinality loop
  stops:=stops||jsonb_build_array(ds_private.sketch_point(stop));
 end loop;
 return clean||jsonb_build_object('via',stops);
end $$;

create function ds_private.sketch_point(raw jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare x numeric; y numeric;
begin
 if (jsonb_typeof(raw->'x')='number' and jsonb_typeof(raw->'y')='number') is not true then raise invalid_parameter_value;end if;
 x:=(raw->>'x')::numeric;y:=(raw->>'y')::numeric;
 if x not between 0 and 9999 or y not between 0 and 9999 then raise invalid_parameter_value;end if;
 return jsonb_build_object('x',x,'y',y);
end $$;

revoke all on function ds_private.sketch_point from public,anon,authenticated;
