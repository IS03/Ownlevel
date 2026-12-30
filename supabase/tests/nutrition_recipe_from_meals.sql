-- Rollback-only: guardar varias comidas registradas como una receta (N7, #1004). Dos cuentas y comidas inventadas.
begin;
insert into auth.users(id,email) values ('10040000-0000-4000-8000-000000000001','recipe-owner@example.invalid'),('10040000-0000-4000-8000-000000000002','recipe-other@example.invalid');
-- Las calorías desconocidas no se pueden insertar hoy (constraint NOT VALID: son filas viejas); se simulan sacándola
-- dentro de esta transacción, que se deshace.
alter table public.meal_entries drop constraint meal_entries_final_calories_required;
insert into public.profiles(user_id) values ('10040000-0000-4000-8000-000000000001'),('10040000-0000-4000-8000-000000000002') on conflict do nothing;
create function pg_temp.login(p text) returns void language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',p,'role','authenticated')::text,true) $$;
create function pg_temp.item(p uuid) returns jsonb language sql as $$ select jsonb_build_object('id',m.id,'updatedAt',m.updated_at) from public.meal_entries m where m.id=p $$;
create function pg_temp.recipe(p_key text, p_name text, p_meals jsonb) returns jsonb language sql as $$
  select to_jsonb(r) from public.mobile_create_recipe_from_meals(jsonb_build_object('idempotencyKey',p_key,'name',p_name,'meals',p_meals)) r $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FALLA: %',p_what; end if; end $$;
create function pg_temp.code(r jsonb) returns text language sql as $$ select (r->>'response_status')||' '||coalesce(r->'response_body'->>'error',r->'response_body'->>'status') $$;

do $$
declare a uuid:='10040000-0000-4000-8000-000000000001'; b uuid:='10040000-0000-4000-8000-000000000002';
 hoy date:=ownlevel_private.supp_today(); d uuid; o uuid; m1 uuid; m2 uuid; m3 uuid; zero uuid; zero2 uuid; nocal uuid; gone uuid; s uuid; foreign_meal uuid;
 sel jsonb; q record; water uuid;
 r jsonb; r2 jsonb; meals jsonb; before jsonb; saved public.saved_meals; listed jsonb; recipe_id uuid; err text; bad jsonb;
begin
 perform pg_temp.login(b::text); o:=(public.get_or_create_day_log(hoy-1)).id;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(b,o,'Ajena',100,'manual') returning id into foreign_meal;
 perform pg_temp.login(a::text); d:=(public.get_or_create_day_log(hoy-1)).id;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,final_carbs_g,final_fat_g,source_type) values(a,d,'Tostadas',300,12.5,30,0,'manual') returning id into m1;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,final_carbs_g,final_fat_g,source_type) values(a,d,'Yogur',90,null,8.25,1.5,'chatgpt') returning id into m2;
 insert into public.meal_entries(user_id,day_log_id,description,final_calories,source_type) values(a,d,'algo sin título',50,'manual') returning id into m3;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(a,d,'Agua',0,'sheet_import') returning id into zero;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(a,d,'Té',0,'sheet_import') returning id into zero2;
 insert into public.meal_entries(user_id,day_log_id,title,final_protein_g,source_type) values(a,d,'Sin dato',3,'manual') returning id into nocal;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(a,d,'Borrada',10,'manual') returning id into gone;
 update public.meal_entries set deleted_at=now() where id=gone;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type,entry_kind,precision_level,legacy_import_source,legacy_import_id)
  values(a,(public.get_or_create_day_log(hoy-5)).id,'Día',2000,'sheet_import','legacy_daily_summary','historical','x','1') returning id into s;
 select jsonb_agg(to_jsonb(m) order by id) into before from public.meal_entries m where user_id=a;

 meals:=jsonb_build_array(pg_temp.item(m1),pg_temp.item(m2),pg_temp.item(m3));
 r:=pg_temp.recipe('k-1','  merienda   larga ',meals);
 perform pg_temp.ok(pg_temp.code(r)='201 confirmed' and r->'response_body'->>'operation'='create','receta '||r::text);
 recipe_id:=(r->'response_body'->>'id')::uuid;
 select * into saved from public.saved_meals where id=recipe_id and user_id=a;
 perform pg_temp.ok(saved.name='MERIENDA LARGA' and saved.template_type='composite' and saved.is_active,'cabecera');
 -- Cada comida es un ingrediente, en el orden pedido y con sus propios valores.
 perform pg_temp.ok((select array_agg(label||'|'||quantity||' '||unit||'|'||base_quantity||'|'||base_calories||'|'||coalesce(base_protein_g::text,'-')||'|'||coalesce(base_fat_g::text,'-') order by position)
   from public.saved_meal_items where saved_meal_id=recipe_id)
  = array['TOSTADAS|1.000 porción|1.000|300.00|12.5000|0.0000','YOGUR|1.000 porción|1.000|90.00|-|1.5000','ALGO SIN TÍTULO|1.000 porción|1.000|50.00|-|-'],
  'ingredientes '||coalesce((select jsonb_agg(to_jsonb(i) order by position)::text from public.saved_meal_items i where saved_meal_id=recipe_id),''));
 -- Los totales que leen las apps: un macro desconocido en un ingrediente queda desconocido, nunca 0.
 select value into listed from jsonb_array_elements(public.mobile_read_saved_meals(recipe_id));
 perform pg_temp.ok((listed->>'calories')::int=440 and listed->'protein_g'='null'::jsonb and listed->'carbs_g'='null'::jsonb and listed->'fat_g'='null'::jsonb,'totales '||listed::text);
 perform pg_temp.ok(listed->>'version'=r->'response_body'->>'version','versión del recibo');
 perform pg_temp.ok((select jsonb_agg(to_jsonb(m) order by id) from public.meal_entries m where user_id=a)=before,'las comidas no cambian');

 -- Repetida: mismo recibo, nada nuevo. Misma clave con otros datos: rechazo.
 r2:=pg_temp.recipe('k-1','  merienda   larga ',meals);
 perform pg_temp.ok((r2->>'replayed')::boolean and r2->'response_body'=r->'response_body','replay');
 perform pg_temp.ok((select count(*) from public.saved_meals where user_id=a)=1,'no duplica');
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-1','Otra',meals))='409 IDEMPOTENCY_KEY_REUSED','clave reusada');
 -- Mismo nombre con otra clave: no hay dos recetas iguales.
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-2','Merienda larga',meals))='409 SAVED_NAME_EXISTS','nombre repetido');
 perform pg_temp.ok((select count(*) from public.saved_meals where user_id=a)=1 and (select count(*) from public.saved_meal_items where user_id=a)=3,'sin restos');

 -- Con todos los macros, el total los suma.
 update public.meal_entries set final_protein_g=5, final_carbs_g=1, final_fat_g=2 where id=m3;
 r2:=pg_temp.recipe('k-3','Completa',jsonb_build_array(pg_temp.item(m1),pg_temp.item(m3)));
 perform pg_temp.ok(pg_temp.code(r2)='201 confirmed','completa '||r2::text);
 select value into listed from jsonb_array_elements(public.mobile_read_saved_meals((r2->'response_body'->>'id')::uuid));
 perform pg_temp.ok((listed->>'calories')::int=350 and (listed->>'protein_g')::numeric=17.5 and (listed->>'carbs_g')::numeric=31 and (listed->>'fat_g')::numeric=2,'suma '||listed::text);

 -- Rechazos definitivos, sin escribir nada.
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-4','Ajena',jsonb_build_array(pg_temp.item(m1),jsonb_build_object('id',foreign_meal,'updatedAt',now()))))='404 NOT_FOUND','comida ajena');
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-5','Vieja',jsonb_build_array(pg_temp.item(m1),jsonb_build_object('id',m2,'updatedAt','2020-01-01T00:00:00Z'))))='409 MEALS_CHANGED','cambió');
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-6','Borrada',jsonb_build_array(pg_temp.item(m1),pg_temp.item(gone))))='409 MEALS_CHANGED','borrada');
 -- Desconocido no es cero: sin dato se rechaza; dos de 0 kcal tampoco hacen una receta registrable.
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-7','Sin calorías',jsonb_build_array(pg_temp.item(m1),pg_temp.item(nocal))))='409 MEAL_WITHOUT_CALORIES','calorías desconocidas');
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-9','Agua y té',jsonb_build_array(pg_temp.item(zero),pg_temp.item(zero2))))='409 RECIPE_WITHOUT_CALORIES','receta de 0 kcal');
 perform pg_temp.ok(pg_temp.code(pg_temp.recipe('k-8','Resumen',jsonb_build_array(pg_temp.item(m1),pg_temp.item(s))))='409 HISTORICAL_SUMMARY_NOT_SAVABLE','resumen');
 perform pg_temp.ok((select count(*) from public.saved_meals where user_id=a)=2,'nada escrito');

 -- Entradas inválidas.
 foreach bad in array array[
   jsonb_build_object('idempotencyKey','x1','name','Una','meals',jsonb_build_array(pg_temp.item(m1))),
   jsonb_build_object('idempotencyKey','x2','name','Repetida','meals',jsonb_build_array(pg_temp.item(m1),pg_temp.item(m1))),
   jsonb_build_object('idempotencyKey','x3','name','   ','meals',meals),
   jsonb_build_object('idempotencyKey','x4','name',repeat('a',121),'meals',meals),
   jsonb_build_object('idempotencyKey','x5','name','Extra','meals',meals,'userId',b),
   jsonb_build_object('idempotencyKey','x6','name','Campo','meals',jsonb_build_array(pg_temp.item(m1)||'{"quantity":2}',pg_temp.item(m2)))
 ] loop
  err:=null;
  begin perform * from public.mobile_create_recipe_from_meals(bad); exception when others then err:=sqlstate; end;
  perform pg_temp.ok(err='22023','inválida '||bad::text||' '||coalesce(err,'sin error'));
 end loop;

 -- Un 0 explícito sí es ingrediente y suma 0.
 r2:=pg_temp.recipe('k-10','Con agua',jsonb_build_array(pg_temp.item(m1),pg_temp.item(zero)));
 perform pg_temp.ok(pg_temp.code(r2)='201 confirmed','con agua '||r2::text);
 water:=(r2->'response_body'->>'id')::uuid;
 perform pg_temp.ok((select base_calories=0 from public.saved_meal_items where saved_meal_id=water and position=1),'ingrediente de 0');

 -- Reutilización desde Rápido (la receta completa) y desde Plato (dos porciones), con sus nutrientes.
 select value into listed from jsonb_array_elements(public.mobile_read_saved_meals((select id from public.saved_meals where user_id=a and name='COMPLETA')));
 sel:=jsonb_build_object('date',hoy::text,'source',jsonb_build_object('kind','saved','id',listed->>'id','version',listed->>'version'),'quantities',null);
 r2:=public.mobile_resolve_quick_occurrence(sel,false)->'snapshot';
 perform pg_temp.ok((r2->>'calories')::int=350 and (r2->>'proteinG')::numeric=17.5 and (r2->>'carbsG')::numeric=31 and (r2->>'fatG')::numeric=2,'Rápido '||r2::text);
 select * into q from public.mobile_confirm_quick_meal(sel||jsonb_build_object('operation','register','idempotencyKey','r-1'));
 perform pg_temp.ok(q.response_status=201 and q.response_body->>'status'='registered','registro Rápido '||q.response_body::text);
 perform pg_temp.ok((select final_calories=350 and final_protein_g=17.5 and final_carbs_g=31 and final_fat_g=2 and title='COMPLETA' from public.meal_entries where id=(q.response_body->>'resourceId')::uuid),'comida desde Rápido');
 sel:=jsonb_build_object('date',hoy::text,'source',jsonb_build_object('kind','plate','title',null,'saveToLibrary',false),
  'quantities',jsonb_build_array(jsonb_build_object('itemId',listed->>'id','kind','saved','quantity',2,'version',listed->>'version')));
 r2:=public.mobile_resolve_quick_occurrence(sel,false)->'snapshot';
 perform pg_temp.ok((r2->>'calories')::int=700 and (r2->>'proteinG')::numeric=35 and (r2->>'carbsG')::numeric=62 and (r2->>'fatG')::numeric=4,'Plato '||r2::text);
 select * into q from public.mobile_confirm_quick_meal(sel||jsonb_build_object('operation','register','idempotencyKey','r-2'));
 perform pg_temp.ok(q.response_status=201 and (select final_calories=700 and final_protein_g=35 from public.meal_entries where id=(q.response_body->>'resourceId')::uuid),'comida desde Plato '||q.response_body::text);
 -- Con un ingrediente de 0 kcal también se reutiliza.
 select value into listed from jsonb_array_elements(public.mobile_read_saved_meals(water));
 sel:=jsonb_build_object('date',hoy::text,'source',jsonb_build_object('kind','saved','id',listed->>'id','version',listed->>'version'),'quantities',null);
 r2:=public.mobile_resolve_quick_occurrence(sel,false)->'snapshot';
 perform pg_temp.ok((r2->>'calories')::int=300,'Rápido con un 0 '||r2::text);
 -- Reutilizar no toca las comidas de origen. (m3 tiene los macros que le puso este test más arriba.)
 perform pg_temp.ok((select jsonb_agg(to_jsonb(m) order by id) from public.meal_entries m where user_id=a and id in (m1,m2))
  =(select jsonb_agg(value order by value->>'id') from jsonb_array_elements(before) where value->>'id' in (m1::text,m2::text)),'originales intactos');

 -- La otra cuenta no ve la receta, y sin sesión no se entra.
 perform pg_temp.login(b::text);
 perform pg_temp.ok(jsonb_array_length(public.mobile_read_saved_meals(recipe_id))=0,'aislada');
 perform set_config('request.jwt.claims','{}',true);
 err:=null;
 begin perform * from public.mobile_create_recipe_from_meals(jsonb_build_object('idempotencyKey','x7','name','Sin sesión','meals',meals)); exception when others then err:=sqlstate; end;
 perform pg_temp.ok(err='PT401','sin sesión '||coalesce(err,'sin error'));
end $$;
select 'nutrition_recipe_from_meals OK' as result;
rollback;
