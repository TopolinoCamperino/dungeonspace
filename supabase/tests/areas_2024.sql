begin;
do $$
declare
 line jsonb:='{"rules":2024,"shape":"Linea","length":7,"width":2,"from":{"x":2,"y":1},"to":{"x":5.23,"y":3.4},"offset":0.2,"includeOrigin":true}';
 source jsonb:='{"rules":2024,"shape":"Emanazione","length":3,"from":{"x":2,"y":4},"source":"ec26eefc-859a-4bf8-a922-b8ae3492a045","sourceSize":2,"follows":true}';
 cylinder jsonb:='{"rules":2024,"shape":"Cilindro","length":4,"from":{"x":2.25,"y":1},"height":8,"base":"top","free":true}';
 cube jsonb:='{"rules":2024,"shape":"Cubo","length":3,"from":{"x":2,"y":1},"face":"top","faceDepth":0.8,"offset":0.4}';
 bad jsonb;
begin
 if ds_private.sketch(line||'{"extra":"omit"}')<>line or ds_private.sketch(source)<>source
   or ds_private.sketch(cylinder)<>cylinder or ds_private.sketch(cube)<>cube then raise exception 'area parameters lost';end if;
 foreach bad in array array[line-'width', source-'source', cylinder-'free', cube-'faceDepth',
    line||'{"offset":2}', source||'{"follows":"yes"}']::jsonb[] loop
  begin
   perform ds_private.sketch(bad);
   raise exception 'invalid area accepted: %',bad;
  exception when invalid_parameter_value then null;
  end;
 end loop;
 if has_function_privilege('authenticated','ds_private.sketch(jsonb)','execute')
 then raise exception 'authenticated can call private sanitizer';end if;
end $$;
rollback;
