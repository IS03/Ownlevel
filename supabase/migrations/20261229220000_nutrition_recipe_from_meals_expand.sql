-- #1004 · N7 EXPAND: keep several registered meals together as one composite saved meal («receta»).
-- Additive: one new function over the existing saved_meals model. It reads the meals and never changes them; no yield,
-- portions or household measures. Each meal becomes one ingredient, with its own nutrients (unknown stays unknown).
begin;

create function public.mobile_create_recipe_from_meals(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys;
  x jsonb; n int; mid uuid; ids uuid[] := '{}'; v_name text; items jsonb; raw_items jsonb; saved public.saved_meals;
  constraint_name text; code smallint := 201; result jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','name','meals'] <> '{}'::jsonb or not p_intent ?& array['name','meals']
    or jsonb_typeof(p_intent->'name') <> 'string' or jsonb_typeof(p_intent->'meals') <> 'array' then
    perform ownlevel_private.supp_invalid('INVALID_RECIPE');
  end if;
  -- Same spelling as the other saved meals.
  v_name := upper(regexp_replace(btrim(p_intent->>'name'), '\s+', ' ', 'g'));
  if v_name = '' or char_length(v_name) > 120 then perform ownlevel_private.supp_invalid('INVALID_RECIPE_NAME'); end if;
  n := jsonb_array_length(p_intent->'meals');
  if n not between 2 and 50 then perform ownlevel_private.supp_invalid('INVALID_RECIPE_SIZE'); end if;
  for x in select value from jsonb_array_elements(p_intent->'meals') loop
    if jsonb_typeof(x) <> 'object' or x - array['id','updatedAt'] <> '{}'::jsonb or not x ?& array['id','updatedAt'] then
      perform ownlevel_private.supp_invalid('INVALID_RECIPE');
    end if;
    mid := ownlevel_private.supp_uuid(x->'id');
    if mid = any(ids) then perform ownlevel_private.supp_invalid('INVALID_RECIPE'); end if;
    ids := ids || mid;
    perform ownlevel_private.supp_timestamp(x->'updatedAt');
  end loop;

  -- Same lock as the other saved-meal writes.
  perform pg_advisory_xact_lock(hashtextextended(u::text, 412));
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'nutrition.recipe.from-meals.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;

  perform 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) order by m.id for share;
  if (select count(*) from public.meal_entries m where m.user_id = u and m.id = any(ids)) <> n then
    -- Another account's or missing: the same answer.
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Alguna de estas comidas ya no está disponible.');
  elsif exists (select 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) and m.entry_kind <> 'meal') then
    code := 409; result := ownlevel_private.supp_conflict('HISTORICAL_SUMMARY_NOT_SAVABLE', 'Un resumen histórico del día no puede ser un ingrediente.');
  elsif exists (select 1 from jsonb_array_elements(p_intent->'meals') e join public.meal_entries m on m.id = (e->>'id')::uuid and m.user_id = u
     where m.deleted_at is not null or m.updated_at is distinct from (e->>'updatedAt')::timestamptz) then
    code := 409; result := ownlevel_private.supp_conflict('MEALS_CHANGED', 'Estas comidas cambiaron desde que las abriste.');
  elsif exists (select 1 from public.meal_entries m where m.user_id = u and m.id = any(ids) and m.final_calories is null) then
    -- Unknown is not zero: nothing is invented. An explicit 0 kcal is a value and can be an ingredient.
    code := 409; result := ownlevel_private.supp_conflict('MEAL_WITHOUT_CALORIES', 'Una comida sin calorías cargadas no puede ser un ingrediente.');
  elsif (select sum(m.final_calories) from public.meal_entries m where m.user_id = u and m.id = any(ids)) <= 0 then
    -- A recipe of 0 kcal in total could never be registered.
    code := 409; result := ownlevel_private.supp_conflict('RECIPE_WITHOUT_CALORIES', 'Una receta necesita al menos una comida con calorías.');
  else
    select jsonb_agg(jsonb_build_object(
        'label', coalesce(nullif(btrim(m.title), ''), nullif(btrim(m.description), ''), 'COMIDA'), 'quantity', 1, 'unit', 'porción', 'base_quantity', 1,
        'base_calories', m.final_calories, 'base_protein_g', m.final_protein_g, 'base_carbs_g', m.final_carbs_g, 'base_fat_g', m.final_fat_g,
        'source_food_id', null) order by e.position)
      into items
      from jsonb_array_elements(p_intent->'meals') with ordinality e(value, position)
      join public.meal_entries m on m.id = (e.value->>'id')::uuid and m.user_id = u;
    begin
      select * into saved from public.save_saved_meal_template(null, v_name, null, 'composite', null, null, null, null, items);
      select coalesce(jsonb_agg(to_jsonb(i) order by position, id), '[]'::jsonb) into raw_items
        from public.saved_meal_items i where i.saved_meal_id = saved.id and i.user_id = u;
      result := jsonb_build_object('status', 'confirmed', 'operation', 'create', 'id', saved.id,
        'version', public.mobile_quick_source_version(jsonb_build_object('saved', to_jsonb(saved), 'items', raw_items)), 'updatedAt', saved.updated_at);
    exception when unique_violation then
      get stacked diagnostics constraint_name = constraint_name;
      if constraint_name <> 'saved_meals_user_active_name_unique' then raise; end if;
      code := 409; saved := null;
      result := ownlevel_private.supp_conflict('SAVED_NAME_EXISTS', 'Ya existe una comida guardada activa con ese nombre.');
    end;
  end if;

  update public.mobile_idempotency_keys set state = 'completed', response_status = code, response_body = result,
    resource_type = 'saved_meal', resource_id = saved.id, completed_at = clock_timestamp()
   where user_id = u and operation = 'nutrition.recipe.from-meals.v1' and idempotency_key = key;
  return query select code, result, false;
end $$;
revoke all on function public.mobile_create_recipe_from_meals(jsonb) from public, anon;
grant execute on function public.mobile_create_recipe_from_meals(jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
