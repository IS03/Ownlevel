-- EXPAND: copiar varias comidas a un día en una sola operación, con un solo Deshacer (Nutrición 2.0, bloque 4, entrega 1).
-- Spec: docs/product/specs/nutrition-2.0-plan.md; el registro grupal de Suplementos es el modelo.
--
-- Dos funciones nuevas. Sin tablas, columnas, triggers ni cambios en funciones existentes, y sin tocar ninguna fila al aplicar.
--   mobile_copy_meals       todas las comidas o ninguna, a hoy o a un día pasado; nunca a un día futuro ni a uno con resumen histórico.
--   mobile_undo_meal_copy   retira el grupo entero, solo si ninguna de sus comidas cambió desde la copia.
-- Usan el ledger privado (`mobile_idempotency_keys`, sin vencimiento), el lock 412 de Nutrición y los validadores privados de
-- Suplementos. El recibo guarda ids y versiones, nunca nombres ni cantidades.
--
-- Rollback: supabase/rollbacks/nutrition_meal_copy_expand.sql. Las comidas ya copiadas son comidas comunes y quedan.
begin;

create function public.mobile_copy_meals(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys;
  src date; dst date; is_today boolean; x jsonb; n int; pos int := 0; ids uuid[] := '{}'; mid uuid; v_time time;
  meal public.meal_entries; made public.meal_entries; day_id uuid; opid uuid := gen_random_uuid();
  code smallint := 201; result jsonb; created jsonb := '[]'::jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','sourceDate','date','meals'] <> '{}'::jsonb or not p_intent ?& array['sourceDate','date','meals']
    or jsonb_typeof(p_intent->'meals') <> 'array' then
    perform ownlevel_private.supp_invalid('INVALID_COPY');
  end if;
  n := jsonb_array_length(p_intent->'meals');
  if n not between 1 and 50 then perform ownlevel_private.supp_invalid('INVALID_COPY_SIZE'); end if;
  src := ownlevel_private.supp_date(p_intent->'sourceDate');
  dst := ownlevel_private.supp_date(p_intent->'date');
  for x in select value from jsonb_array_elements(p_intent->'meals') loop
    if jsonb_typeof(x) <> 'object' or x - array['id','updatedAt','mealLabel','time'] <> '{}'::jsonb
      or not x ?& array['id','updatedAt','mealLabel','time'] or jsonb_typeof(x->'mealLabel') not in ('string','null')
      or (x->>'mealLabel' is not null and x->>'mealLabel' not in ('breakfast','lunch','snack','dinner','extra')) then
      perform ownlevel_private.supp_invalid('INVALID_COPY');
    end if;
    mid := ownlevel_private.supp_uuid(x->'id');
    if mid = any(ids) then perform ownlevel_private.supp_invalid('INVALID_COPY'); end if;
    ids := ids || mid;
    perform ownlevel_private.supp_timestamp(x->'updatedAt'), ownlevel_private.supp_time(x->'time');
  end loop;

  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.meals.copy.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  -- El reloj decide recién acá: un reintento de una copia confirmada devuelve su recibo aunque haya cambiado el día.
  if dst > ownlevel_private.supp_today() then perform ownlevel_private.supp_invalid('FUTURE_DATE'); end if;
  is_today := dst = ownlevel_private.supp_today();
  -- Hoy vale la hora de carga: nunca una hora elegida.
  if is_today and exists (select 1 from jsonb_array_elements(p_intent->'meals') e where e->'time' <> 'null'::jsonb) then
    perform ownlevel_private.supp_invalid('INVALID_TIME');
  end if;

  -- Orden de filas = Nutrición y Suplementos: comidas y después el día.
  perform 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) order by m.id for update;
  if (select count(*) from public.meal_entries m where m.user_id = u and m.id = any(ids)) <> n then
    -- Ajena o inexistente: la misma respuesta.
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Alguna de estas comidas ya no está disponible.');
  elsif exists (select 1 from public.meal_entries m where m.id = any(ids) and m.user_id = u and m.entry_kind <> 'meal') then
    code := 409; result := ownlevel_private.supp_conflict('HISTORICAL_SUMMARY_NOT_COPYABLE', 'Un resumen histórico del día no se puede copiar.');
  elsif exists (select 1 from jsonb_array_elements(p_intent->'meals') e join public.meal_entries m on m.id = (e->>'id')::uuid and m.user_id = u
      join public.day_logs d on d.id = m.day_log_id and d.user_id = u
     where m.deleted_at is not null or m.updated_at is distinct from (e->>'updatedAt')::timestamptz or d.log_date <> src) then
    code := 409; result := ownlevel_private.supp_conflict('MEALS_CHANGED', 'Estas comidas cambiaron desde que las abriste. No se copió nada.');
  elsif exists (select 1 from public.meal_entries m where m.id = any(ids) and m.user_id = u and coalesce(m.final_calories, 0) <= 0) then
    -- Una comida nueva exige calorías. Nunca se inventan ni se copia el resto a medias.
    code := 409; result := ownlevel_private.supp_conflict('MEAL_WITHOUT_CALORIES', 'Una comida sin calorías no se puede copiar.');
  else
    select id into day_id from public.day_logs where user_id = u and log_date = dst for update;
    if exists (select 1 from public.meal_entries where user_id = u and day_log_id = day_id and deleted_at is null and entry_kind = 'legacy_daily_summary') then
      code := 409; result := ownlevel_private.supp_conflict('DAY_HAS_HISTORICAL_SUMMARY', 'Ese día contiene un resumen histórico y no admite comidas detalladas.');
    end if;
  end if;

  if result is null then
    select id into day_id from public.get_or_create_day_log(dst);
    for x in select value from jsonb_array_elements(p_intent->'meals') loop
      pos := pos + 1;
      select * into meal from public.meal_entries where id = (x->>'id')::uuid and user_id = u;
      v_time := ownlevel_private.supp_time(x->'time');
      -- Los nutrientes se copian tal cual: null sigue siendo null. El momento guardado manda; si no hay, vale el que se le mostró
      -- a la persona (el automático de las comidas de ChatGPT). Sin hora elegida queda el reloj, que solo vale como hora en su día.
      insert into public.meal_entries(user_id, day_log_id, title, description, final_calories, final_protein_g, final_carbs_g, final_fat_g,
        source_type, entry_kind, precision_level, meal_label, consumed_at, consumed_at_source, idempotency_key)
      values (u, day_id, meal.title, meal.description, meal.final_calories, meal.final_protein_g, meal.final_carbs_g, meal.final_fat_g,
        'manual', 'meal', meal.precision_level, coalesce(meal.meal_label, x->>'mealLabel'),
        case when v_time is null then now() else (dst + v_time) at time zone 'America/Argentina/Cordoba' end,
        case when v_time is null then 'default_clock' else 'user_declared' end, 'copy:' || opid || ':' || pos)
      returning * into made;
      created := created || jsonb_build_object('id', made.id, 'updatedAt', made.updated_at);
    end loop;
    result := jsonb_build_object('status', 'copied', 'operationId', opid, 'sourceDate', src::text, 'date', dst::text, 'meals', created);
  end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_copy', resource_id = case when code = 201 then opid end, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.meals.copy.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

create function public.mobile_undo_meal_copy(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; opid uuid;
  receipt jsonb; ids uuid[]; code smallint := 200; result jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','operationId'] <> '{}'::jsonb then perform ownlevel_private.supp_invalid('INVALID_UNDO'); end if;
  opid := ownlevel_private.supp_uuid(p_intent->'operationId');
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.meals.copy.undo.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  -- El recibo de la copia, en el ledger privado, dice qué comidas creó y con qué versión: el cliente no las elige.
  select k.response_body into receipt from public.mobile_idempotency_keys k
   where k.user_id = u and k.operation = 'nutrition.meals.copy.v1' and k.resource_id = opid and k.response_status = 201;
  if receipt is null then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Esa copia ya no está disponible.');
  else
    ids := array(select (e->>'id')::uuid from jsonb_array_elements(receipt->'meals') e);
    perform 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) order by m.id for update;
    if exists (select 1 from jsonb_array_elements(receipt->'meals') e where not exists (
        select 1 from public.meal_entries m where m.id = (e->>'id')::uuid and m.user_id = u and m.deleted_at is null
           and m.updated_at = (e->>'updatedAt')::timestamptz)) then
      -- Editada, movida o borrada después de copiar: no se deshace a medias.
      code := 409; result := ownlevel_private.supp_conflict('COPY_CHANGED', 'Estas comidas cambiaron después de copiarlas. No se deshizo nada.', jsonb_build_object('date', receipt->>'date'));
    else
      update public.meal_entries set deleted_at = clock_timestamp() where user_id = u and id = any(ids);
      result := jsonb_build_object('status', 'undone', 'operationId', opid, 'date', receipt->>'date', 'removedMealIds', to_jsonb(ids));
    end if;
  end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_copy', resource_id = opid, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.meals.copy.undo.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

revoke all on function public.mobile_copy_meals(jsonb) from public, anon;
revoke all on function public.mobile_undo_meal_copy(jsonb) from public, anon;
grant execute on function public.mobile_copy_meals(jsonb) to authenticated;
grant execute on function public.mobile_undo_meal_copy(jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
