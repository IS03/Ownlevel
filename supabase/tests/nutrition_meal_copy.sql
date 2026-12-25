-- Rollback-only: copiar comidas a un día y Deshacer (Nutrición 2.0, bloque 4, entrega 1). Dos cuentas y comidas inventadas.
begin;
insert into auth.users(id,email) values ('95200000-0000-4000-8000-000000000001','copy-owner@example.invalid'),('95200000-0000-4000-8000-000000000002','copy-other@example.invalid');
insert into public.profiles(user_id) values ('95200000-0000-4000-8000-000000000001'),('95200000-0000-4000-8000-000000000002') on conflict do nothing;
create function pg_temp.login(p text) returns void language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',p,'role','authenticated')::text,true) $$;
create function pg_temp.item(p uuid, p_label text default null, p_time text default null) returns jsonb language sql as $$
  select jsonb_build_object('id',m.id,'updatedAt',m.updated_at,'mealLabel',p_label,'time',p_time) from public.meal_entries m where m.id=p $$;
create function pg_temp.copy(p_key text, p_src date, p_dst date, p_meals jsonb) returns jsonb language sql as $$
  select to_jsonb(r) from public.mobile_copy_meals(jsonb_build_object('idempotencyKey',p_key,'sourceDate',p_src::text,'date',p_dst::text,'meals',p_meals)) r $$;
create function pg_temp.undo(p_key text, p_op text) returns jsonb language sql as $$
  select to_jsonb(r) from public.mobile_undo_meal_copy(jsonb_build_object('idempotencyKey',p_key,'operationId',p_op)) r $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FALLA: %',p_what; end if; end $$;
create function pg_temp.code(r jsonb) returns text language sql as $$ select (r->>'response_status')||' '||coalesce(r->'response_body'->>'error',r->'response_body'->>'status') $$;

do $$
declare a uuid:='95200000-0000-4000-8000-000000000001'; b uuid:='95200000-0000-4000-8000-000000000002';
 hoy date:=ownlevel_private.supp_today(); src date:=hoy-3; dst date:=hoy-1; summ date:=hoy-5; free date:=hoy-7;
 d uuid; o uuid; m1 uuid; m2 uuid; m3 uuid; m4 uuid; zero uuid; s uuid; foreign_meal uuid; r jsonb; r2 jsonb; all_items jsonb; n int; before jsonb; totals record; x public.meal_entries;
 err text;
begin
 perform pg_temp.login(b::text); o:=(public.get_or_create_day_log(src)).id;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(b,o,'Ajena',100,'manual') returning id into foreign_meal;
 perform pg_temp.login(a::text); d:=(public.get_or_create_day_log(src)).id;
 insert into public.meal_entries(user_id,day_log_id,title,description,final_calories,final_protein_g,final_carbs_g,final_fat_g,source_type,precision_level,meal_label,consumed_at,consumed_at_source)
  values(a,d,'Tostadas','2 con queso',300,12.5,30,0,'manual','label','breakfast',(src+time '08:10') at time zone 'America/Argentina/Cordoba','user_declared') returning id into m1;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,source_type,precision_level,meal_label) values(a,d,'Milanesa',600,null,'manual','estimated','lunch') returning id into m2;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,final_protein_g,source_type,meal_label) values(a,d,'Milanesa',600,null,'manual','lunch') returning id into m3;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(a,d,'Yogur',90,'chatgpt') returning id into m4;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type) values(a,d,'Agua',0,'sheet_import') returning id into zero;
 insert into public.meal_entries(user_id,day_log_id,title,final_calories,source_type,entry_kind,precision_level,legacy_import_source,legacy_import_id)
  values(a,(public.get_or_create_day_log(summ)).id,'Día',2000,'sheet_import','legacy_daily_summary','historical','x','1') returning id into s;
 select jsonb_agg(to_jsonb(m) order by id) into before from public.meal_entries m where user_id=a;

 -- Un momento a un día pasado, dos comidas iguales seguidas (sin aviso de 60 s) y sin hora elegida: queda «Sin hora».
 r:=pg_temp.copy('k-moment',src,dst,jsonb_build_array(pg_temp.item(m2,'lunch'),pg_temp.item(m3,'lunch')));
 perform pg_temp.ok(pg_temp.code(r)='201 copied' and jsonb_array_length(r->'response_body'->'meals')=2,'copia de un momento '||r::text);
 select count(*) into n from public.meal_entries m join public.day_logs l on l.id=m.day_log_id where m.user_id=a and l.log_date=dst and m.deleted_at is null
  and m.final_protein_g is null and m.final_carbs_g is null and m.final_calories=600 and m.meal_label='lunch' and m.source_type='manual'
  and m.consumed_at_source='default_clock' and (m.consumed_at at time zone 'America/Argentina/Cordoba')::date=hoy;
 perform pg_temp.ok(n=2,'faltantes siguen faltando y sin hora');
 perform pg_temp.ok((select count(*) from public.meal_entries m where user_id=a and precision_level='estimated')=2,'precisión');
 perform pg_temp.ok((select total_calories_consumed from public.day_logs where user_id=a and log_date=dst)=1200,'totales del destino');

 -- Repetida: mismo recibo, nada nuevo. Misma clave con otros datos: rechazo.
 r2:=pg_temp.copy('k-moment',src,dst,jsonb_build_array(pg_temp.item(m2,'lunch'),pg_temp.item(m3,'lunch')));
 perform pg_temp.ok((r2->>'replayed')::boolean and r2->'response_body'=r->'response_body','replay');
 perform pg_temp.ok((select count(*) from public.meal_entries where user_id=a and idempotency_key like 'copy:%')=2,'no duplica');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-moment',src,free,jsonb_build_array(pg_temp.item(m2))))='409 IDEMPOTENCY_KEY_REUSED','clave reusada');

 -- Un día entero a hoy: hora de carga; el momento guardado manda y el que se mostró completa al que falta.
 all_items:=jsonb_build_array(pg_temp.item(m1,'dinner'),pg_temp.item(m2,'lunch'),pg_temp.item(m3,'lunch'),pg_temp.item(m4,'snack'));
 r2:=pg_temp.copy('k-day',src,hoy,all_items);
 perform pg_temp.ok(pg_temp.code(r2)='201 copied','copia de un día '||r2::text);
 select m.* into x from public.meal_entries m where id=(r2->'response_body'->'meals'->0->>'id')::uuid;
 perform pg_temp.ok(x.title='TOSTADAS' and x.description='2 CON QUESO' and x.final_protein_g=12.5 and x.final_fat_g=0 and x.precision_level='label' and x.meal_label='breakfast'
  and x.consumed_at=now() and x.consumed_at_source='default_clock','comida completa');
 select m.* into x from public.meal_entries m where id=(r2->'response_body'->'meals'->3->>'id')::uuid;
 perform pg_temp.ok(x.meal_label='snack' and x.source_type='manual' and x.final_protein_g is null,'momento mostrado');

 -- Hora elegida en un día pasado.
 r2:=pg_temp.copy('k-time',src,free,jsonb_build_array(pg_temp.item(m1,null,'23:30')));
 select m.* into x from public.meal_entries m where id=(r2->'response_body'->'meals'->0->>'id')::uuid;
 perform pg_temp.ok(x.consumed_at_source='user_declared' and x.consumed_at at time zone 'America/Argentina/Cordoba'=free+time '23:30','hora elegida');

 -- Rechazos: nada se escribe.
 select count(*) into n from public.meal_entries where user_id=a;
 begin perform pg_temp.copy('k-fut',src,hoy+1,jsonb_build_array(pg_temp.item(m1))); err:='sin error'; exception when others then err:=sqlstate||' '||sqlerrm; end;
 perform pg_temp.ok(err='22023 FUTURE_DATE','futuro '||err);
 begin perform pg_temp.copy('k-hoy',src,hoy,jsonb_build_array(pg_temp.item(m1,null,'10:00'))); err:='sin error'; exception when others then err:=sqlstate||' '||sqlerrm; end;
 perform pg_temp.ok(err='22023 INVALID_TIME','hora elegida hoy '||err);
 begin perform pg_temp.copy('k-dup',src,dst,jsonb_build_array(pg_temp.item(m1),pg_temp.item(m1))); err:='sin error'; exception when others then err:=sqlstate||' '||sqlerrm; end;
 perform pg_temp.ok(err='22023 INVALID_COPY','repetida en la lista '||err);
 begin perform pg_temp.copy('k-empty',src,dst,'[]'); err:='sin error'; exception when others then err:=sqlstate||' '||sqlerrm; end;
 perform pg_temp.ok(err='22023 INVALID_COPY_SIZE','vacía '||err);
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-sum',src,summ,jsonb_build_array(pg_temp.item(m1))))='409 DAY_HAS_HISTORICAL_SUMMARY','destino con resumen');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-leg',summ,dst,jsonb_build_array(pg_temp.item(s))))='409 HISTORICAL_SUMMARY_NOT_COPYABLE','origen resumen');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-for',src,dst,jsonb_build_array(pg_temp.item(m1),pg_temp.item(foreign_meal))))='404 NOT_FOUND','ajena');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-none',src,dst,jsonb_build_array(pg_temp.item(m1)||'{"id":"95200000-0000-4000-8000-0000000000ff"}')))='404 NOT_FOUND','inexistente');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-zero',src,dst,jsonb_build_array(pg_temp.item(m1),pg_temp.item(zero))))='409 MEAL_WITHOUT_CALORIES','sin calorías');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-old',src,dst,jsonb_build_array(pg_temp.item(m1)||'{"updatedAt":"2020-01-01T00:00:00Z"}')))='409 MEALS_CHANGED','versión vieja');
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-day2',free,dst,jsonb_build_array(pg_temp.item(m1))))='409 MEALS_CHANGED','otro día de origen');
 perform pg_temp.ok((select count(*) from public.meal_entries where user_id=a)=n,'un rechazo no escribe');

 -- Deshacer: el grupo entero y solo el grupo; otra cuenta no puede; repetir devuelve el mismo recibo.
 perform pg_temp.login(b::text);
 perform pg_temp.ok(pg_temp.code(pg_temp.undo('u-x',r->'response_body'->>'operationId'))='404 NOT_FOUND','deshacer ajeno');
 perform pg_temp.login(a::text);
 r2:=pg_temp.undo('u-1',r->'response_body'->>'operationId');
 perform pg_temp.ok(pg_temp.code(r2)='200 undone' and jsonb_array_length(r2->'response_body'->'removedMealIds')=2,'deshacer');
 perform pg_temp.ok((select total_calories_consumed from public.day_logs where user_id=a and log_date=dst)=0,'totales tras deshacer');
 perform pg_temp.ok((pg_temp.undo('u-1',r->'response_body'->>'operationId')->>'replayed')::boolean,'deshacer repetido');
 perform pg_temp.ok(pg_temp.code(pg_temp.undo('u-2',r->'response_body'->>'operationId'))='409 COPY_CHANGED','ya deshecha');
 -- El reintento de una copia deshecha devuelve su recibo: no la vuelve a crear.
 perform pg_temp.ok((pg_temp.copy('k-moment',src,dst,jsonb_build_array(pg_temp.item(m2,'lunch'),pg_temp.item(m3,'lunch')))->>'replayed')::boolean
  and (select count(*) from public.meal_entries m join public.day_logs l on l.id=m.day_log_id where m.user_id=a and l.log_date=dst and m.deleted_at is null)=0,'no resucita');
 -- Una comida copiada que después se borra o edita: no se deshace a medias.
 r:=pg_temp.copy('k-part',src,dst,jsonb_build_array(pg_temp.item(m2),pg_temp.item(m3)));
 update public.meal_entries set deleted_at=now() where id=(r->'response_body'->'meals'->0->>'id')::uuid;
 perform pg_temp.ok(pg_temp.code(pg_temp.undo('u-3',r->'response_body'->>'operationId'))='409 COPY_CHANGED'
  and (select deleted_at is null from public.meal_entries where id=(r->'response_body'->'meals'->1->>'id')::uuid),'nada a medias');
 -- Borrada en el origen.
 update public.meal_entries set deleted_at=now() where id=m4;
 perform pg_temp.ok(pg_temp.code(pg_temp.copy('k-del',src,dst,jsonb_build_array(pg_temp.item(m1),pg_temp.item(m4))))='409 MEALS_CHANGED','origen borrado');
 update public.meal_entries set deleted_at=null where id=m4;
 perform pg_temp.ok((select jsonb_agg(to_jsonb(m)-'updated_at' order by id) from public.meal_entries m where user_id=a and id in (m1,m2,m3,m4,zero,s))
  =(select jsonb_agg(e-'updated_at') from jsonb_array_elements(before) e),'el origen no cambia');
end $$;

do $$ begin
 perform pg_temp.ok(not has_function_privilege('anon','public.mobile_copy_meals(jsonb)','execute') and not has_function_privilege('anon','public.mobile_undo_meal_copy(jsonb)','execute')
  and has_function_privilege('authenticated','public.mobile_copy_meals(jsonb)','execute') and has_function_privilege('authenticated','public.mobile_undo_meal_copy(jsonb)','execute'),'permisos');
end $$;
select set_config('request.jwt.claims','',true);
do $$ declare err text; begin
 begin perform public.mobile_copy_meals('{}'); err:='sin error'; exception when others then err:=sqlstate; end;
 perform pg_temp.ok(err='PT401','sin sesión '||err);
end $$;
rollback;
