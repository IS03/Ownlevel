-- EXPAND: plan del día (Nutrición 2.0, bloque 4, entrega 2).
-- Spec: docs/product/specs/nutrition-2.0-plan.md. Decisiones B4-2 a (tabla propia) y B4-3 a (lo no comido queda en su día).
--
-- Lo previsto NO es una comida: vive en `planned_meals`, que ninguna lectura de comidas conoce. No toca totales, ni day_logs, ni ninguna
-- función existente, ni una sola fila al aplicar.
--   mobile_read_planned_meals   lo previsto y no comido de un día.
--   mobile_plan_meals           prevé una opción (guardada, alimento, plato, sugerida) o copia comidas al plan. De hoy a siete días.
--   mobile_change_planned_meal  edita, quita o trae los valores actuales de la comida guardada.
--   mobile_eat_planned_meal     «Lo comí»: crea la comida en el día del previsto y lo marca, en una sola transacción.
--   mobile_undo_planned_meals   un solo Deshacer: quita lo recién previsto, o retira la comida y devuelve el previsto.
-- Usan el ledger privado (`mobile_idempotency_keys`, sin vencimiento), el lock 412 y los validadores privados de Suplementos. El recibo
-- guarda ids y versiones, nunca nombres ni cantidades. El borrado de cuenta se lleva la tabla por la cascada desde auth.users.
--
-- Rollback: supabase/rollbacks/nutrition_day_plan_expand.sql.
begin;

create table public.planned_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  meal_label text,
  planned_time time,
  title text,
  description text,
  -- Valores congelados al prever, para `base_quantity`. Lo que se muestra y se come se calcula siempre desde acá: editar no acumula redondeos.
  base_quantity numeric(12,3) not null,
  unit text,
  base_calories integer not null,
  base_protein_g numeric(8,2),
  base_carbs_g numeric(8,2),
  base_fat_g numeric(8,2),
  quantity numeric(12,3) not null,
  precision_level text,
  -- De qué opción salió, con sus versiones: permite avisar que cambió. Null: copiada de una comida.
  source jsonb,
  eaten_at timestamptz,
  eaten_meal_id uuid references public.meal_entries(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint planned_meals_label_check check (meal_label is null or meal_label in ('breakfast','lunch','snack','dinner','extra')),
  constraint planned_meals_quantity_check check (base_quantity > 0 and quantity > 0 and quantity <= 1000000),
  constraint planned_meals_nutrients_check check (base_calories > 0 and (base_protein_g is null or base_protein_g >= 0)
    and (base_carbs_g is null or base_carbs_g >= 0) and (base_fat_g is null or base_fat_g >= 0)),
  constraint planned_meals_precision_check check (precision_level is null or precision_level in ('catalog','label','estimated','historical')),
  constraint planned_meals_source_check check (source is null or jsonb_typeof(source) = 'object'),
  constraint planned_meals_eaten_check check (eaten_meal_id is null or eaten_at is not null)
);
comment on table public.planned_meals is 'Lo previsto para un día. No es una comida: ninguna lectura de meal_entries la incluye.';
create index planned_meals_pending_idx on public.planned_meals (user_id, plan_date) where eaten_at is null;
create index planned_meals_eaten_meal_idx on public.planned_meals (eaten_meal_id) where eaten_meal_id is not null;

alter table public.planned_meals enable row level security;
revoke all on table public.planned_meals from public, anon, authenticated;
grant select on table public.planned_meals to authenticated;
create policy planned_meals_select_own on public.planned_meals for select to authenticated using (user_id = (select auth.uid()));
-- El token de ChatGPT no lee lo previsto.
create policy ownlevel_no_direct_oauth on public.planned_meals as restrictive for all to authenticated
  using (nullif((select auth.jwt()) ->> 'client_id', '') is null) with check (nullif((select auth.jwt()) ->> 'client_id', '') is null);

-- ---------------------------------------------------------------- privadas

-- Quién llama. Un token de ChatGPT no entra: lo previsto no es parte de lo que puede leer ni escribir.
create function ownlevel_private.plan_user() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or nullif((select auth.jwt()) ->> 'client_id', '') is not null then
    raise exception using errcode = 'PT401', message = 'UNAUTHORIZED';
  end if;
  return u;
end $$;

create function ownlevel_private.plan_quantity(p jsonb) returns numeric language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if p is null or jsonb_typeof(p) <> 'number' then raise exception using errcode = '22023', message = 'INVALID_QUANTITY'; end if;
  v := p::text::numeric;
  if v <= 0 or v > 1000000 or v <> round(v, 3) then raise exception using errcode = '22023', message = 'INVALID_QUANTITY'; end if;
  return v;
end $$;

create function ownlevel_private.plan_label(p jsonb) returns text language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) not in ('string','null') or (p #>> '{}' is not null and p #>> '{}' not in ('breakfast','lunch','snack','dinner','extra')) then
    raise exception using errcode = '22023', message = 'INVALID_MEAL_LABEL';
  end if;
  return p #>> '{}';
end $$;

-- Lo congelado a otra cantidad, con la misma cuenta que una comida guardada. Lo que falta sigue faltando.
create function ownlevel_private.plan_values(p public.planned_meals, p_quantity numeric) returns jsonb language sql immutable set search_path = '' as $$
  select public.saved_meal_scaled_nutrients(to_jsonb(p), p_quantity)
$$;

-- «150 G · …» en un alimento; «1,5 PORCIONES · …» solo si no es una porción entera de lo previsto.
create function ownlevel_private.plan_description(p public.planned_meals, p_quantity numeric) returns text language sql immutable set search_path = '' as $$
  select nullif(concat_ws(' · ', case when p.unit is not null or p_quantity <> 1 then upper(
    replace(replace(replace(rtrim(rtrim(to_char(p_quantity, 'FM999,999,990.000'), '0'), '.'), ',', '#'), '.', ','), '#', '.')
    || ' ' || coalesce(p.unit, 'porciones')) end, nullif(p.description, '')), '')
$$;

-- La misma selección con las versiones que tiene hoy cada opción. Null: alguna ya no está.
create function ownlevel_private.plan_current_source(p_user uuid, p_source jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare src jsonb := p_source->'source'; q jsonb; qs jsonb := '[]'::jsonb; v text;
begin
  if src->>'kind' <> 'plate' then
    v := ownlevel_private.plan_option_version(p_user, src->>'kind', (src->>'id')::uuid);
    return case when v is not null then jsonb_set(p_source, '{source,version}', to_jsonb(v)) end;
  end if;
  for q in select value from jsonb_array_elements(p_source->'quantities') loop
    v := ownlevel_private.plan_option_version(p_user, case when q ? 'kind' then 'saved' else 'food' end, (q->>'itemId')::uuid);
    if v is null then return null; end if;
    qs := qs || jsonb_build_array(q || jsonb_build_object('version', v));
  end loop;
  return p_source || jsonb_build_object('quantities', qs);
end $$;

-- La misma huella que calcula Rápido para una guardada o un alimento activos.
create function ownlevel_private.plan_option_version(p_user uuid, p_kind text, p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_kind = 'food' then
    return (select public.mobile_quick_source_version(to_jsonb(f)) from public.foods f where f.id = p_id and f.user_id = p_user and f.is_active);
  end if;
  return (select public.mobile_quick_source_version(jsonb_build_object('saved', to_jsonb(s), 'items',
      (select coalesce(jsonb_agg(to_jsonb(i) order by i.position, i.id), '[]'::jsonb) from public.saved_meal_items i where i.saved_meal_id = s.id and i.user_id = p_user)))
    from public.saved_meals s where s.id = p_id and s.user_id = p_user and s.is_active);
end $$;

-- Congela una opción resuelta por la misma función que registra. Un alimento guarda su cantidad y su unidad; lo demás, una porción.
create function ownlevel_private.plan_freeze(p_selection jsonb) returns public.planned_meals
language plpgsql security definer set search_path = '' as $$
declare r jsonb := public.mobile_resolve_quick_occurrence(p_selection, true); s jsonb := r->'snapshot'; sel jsonb := r->'selection'; p public.planned_meals; food boolean;
begin
  food := sel->'source'->>'kind' = 'food';
  p.title := s->>'title';
  p.base_quantity := case when food then (r->'items'->0->>'quantity')::numeric else 1 end;
  p.unit := case when food then r->'items'->0->>'unit' end;
  p.description := s->>'description';
  if food then
    -- La cantidad se escribe al mostrar: la descripción guardada es solo la del alimento.
    select nullif(upper(regexp_replace(btrim(f.description), '\s+', ' ', 'g')), '') into p.description from public.foods f
     where f.id = (sel->'source'->>'id')::uuid and f.user_id = (select auth.uid());
  end if;
  p.base_calories := (s->>'calories')::integer; p.base_protein_g := (s->>'proteinG')::numeric;
  p.base_carbs_g := (s->>'carbsG')::numeric; p.base_fat_g := (s->>'fatG')::numeric;
  p.precision_level := s->>'precision';
  -- Una sugerida es una comida de la historia, no una guardada: no hay «versión actual» que ofrecer.
  p.source := case when sel->'source'->>'kind' <> 'suggestion' then jsonb_build_object('source', sel->'source', 'quantities', sel->'quantities') end;
  return p;
end $$;

-- ---------------------------------------------------------------- lectura

create function public.mobile_read_planned_meals(p_date date) returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare u uuid := ownlevel_private.plan_user();
begin
  if p_date is null or not isfinite(p_date) then perform ownlevel_private.supp_invalid('INVALID_DATE'); end if;
  return jsonb_build_object('date', p_date::text, 'today', ownlevel_private.supp_today()::text, 'meals', (
    select coalesce(jsonb_agg(ownlevel_private.plan_values(p, p.quantity) || jsonb_build_object(
      'id', p.id, 'updatedAt', p.updated_at, 'mealLabel', p.meal_label, 'time', to_char(p.planned_time, 'HH24:MI'),
      'title', p.title, 'description', ownlevel_private.plan_description(p, p.quantity), 'quantity', p.quantity, 'unit', p.unit, 'precision', p.precision_level,
      'base', jsonb_build_object('quantity', p.base_quantity, 'calories', p.base_calories, 'proteinG', p.base_protein_g, 'carbsG', p.base_carbs_g, 'fatG', p.base_fat_g),
      'source', case when p.source is null then null when c.current is null then 'missing' when c.current = p.source then 'same' else 'changed' end)
      order by p.created_at, p.id), '[]'::jsonb)
    from public.planned_meals p
    left join lateral (select ownlevel_private.plan_current_source(u, p.source) as current where p.source is not null) c on true
    where p.user_id = u and p.plan_date = p_date and p.eaten_at is null));
end $$;

-- ---------------------------------------------------------------- prever

create function public.mobile_plan_meals(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := ownlevel_private.plan_user(); key text; hash text; ledger public.mobile_idempotency_keys;
  dst date; today date; sel jsonb; cp jsonb; x jsonb; n int; ids uuid[] := '{}'; src date; v_label text; v_time time; mid uuid;
  meal public.meal_entries; p public.planned_meals; opid uuid := gen_random_uuid(); code smallint := 201; result jsonb; created jsonb := '[]'::jsonb;
begin
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','date','selection','copy'] <> '{}'::jsonb or not p_intent ?& array['date','selection','copy']
    or (p_intent->'selection' = 'null'::jsonb) = (p_intent->'copy' = 'null'::jsonb) then perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
  dst := ownlevel_private.supp_date(p_intent->'date'); sel := p_intent->'selection'; cp := p_intent->'copy';
  if sel <> 'null'::jsonb then
    if jsonb_typeof(sel) <> 'object' or sel - array['source','quantities','mealLabel','time'] <> '{}'::jsonb or not sel ?& array['source','quantities','mealLabel','time']
      or coalesce((sel->'source'->>'saveToLibrary')::boolean, false) then perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
    v_label := ownlevel_private.plan_label(sel->'mealLabel'); v_time := ownlevel_private.supp_time(sel->'time');
    sel := jsonb_build_object('date', dst::text, 'source', sel->'source', 'quantities', sel->'quantities');
    perform public.mobile_normalize_quick_selection(sel);
  else
    if jsonb_typeof(cp) <> 'object' or cp - array['sourceDate','meals'] <> '{}'::jsonb or not cp ?& array['sourceDate','meals'] or jsonb_typeof(cp->'meals') <> 'array' then
      perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
    n := jsonb_array_length(cp->'meals'); src := ownlevel_private.supp_date(cp->'sourceDate');
    if n not between 1 and 50 then perform ownlevel_private.supp_invalid('INVALID_PLAN_SIZE'); end if;
    for x in select value from jsonb_array_elements(cp->'meals') loop
      if jsonb_typeof(x) <> 'object' or x - array['id','updatedAt','mealLabel'] <> '{}'::jsonb or not x ?& array['id','updatedAt','mealLabel'] then
        perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
      mid := ownlevel_private.supp_uuid(x->'id');
      if mid = any(ids) then perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
      ids := ids || mid;
      perform ownlevel_private.supp_timestamp(x->'updatedAt'), ownlevel_private.plan_label(x->'mealLabel');
    end loop;
  end if;

  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.plan.create.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  -- El reloj decide recién acá: un reintento de algo ya previsto devuelve su recibo aunque haya cambiado el día.
  today := ownlevel_private.supp_today();
  if dst not between today and today + 7 then perform ownlevel_private.supp_invalid('DATE_OUT_OF_RANGE'); end if;

  if cp = 'null'::jsonb then
    begin
      p := ownlevel_private.plan_freeze(sel);
      insert into public.planned_meals(user_id, plan_date, meal_label, planned_time, title, description, base_quantity, unit, base_calories, base_protein_g,
        base_carbs_g, base_fat_g, quantity, precision_level, source)
      values (u, dst, v_label, v_time, p.title, p.description, p.base_quantity, p.unit, p.base_calories, p.base_protein_g,
        p.base_carbs_g, p.base_fat_g, p.base_quantity, p.precision_level, p.source) returning * into p;
      created := jsonb_build_array(jsonb_build_object('id', p.id, 'updatedAt', p.updated_at));
    exception when sqlstate 'P0421' then
      code := 409; result := ownlevel_private.supp_conflict(sqlerrm, case sqlerrm when 'QUICK_SOURCE_CHANGED' then 'La opción cambió. Revisala de nuevo.'
        when 'QUICK_SOURCE_UNAVAILABLE' then 'Esta opción ya no está disponible.' else 'Esta opción no tiene datos o cantidades registrables.' end);
    end;
  else
    -- Las mismas condiciones que copiar como comida real.
    perform 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) order by m.id for share;
    if (select count(*) from public.meal_entries m where m.user_id = u and m.id = any(ids)) <> n then
      code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Alguna de estas comidas ya no está disponible.');
    elsif exists (select 1 from public.meal_entries m where m.id = any(ids) and m.user_id = u and m.entry_kind <> 'meal') then
      code := 409; result := ownlevel_private.supp_conflict('HISTORICAL_SUMMARY_NOT_COPYABLE', 'Un resumen histórico del día no se puede copiar.');
    elsif exists (select 1 from jsonb_array_elements(cp->'meals') e join public.meal_entries m on m.id = (e->>'id')::uuid and m.user_id = u
        join public.day_logs d on d.id = m.day_log_id and d.user_id = u
       where m.deleted_at is not null or m.updated_at is distinct from (e->>'updatedAt')::timestamptz or d.log_date <> src) then
      code := 409; result := ownlevel_private.supp_conflict('MEALS_CHANGED', 'Estas comidas cambiaron desde que las abriste. No se previó nada.');
    elsif exists (select 1 from public.meal_entries m where m.id = any(ids) and m.user_id = u and coalesce(m.final_calories, 0) <= 0) then
      code := 409; result := ownlevel_private.supp_conflict('MEAL_WITHOUT_CALORIES', 'Una comida sin calorías no se puede copiar.');
    else
      for x in select value from jsonb_array_elements(cp->'meals') loop
        select * into meal from public.meal_entries where id = (x->>'id')::uuid and user_id = u;
        insert into public.planned_meals(user_id, plan_date, meal_label, title, description, base_quantity, base_calories, base_protein_g, base_carbs_g, base_fat_g, quantity, precision_level)
        values (u, dst, coalesce(meal.meal_label, x->>'mealLabel'), meal.title, meal.description, 1, meal.final_calories, meal.final_protein_g, meal.final_carbs_g, meal.final_fat_g, 1, meal.precision_level)
        returning * into p;
        created := created || jsonb_build_object('id', p.id, 'updatedAt', p.updated_at);
      end loop;
    end if;
  end if;
  if result is null then result := jsonb_build_object('status', 'planned', 'operationId', opid, 'date', dst::text, 'meals', created); end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_plan', resource_id = case when code = 201 then opid end, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.plan.create.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- editar, quitar, traer la versión actual

create function public.mobile_change_planned_meal(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := ownlevel_private.plan_user(); key text; hash text; ledger public.mobile_idempotency_keys; op text; pid uuid; expected timestamptz;
  dst date; v_label text; v_time time; v_quantity numeric; today date; p public.planned_meals; f public.planned_meals; current jsonb; code smallint := 200; result jsonb;
begin
  key := ownlevel_private.supp_key(p_intent); op := p_intent->>'operation';
  if op is null or op not in ('edit','remove','refresh') or p_intent - array['idempotencyKey','operation','id','updatedAt'] - array['date','mealLabel','time','quantity'] <> '{}'::jsonb
    or not p_intent ?& array['id','updatedAt'] or (op = 'edit') <> (p_intent ?& array['date','mealLabel','time','quantity'])
    or op <> 'edit' and p_intent ?| array['date','mealLabel','time','quantity'] then perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
  pid := ownlevel_private.supp_uuid(p_intent->'id'); expected := ownlevel_private.supp_timestamp(p_intent->'updatedAt');
  if op = 'edit' then
    dst := ownlevel_private.supp_date(p_intent->'date'); v_label := ownlevel_private.plan_label(p_intent->'mealLabel');
    v_time := ownlevel_private.supp_time(p_intent->'time'); v_quantity := ownlevel_private.plan_quantity(p_intent->'quantity');
  end if;
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.plan.change.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  select * into p from public.planned_meals where id = pid and user_id = u for update;
  if p.id is null then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Esto ya no está previsto.');
  elsif p.eaten_at is not null then
    code := 409; result := ownlevel_private.supp_conflict('PLAN_ALREADY_EATEN', 'Ya la registraste como comida.');
  elsif p.updated_at is distinct from expected then
    code := 409; result := ownlevel_private.supp_conflict('PLAN_CHANGED', 'Lo previsto cambió desde que lo abriste. Revisalo de nuevo.');
  elsif op = 'remove' then
    delete from public.planned_meals where id = pid and user_id = u;
    result := jsonb_build_object('status', 'removed', 'id', pid, 'date', p.plan_date::text);
  elsif op = 'edit' then
    today := ownlevel_private.supp_today();
    -- Se puede corregir lo previsto de un día pasado, pero no mover nada hacia atrás ni a más de siete días.
    if dst <> p.plan_date and dst not between today and today + 7 then perform ownlevel_private.supp_invalid('DATE_OUT_OF_RANGE'); end if;
    if (ownlevel_private.plan_values(p, v_quantity)->>'calories')::numeric not between 1 and 2147483647 then perform ownlevel_private.supp_invalid('INVALID_QUANTITY'); end if;
    update public.planned_meals set plan_date = dst, meal_label = v_label, planned_time = v_time, quantity = v_quantity, updated_at = clock_timestamp()
     where id = pid and user_id = u returning * into p;
  else
    current := case when p.source is not null then ownlevel_private.plan_current_source(u, p.source) end;
    begin
      if current is null then raise exception using errcode = 'P0421', message = 'QUICK_SOURCE_UNAVAILABLE'; end if;
      f := ownlevel_private.plan_freeze(current || jsonb_build_object('date', p.plan_date::text));
      update public.planned_meals set title = f.title, description = f.description, base_quantity = f.base_quantity, unit = f.unit, base_calories = f.base_calories,
        base_protein_g = f.base_protein_g, base_carbs_g = f.base_carbs_g, base_fat_g = f.base_fat_g, precision_level = f.precision_level, source = f.source, updated_at = clock_timestamp()
       where id = pid and user_id = u returning * into p;
    exception when sqlstate 'P0421' then
      code := 409; result := ownlevel_private.supp_conflict('PLAN_SOURCE_UNAVAILABLE', 'No pudimos traer los valores actuales. Los previstos siguen igual.');
    end;
  end if;
  if result is null then result := jsonb_build_object('status', 'saved', 'id', pid, 'date', p.plan_date::text, 'updatedAt', p.updated_at); end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_plan', resource_id = case when code = 200 then pid end, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.plan.change.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- «Lo comí»

create function public.mobile_eat_planned_meal(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := ownlevel_private.plan_user(); key text; hash text; ledger public.mobile_idempotency_keys; pid uuid; expected timestamptz; v_quantity numeric; v_label text; v_time time;
  p public.planned_meals; made public.meal_entries; day_id uuid; v jsonb; today date; opid uuid := gen_random_uuid(); code smallint := 201; result jsonb;
begin
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','id','updatedAt','quantity','mealLabel','time'] <> '{}'::jsonb or not p_intent ?& array['id','updatedAt','quantity','mealLabel','time'] then
    perform ownlevel_private.supp_invalid('INVALID_PLAN'); end if;
  pid := ownlevel_private.supp_uuid(p_intent->'id'); expected := ownlevel_private.supp_timestamp(p_intent->'updatedAt');
  v_quantity := ownlevel_private.plan_quantity(p_intent->'quantity'); v_label := ownlevel_private.plan_label(p_intent->'mealLabel'); v_time := ownlevel_private.supp_time(p_intent->'time');
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.plan.eat.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  today := ownlevel_private.supp_today();
  select * into p from public.planned_meals where id = pid and user_id = u for update;
  if p.id is null then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Esto ya no está previsto.');
  elsif p.eaten_at is not null then
    -- Otro toque u otro teléfono: hay una sola comida.
    code := 409; result := ownlevel_private.supp_conflict('PLAN_ALREADY_EATEN', 'Ya la registraste como comida.');
  elsif p.updated_at is distinct from expected then
    code := 409; result := ownlevel_private.supp_conflict('PLAN_CHANGED', 'Lo previsto cambió desde que lo abriste. Revisalo de nuevo.');
  elsif p.plan_date > today then
    perform ownlevel_private.supp_invalid('FUTURE_DATE');
  else
    v := ownlevel_private.plan_values(p, v_quantity);
    if (v->>'calories')::numeric not between 1 and 2147483647 or (v->>'proteinG')::numeric > 999999.99 or (v->>'carbsG')::numeric > 999999.99 or (v->>'fatG')::numeric > 999999.99 then
      perform ownlevel_private.supp_invalid('INVALID_QUANTITY'); end if;
    select id into day_id from public.day_logs where user_id = u and log_date = p.plan_date for update;
    if exists (select 1 from public.meal_entries where user_id = u and day_log_id = day_id and deleted_at is null and entry_kind = 'legacy_daily_summary') then
      code := 409; result := ownlevel_private.supp_conflict('DAY_HAS_HISTORICAL_SUMMARY', 'Ese día contiene un resumen histórico y no admite comidas detalladas.');
    end if;
  end if;

  if result is null then
    select id into day_id from public.get_or_create_day_log(p.plan_date);
    -- La misma inserción que copiar. La hora prevista nunca es la hora de la comida: vale la elegida o, sin elegir, el reloj, que solo es hora en su día.
    insert into public.meal_entries(user_id, day_log_id, title, description, final_calories, final_protein_g, final_carbs_g, final_fat_g,
      source_type, entry_kind, precision_level, meal_label, consumed_at, consumed_at_source, idempotency_key)
    values (u, day_id, p.title, ownlevel_private.plan_description(p, v_quantity), (v->>'calories')::integer, (v->>'proteinG')::numeric, (v->>'carbsG')::numeric, (v->>'fatG')::numeric,
      'manual', 'meal', p.precision_level, v_label,
      case when v_time is null then now() else (p.plan_date + v_time) at time zone 'America/Argentina/Cordoba' end,
      case when v_time is null then 'default_clock' else 'user_declared' end, 'plan:' || opid)
    returning * into made;
    update public.planned_meals set eaten_at = clock_timestamp(), eaten_meal_id = made.id, updated_at = clock_timestamp() where id = pid and user_id = u;
    result := jsonb_build_object('status', 'eaten', 'operationId', opid, 'date', p.plan_date::text, 'id', pid, 'meal', jsonb_build_object('id', made.id, 'updatedAt', made.updated_at));
  end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_plan', resource_id = case when code = 201 then opid end, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.plan.eat.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- Deshacer

create function public.mobile_undo_planned_meals(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := ownlevel_private.plan_user(); key text; hash text; ledger public.mobile_idempotency_keys; opid uuid; receipt jsonb; ids uuid[]; pid uuid; mid uuid; code smallint := 200; result jsonb;
begin
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','operationId'] <> '{}'::jsonb then perform ownlevel_private.supp_invalid('INVALID_UNDO'); end if;
  opid := ownlevel_private.supp_uuid(p_intent->'operationId');
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.plan.undo.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  -- El recibo, en el ledger privado, dice qué hizo la operación y con qué versiones: el cliente no lo elige.
  select k.response_body into receipt from public.mobile_idempotency_keys k
   where k.user_id = u and k.operation in ('nutrition.plan.create.v1', 'nutrition.plan.eat.v1') and k.resource_id = opid and k.response_status = 201;
  if receipt is null then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Esa operación ya no está disponible.');
  elsif receipt->>'status' = 'eaten' then
    pid := (receipt->>'id')::uuid; mid := (receipt->'meal'->>'id')::uuid;
    perform 1 from public.meal_entries m where m.user_id = u and m.id = mid for update;
    perform 1 from public.planned_meals p where p.user_id = u and p.id = pid for update;
    if exists (select 1 from public.meal_entries m where m.id = mid and m.user_id = u and m.deleted_at is null and m.updated_at = (receipt->'meal'->>'updatedAt')::timestamptz)
      and exists (select 1 from public.planned_meals p where p.id = pid and p.user_id = u and p.eaten_meal_id = mid) then
      update public.meal_entries set deleted_at = clock_timestamp() where user_id = u and id = mid;
      update public.planned_meals set eaten_at = null, eaten_meal_id = null, updated_at = clock_timestamp() where user_id = u and id = pid;
    else
      code := 409; result := ownlevel_private.supp_conflict('PLAN_CHANGED', 'La comida cambió después de registrarla. No se deshizo nada.');
    end if;
  else
    ids := array(select (e->>'id')::uuid from jsonb_array_elements(receipt->'meals') e);
    perform 1 from public.planned_meals p where p.user_id = u and p.id = any(ids) order by p.id for update;
    if exists (select 1 from jsonb_array_elements(receipt->'meals') e where not exists (
        select 1 from public.planned_meals p where p.id = (e->>'id')::uuid and p.user_id = u and p.eaten_at is null and p.updated_at = (e->>'updatedAt')::timestamptz)) then
      code := 409; result := ownlevel_private.supp_conflict('PLAN_CHANGED', 'Lo previsto cambió después. No se deshizo nada.');
    else
      delete from public.planned_meals where user_id = u and id = any(ids);
    end if;
  end if;
  if result is null then result := jsonb_build_object('status', 'undone', 'operationId', opid, 'date', receipt->>'date'); end if;
  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'meal_plan', resource_id = opid, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.plan.undo.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'ownlevel_private' and p.proname in ('plan_user','plan_quantity','plan_label','plan_values','plan_description','plan_current_source','plan_option_version','plan_freeze') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.mobile_read_planned_meals(date)','public.mobile_plan_meals(jsonb)','public.mobile_change_planned_meal(jsonb)',
    'public.mobile_eat_planned_meal(jsonb)','public.mobile_undo_planned_meals(jsonb)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
