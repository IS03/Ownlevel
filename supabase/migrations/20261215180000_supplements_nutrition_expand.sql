-- F1.1b Suplementos: integración nutricional atómica (#776). Spec: docs/product/specs/supplements.md §14.6, §14.15.
-- EXPAND aditivo sobre las tablas propias de F1.1a (#774, migración integrada sin cambios): configuración nutricional
-- versionada, efectos created|linked y las mismas RPC reemplazadas con firma idéntica. No altera meal_entries, day_logs,
-- foods ni sus triggers: la comida propia es una meal_entry `manual` con source_note `supplement` (los lectores Mobile
-- instalados rechazan un source_type nuevo), escrita bajo el lock 412 y la fila del día FOR UPDATE, como Nutrición.
-- Rollback conservador: supabase/rollbacks/supplements_nutrition_disable.sql (revoca lectura de efectos; datos intactos).
begin;

-- ---------------------------------------------------------------- configuración nutricional por versión (inmutable)
alter table public.supplement_schedule_versions
  add column nutrition_food_id uuid,
  add column nutrition_food_snapshot jsonb,
  add column nutrition_quantity_per_unit numeric(14,4),
  add constraint supplement_versions_nutrition_check check (
    (nutrition_food_id is null and nutrition_food_snapshot is null and nutrition_quantity_per_unit is null)
    or (nutrition_food_id is not null and jsonb_typeof(nutrition_food_snapshot) = 'object'
        and nutrition_quantity_per_unit > 0 and nutrition_quantity_per_unit <= 1000000));
comment on column public.supplement_schedule_versions.nutrition_food_snapshot is
  'Alimento congelado al configurar la pauta. nutrition_quantity_per_unit = cantidad del alimento (en su servingUnit) por 1 unidad del suplemento.';

alter table public.supplement_events add constraint supplement_events_id_user_unique unique (id, user_id);

-- ---------------------------------------------------------------- efectos nutricionales
create table public.supplement_nutrition_effects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  operation_id uuid not null,
  mode text not null,
  meal_entry_id uuid references public.meal_entries(id) on delete set null,
  meal_updated_at timestamptz,
  config jsonb,
  meal_values jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id),
  foreign key (event_id, user_id) references public.supplement_events(id, user_id) on delete cascade,
  constraint supplement_nutrition_effects_mode_check check (mode in ('created','linked')),
  constraint supplement_nutrition_effects_shape_check check (
    (mode = 'created' and jsonb_typeof(config) = 'object' and jsonb_typeof(meal_values) = 'object')
    or (mode = 'linked' and config is null and meal_values is null))
);
create index supplement_nutrition_effects_operation_idx on public.supplement_nutrition_effects (user_id, operation_id);
create index supplement_nutrition_effects_meal_idx on public.supplement_nutrition_effects (meal_entry_id) where meal_entry_id is not null;
alter table public.supplement_nutrition_effects enable row level security;
revoke all on table public.supplement_nutrition_effects from public, anon, authenticated;
grant select on table public.supplement_nutrition_effects to authenticated;
create policy supplement_nutrition_effects_select_own on public.supplement_nutrition_effects
  for select to authenticated using (user_id = (select auth.uid()));

-- Una comida solo puede quedar unida a un efecto de su misma cuenta (además de la RPC).
create function ownlevel_private.supplement_nutrition_effects_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.meal_entry_id is not null and not exists (select 1 from public.meal_entries m where m.id = new.meal_entry_id and m.user_id = new.user_id) then
    raise exception using errcode = '23503', message = 'SUPPLEMENT_NUTRITION_OWNER';
  end if;
  return new;
end $$;
create trigger supplement_nutrition_effects_owner before insert or update of meal_entry_id, user_id
on public.supplement_nutrition_effects for each row execute function ownlevel_private.supplement_nutrition_effects_owner();

-- ---------------------------------------------------------------- helpers nutricionales
-- Mismo redondeo que un alimento por cantidad en Nutrición (mobile_resolve_food_occurrence / plato).
create function ownlevel_private.supp_food_values(p_food jsonb, p_quantity numeric) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare factor double precision; cal numeric; pro numeric; carb numeric; fat numeric;
begin
  if p_food is null or p_quantity is null or p_quantity <= 0 or (p_food->>'servingQuantity')::numeric <= 0 then
    raise exception using errcode = '22023', message = 'NUTRITION_NOT_CONFIGURED';
  end if;
  factor := p_quantity::double precision / (p_food->>'servingQuantity')::double precision;
  cal := floor((p_food->>'calories')::double precision * factor + 0.5)::numeric;
  pro := floor(((p_food->>'proteinG')::double precision * factor + 2.220446049250313e-16) * 100 + 0.5)::numeric / 100;
  carb := floor(((p_food->>'carbsG')::double precision * factor + 2.220446049250313e-16) * 100 + 0.5)::numeric / 100;
  fat := floor(((p_food->>'fatG')::double precision * factor + 2.220446049250313e-16) * 100 + 0.5)::numeric / 100;
  -- Nutrición exige calorías > 0: una cantidad que redondea a 0 kcal no crea comida (missing != zero).
  if cal <= 0 then raise exception using errcode = '22023', message = 'NUTRITION_WITHOUT_CALORIES'; end if;
  if cal > 2147483647 or pro > 999999.99 or carb > 99999999.99 or fat > 99999999.99 then
    raise exception using errcode = '22023', message = 'NUTRITION_OUT_OF_RANGE';
  end if;
  return jsonb_build_object('foodQuantity', trim_scale(p_quantity), 'foodUnit', p_food->>'servingUnit',
    'calories', cal, 'proteinG', pro, 'carbsG', carb, 'fatG', fat);
end $$;

create function ownlevel_private.supp_meal_description(p_values jsonb, p_food jsonb) returns text
language sql immutable set search_path = '' as $$
  select replace((p_values->>'foodQuantity'), '.', ',') || ' ' || (p_food->>'servingUnit')
$$;

-- Etiqueta de comida derivada del momento de la toma; adicionales y momentos sin equivalente = extra.
create function ownlevel_private.supp_meal_label(p_user uuid, e public.supplement_events) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case s.moment when 'morning' then 'breakfast' when 'midday' then 'lunch' when 'afternoon' then 'snack'
      when 'dinner' then 'dinner' else 'extra' end
    from public.supplement_slots s where s.schedule_version_id = e.schedule_version_id and s.slot_key = e.slot_key and s.user_id = p_user), 'extra')
$$;

-- Hora de la comida: declarada → esa hora del día; hoy sin hora → ahora; día anterior sin hora → 12:00 marcada como reloj.
create function ownlevel_private.supp_meal_time(e public.supplement_events, p_today date) returns timestamptz
language sql stable set search_path = '' as $$
  select case when e.declared_time is not null then ((e.log_date + e.declared_time)::timestamp at time zone 'America/Argentina/Cordoba')
    when e.log_date = p_today then clock_timestamp()
    else ((e.log_date + time '12:00')::timestamp at time zone 'America/Argentina/Cordoba') end
$$;
create function ownlevel_private.supp_meal_time_source(e public.supplement_events, p_today date) returns text
language sql immutable set search_path = '' as $$
  select case when e.declared_time is not null then 'user_declared' when e.log_date = p_today then 'registration_now' else 'default_clock' end
$$;

-- ---------------------------------------------------------------- reemplazos con firma idéntica
create or replace function ownlevel_private.supp_schedule_input(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  freq text; unit text; label text; wd smallint; eq jsonb; slots jsonb := '[]'::jsonb; slot jsonb; n integer;
  moment text; key uuid; keys uuid[] := '{}'; nut jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object'
    or p - array['frequency','weekdays','unit','customUnitLabel','equivalence','slots','nutrition'] <> '{}'::jsonb
    or not p ?& array['frequency','weekdays','unit','customUnitLabel','equivalence','slots']
    or jsonb_typeof(p->'slots') <> 'array' then
    raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
  end if;
  freq := p->>'frequency'; unit := p->>'unit';
  if freq is null or freq not in ('daily','weekdays','training','rest','occasional')
    or unit is null or unit not in ('g','mg','mcg','ml','capsule','tablet','scoop','drop','serving','iu','custom') then
    raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
  end if;
  if freq = 'weekdays' then
    if jsonb_typeof(p->'weekdays') <> 'number' or (p->>'weekdays')::numeric not in (select generate_series(1,127)) then
      raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
    end if;
    wd := (p->>'weekdays')::smallint;
  elsif p->'weekdays' <> 'null'::jsonb then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
  end if;
  if unit = 'custom' then
    if jsonb_typeof(p->'customUnitLabel') <> 'string' then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE'; end if;
    label := btrim(regexp_replace(p->>'customUnitLabel', '\s+', ' ', 'g'));
    if char_length(label) not between 1 and 24 then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE'; end if;
  elsif p->'customUnitLabel' <> 'null'::jsonb then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
  end if;
  if p->'equivalence' <> 'null'::jsonb then
    if jsonb_typeof(p->'equivalence') <> 'object' or (select count(*) from jsonb_object_keys(p->'equivalence')) <> 2
      or coalesce(p->'equivalence'->>'unit', '') not in ('g','mg','mcg','ml','iu') or p->'equivalence'->>'unit' = unit then
      raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
    end if;
    eq := jsonb_build_object('quantity', ownlevel_private.supp_amount(p->'equivalence'->'quantity'), 'unit', p->'equivalence'->>'unit');
  end if;
  -- F1.1b: vínculo nutricional opcional. Ausente o null = solo suplemento (mismo hash que F1.1a).
  if p ? 'nutrition' and p->'nutrition' <> 'null'::jsonb then
    if jsonb_typeof(p->'nutrition') <> 'object' or (p->'nutrition') - array['foodId','foodVersion','quantityPerUnit'] <> '{}'::jsonb
      or not p->'nutrition' ?& array['foodId','foodVersion','quantityPerUnit']
      or jsonb_typeof(p->'nutrition'->'foodVersion') <> 'string' or p->'nutrition'->>'foodVersion' !~ '^[a-f0-9]{64}$' then
      raise exception using errcode = '22023', message = 'INVALID_NUTRITION';
    end if;
    nut := jsonb_build_object('foodId', ownlevel_private.supp_uuid(p->'nutrition'->'foodId'), 'foodVersion', p->'nutrition'->>'foodVersion',
      'quantityPerUnit', ownlevel_private.supp_amount(p->'nutrition'->'quantityPerUnit'));
  end if;
  n := jsonb_array_length(p->'slots');
  if n > 12 or (freq <> 'occasional' and n < 1) then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE'; end if;
  for slot in select value from jsonb_array_elements(p->'slots') loop
    if jsonb_typeof(slot) <> 'object' or slot - array['slotKey','moment','localTime','dose'] <> '{}'::jsonb
      or not slot ?& array['slotKey','moment','localTime','dose'] then
      raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
    end if;
    moment := slot->>'moment';
    if moment is null or moment not in ('morning','midday','afternoon','dinner','night','pre_workout','post_workout','flexible') then
      raise exception using errcode = '22023', message = 'INVALID_SCHEDULE';
    end if;
    key := case when slot->'slotKey' = 'null'::jsonb then null else ownlevel_private.supp_uuid(slot->'slotKey') end;
    if key is not null then
      if key = any(keys) then raise exception using errcode = '22023', message = 'INVALID_SCHEDULE'; end if;
      keys := keys || key;
    end if;
    slots := slots || jsonb_build_array(jsonb_build_object('slotKey', key, 'moment', moment,
      'localTime', to_char(ownlevel_private.supp_time(slot->'localTime'), 'HH24:MI'), 'dose', ownlevel_private.supp_amount(slot->'dose')));
  end loop;
  return jsonb_build_object('frequency', freq, 'weekdays', wd, 'unit', unit, 'customUnitLabel', label, 'equivalence', eq, 'slots', slots, 'nutrition', nut);
end $$;

create or replace function ownlevel_private.supp_insert_version(p_user uuid, p_supplement uuid, p_from date, p jsonb, p_allowed uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare vid uuid; slot jsonb; i integer := 0; f public.foods; snap jsonb;
begin
  -- El alimento se valida contra la versión vista por el cliente y se congela como snapshot: editarlo después no cambia la pauta.
  if p->'nutrition' is not null and p->'nutrition' <> 'null'::jsonb then
    select * into f from public.foods where id = (p->'nutrition'->>'foodId')::uuid and user_id = p_user for share;
    if f.id is null or not f.is_active then raise exception using errcode = '22023', message = 'FOOD_UNAVAILABLE'; end if;
    if public.mobile_quick_source_version(to_jsonb(f)) <> p->'nutrition'->>'foodVersion' then
      raise exception using errcode = '22023', message = 'FOOD_CHANGED';
    end if;
    if f.calories <= 0 then raise exception using errcode = '22023', message = 'FOOD_WITHOUT_CALORIES'; end if;
    snap := jsonb_build_object('foodId', f.id, 'name', f.name, 'servingQuantity', trim_scale(f.serving_quantity), 'servingUnit', f.serving_unit,
      'calories', f.calories, 'proteinG', f.protein_g, 'carbsG', f.carbs_g, 'fatG', f.fat_g, 'precision', f.precision_level,
      'version', p->'nutrition'->>'foodVersion');
  end if;
  insert into public.supplement_schedule_versions(user_id, supplement_id, effective_from, frequency, weekdays, unit,
    custom_unit_label, equivalence_quantity, equivalence_unit, nutrition_food_id, nutrition_food_snapshot, nutrition_quantity_per_unit)
  values (p_user, p_supplement, p_from, p->>'frequency', (p->>'weekdays')::smallint, p->>'unit', p->>'customUnitLabel',
    (p->'equivalence'->>'quantity')::numeric, p->'equivalence'->>'unit', (snap->>'foodId')::uuid, snap,
    case when snap is not null then (p->'nutrition'->>'quantityPerUnit')::numeric end)
  returning id into vid;
  for slot in select value from jsonb_array_elements(p->'slots') loop
    -- p_allowed se toma antes de reemplazar versiones: una toma de una versión que este cambio reemplaza sigue siendo válida.
    if slot->'slotKey' <> 'null'::jsonb and not ((slot->>'slotKey')::uuid = any(p_allowed)) then
      raise exception using errcode = '22023', message = 'INVALID_SLOT_KEY';
    end if;
    insert into public.supplement_slots(user_id, schedule_version_id, slot_key, moment, local_time, dose, position)
    values (p_user, vid, coalesce((slot->>'slotKey')::uuid, gen_random_uuid()), slot->>'moment', (slot->>'localTime')::time,
      (slot->>'dose')::numeric, i);
    i := i + 1;
  end loop;
  return vid;
end $$;

create or replace function ownlevel_private.supp_copy_version(p_user uuid, p_supplement uuid, p_source uuid, p_from date, p_dormant boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare vid uuid;
begin
  insert into public.supplement_schedule_versions(user_id, supplement_id, effective_from, effective_to, frequency, weekdays, unit,
    custom_unit_label, equivalence_quantity, equivalence_unit, nutrition_food_id, nutrition_food_snapshot, nutrition_quantity_per_unit)
  select p_user, p_supplement, p_from, case when p_dormant then p_from end, frequency, weekdays, unit, custom_unit_label,
    equivalence_quantity, equivalence_unit, nutrition_food_id, nutrition_food_snapshot, nutrition_quantity_per_unit
    from public.supplement_schedule_versions where id = p_source and user_id = p_user and supplement_id = p_supplement
  returning id into vid;
  if vid is null then raise exception using errcode = 'P0001', message = 'SUPPLEMENT_SCHEDULE_INVARIANT'; end if;
  insert into public.supplement_slots(user_id, schedule_version_id, slot_key, moment, local_time, dose, position)
  select p_user, vid, slot_key, moment, local_time, dose, position from public.supplement_slots
   where schedule_version_id = p_source and user_id = p_user;
  return vid;
end $$;

create or replace function ownlevel_private.supp_version_json(p_user uuid, v public.supplement_schedule_versions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'effectiveFrom', v.effective_from, 'effectiveTo', v.effective_to,
    'frequency', v.frequency, 'weekdays', v.weekdays, 'unit', v.unit, 'customUnitLabel', v.custom_unit_label,
    'equivalence', case when v.equivalence_quantity is null then null
      else jsonb_build_object('quantity', trim_scale(v.equivalence_quantity), 'unit', v.equivalence_unit) end,
    'nutrition', case when v.nutrition_food_snapshot is null then null
      else jsonb_build_object('food', v.nutrition_food_snapshot, 'quantityPerUnit', trim_scale(v.nutrition_quantity_per_unit)) end,
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('slotKey', s.slot_key, 'moment', s.moment,
        'localTime', to_char(s.local_time, 'HH24:MI'), 'dose', trim_scale(s.dose), 'position', s.position) order by s.position), '[]'::jsonb)
      from public.supplement_slots s where s.schedule_version_id = v.id and s.user_id = p_user))
$$;

-- F1.1b: el evento expone su efecto nutricional (sin copiar la comida): modo, comida, disponibilidad y si otro la editó.
create or replace function ownlevel_private.supp_event_json(e public.supplement_events) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'supplementId', e.supplement_id, 'date', e.log_date, 'kind', e.kind,
    'slotKey', e.slot_key, 'scheduleVersionId', e.schedule_version_id, 'quantity', trim_scale(e.quantity),
    'unit', e.unit, 'customUnitLabel', e.custom_unit_label, 'declaredTime', to_char(e.declared_time, 'HH24:MI'),
    'timeSource', e.time_source,
    'context', jsonb_build_object('value', e.context_value, 'source', e.context_source),
    'operationId', e.operation_id, 'voidedAt', e.voided_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at,
    'nutrition', (select jsonb_build_object('mode', ef.mode, 'mealId', ef.meal_entry_id,
        'mealAvailable', m.id is not null and m.deleted_at is null,
        'mealChangedElsewhere', ef.mode = 'created' and m.id is not null and m.deleted_at is null and m.updated_at is distinct from ef.meal_updated_at,
        'values', ef.meal_values)
      from public.supplement_nutrition_effects ef
      left join public.meal_entries m on m.id = ef.meal_entry_id and m.user_id = ef.user_id
     where ef.event_id = e.id and ef.user_id = e.user_id))
$$;

create or replace function public.mobile_register_supplement_events(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; d date; today date;
  item jsonb; items jsonb := '[]'::jsonb; v_kind text; sid uuid; slot uuid; qty numeric; unit text; label text; dtime time;
  rev text; v public.supplement_schedule_versions; sl public.supplement_slots; consumed numeric; skip_active text;
  ctx jsonb; opid uuid := gen_random_uuid(); code smallint := 201; result jsonb; touched uuid[] := '{}'; ev public.supplement_events;
  created jsonb := '[]'::jsonb; seen text[] := '{}'; n integer; day_locked boolean;
  nut text; meal_id uuid; writes_meal boolean; vals jsonb; dl public.day_logs; meal public.meal_entries; pos integer := 0;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','date','items'] <> '{}'::jsonb or not p_intent ?& array['date','items']
    or jsonb_typeof(p_intent->'items') <> 'array' then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT'); end if;
  d := ownlevel_private.supp_date(p_intent->'date');
  n := jsonb_array_length(p_intent->'items');
  if n not between 1 and 20 then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT'); end if;
  for item in select value from jsonb_array_elements(p_intent->'items') loop
    if jsonb_typeof(item) <> 'object'
      or item - array['supplementId','kind','slotKey','quantity','unit','customUnitLabel','declaredTime','revision','nutrition'] <> '{}'::jsonb
      or not item ?& array['supplementId','kind','slotKey','quantity','unit','customUnitLabel','declaredTime','revision']
      or coalesce(item->>'kind', '') not in ('consume','skip_slot','skip_remainder')
      or jsonb_typeof(item->'revision') <> 'string' or item->>'revision' !~ '^[0-9a-f]{64}$' then
      perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
    end if;
    v_kind := item->>'kind'; sid := ownlevel_private.supp_uuid(item->'supplementId');
    slot := case when item->'slotKey' = 'null'::jsonb then null else ownlevel_private.supp_uuid(item->'slotKey') end;
    if v_kind = 'consume' then qty := ownlevel_private.supp_amount(item->'quantity');
    elsif item->'quantity' <> 'null'::jsonb or slot is null then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
    else qty := null;
    end if;
    if v_kind = 'consume' then
      unit := item->>'unit';
      if jsonb_typeof(item->'unit') <> 'string' or unit not in ('g','mg','mcg','ml','capsule','tablet','scoop','drop','serving','iu','custom') then
        perform ownlevel_private.supp_invalid('INVALID_UNIT');
      end if;
      if unit = 'custom' then
        label := case when jsonb_typeof(item->'customUnitLabel') = 'string' then btrim(regexp_replace(item->>'customUnitLabel', '\s+', ' ', 'g')) end;
        if label is null or char_length(label) not between 1 and 24 then perform ownlevel_private.supp_invalid('INVALID_UNIT'); end if;
      elsif item->'customUnitLabel' <> 'null'::jsonb then perform ownlevel_private.supp_invalid('INVALID_UNIT');
      else label := null;
      end if;
      dtime := ownlevel_private.supp_time(item->'declaredTime');
    elsif item->'unit' <> 'null'::jsonb or item->'customUnitLabel' <> 'null'::jsonb or item->'declaredTime' <> 'null'::jsonb then
      perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
    else unit := null; label := null; dtime := null;
    end if;
    if slot is not null then
      if (sid::text || slot::text) = any(seen) then perform ownlevel_private.supp_invalid('DUPLICATE_OCCURRENCE'); end if;
      seen := seen || (sid::text || slot::text);
    end if;
    -- F1.1b: modo nutricional por ítem. Ausente = solo suplemento (mismo hash que F1.1a). Nunca por coincidencia de nombre.
    nut := 'none'; meal_id := null;
    if item ? 'nutrition' then
      if jsonb_typeof(item->'nutrition') <> 'object' or coalesce(item->'nutrition'->>'mode', '') not in ('none','create','link')
        or (item->'nutrition'->>'mode' = 'link' and ((item->'nutrition') - array['mode','mealId'] <> '{}'::jsonb or not item->'nutrition' ? 'mealId'))
        or (item->'nutrition'->>'mode' <> 'link' and (item->'nutrition') - 'mode' <> '{}'::jsonb) then
        perform ownlevel_private.supp_invalid('INVALID_NUTRITION');
      end if;
      nut := item->'nutrition'->>'mode';
      if nut = 'link' then meal_id := ownlevel_private.supp_uuid(item->'nutrition'->'mealId'); end if;
      if nut <> 'none' and v_kind <> 'consume' then perform ownlevel_private.supp_invalid('INVALID_NUTRITION'); end if;
    end if;
    items := items || jsonb_build_array(jsonb_build_object('sid', sid, 'kind', v_kind, 'slot', slot, 'qty', qty, 'unit', unit,
      'label', label, 'time', to_char(dtime, 'HH24:MI'), 'rev', item->>'revision', 'nut', nut, 'meal', meal_id));
  end loop;

  -- Un grupo (2+ ítems) nunca crea ni vincula comidas: solo suplemento (spec §14.6).
  if n > 1 and exists (select 1 from jsonb_array_elements(items) x where x->>'nut' <> 'none') then
    perform ownlevel_private.supp_invalid('NUTRITION_GROUP_NOT_ALLOWED');
  end if;
  writes_meal := exists (select 1 from jsonb_array_elements(items) x where x->>'nut' = 'create');
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'supplements.events.register.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  today := ownlevel_private.supp_today();
  if d > today then perform ownlevel_private.supp_invalid('FUTURE_DATE'); end if;

  -- gym_override se escribe desde Web sin el lock 412: la fila del día se comparte para leer contexto coherente.
  -- Con comida propia la fila del día se toma FOR UPDATE desde el inicio (el trigger de totales la actualiza): nunca se
  -- sube de SHARE a UPDATE. Sin comida propia, SHARE alcanza para leer el contexto.
  if writes_meal then perform 1 from public.day_logs where user_id = u and log_date = d for update;
  else perform 1 from public.day_logs where user_id = u and log_date = d for share;
  end if;
  day_locked := found;
  perform 1 from public.supplements where user_id = u and id in (select (x->>'sid')::uuid from jsonb_array_elements(items) x) order by id for update;
  touched := array(select distinct (x->>'sid')::uuid from jsonb_array_elements(items) x);
  ctx := ownlevel_private.supp_context(u, d);
  -- Si el día apareció recién (creado por otra transacción), se comparte su fila y se recalcula el contexto.
  -- Límite: un día creado y luego actualizado por otras dos transacciones después de este punto no se serializa;
  -- equivale a un cambio posterior (el evento conserva su snapshot y la elegibilidad se recalcula al leer).
  if not day_locked then
    if writes_meal then perform 1 from public.day_logs where user_id = u and log_date = d for update;
    else perform 1 from public.day_logs where user_id = u and log_date = d for share;
    end if;
    if found then ctx := ownlevel_private.supp_context(u, d); end if;
  end if;

  -- Validar todo antes de escribir nada: el grupo es todo o nada.
  for item in select value from jsonb_array_elements(items) loop
    sid := (item->>'sid')::uuid; slot := (item->>'slot')::uuid; v_kind := item->>'kind';
    if not exists (select 1 from public.supplements where id = sid and user_id = u) then
      code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'El suplemento ya no está disponible.'); exit;
    end if;
    v := ownlevel_private.supp_version_at(u, sid, d);
    if item->>'nut' = 'create' then
      if v.id is null or v.nutrition_food_snapshot is null then perform ownlevel_private.supp_invalid('NUTRITION_NOT_CONFIGURED'); end if;
      if item->>'unit' is distinct from v.unit or item->>'label' is distinct from v.custom_unit_label then
        perform ownlevel_private.supp_invalid('INVALID_UNIT');
      end if;
      perform ownlevel_private.supp_food_values(v.nutrition_food_snapshot, (item->>'qty')::numeric * v.nutrition_quantity_per_unit);
      if exists (select 1 from public.meal_entries m join public.day_logs dd on dd.id = m.day_log_id
                  where dd.user_id = u and dd.log_date = d and m.user_id = u and m.deleted_at is null and m.entry_kind = 'legacy_daily_summary') then
        code := 409; result := ownlevel_private.supp_conflict('DAY_HAS_HISTORICAL_SUMMARY', 'Ese día contiene un resumen histórico y no admite comidas detalladas.'); exit;
      end if;
    elsif item->>'nut' = 'link' then
      -- Solo una comida propia, activa y del mismo día. Nunca se modifica.
      select m.* into meal from public.meal_entries m where m.id = (item->>'meal')::uuid and m.user_id = u for share;
      if meal.id is null or meal.deleted_at is not null or meal.entry_kind <> 'meal'
         or not exists (select 1 from public.day_logs dd where dd.id = meal.day_log_id and dd.user_id = u and dd.log_date = d) then
        code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_NUTRITION_CHANGED', 'Esa comida ya no está disponible en ese día.', jsonb_build_object('date', d)); exit;
      end if;
    end if;
    if slot is null then
      if ownlevel_private.supp_schedule_revision(u, sid, d) <> item->>'rev' then
        code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_DAY_CHANGED', 'El día cambió. Actualizá para ver lo último.', jsonb_build_object('date', d)); exit;
      end if;
      continue;
    end if;
    if v.id is null or ownlevel_private.supp_slot_revision(u, v.id, slot, d, ctx->>'revision') is distinct from item->>'rev' then
      code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_DAY_CHANGED', 'El día cambió. Actualizá para ver lo último.', jsonb_build_object('date', d)); exit;
    end if;
    if v.frequency = 'occasional' or (v.frequency = 'weekdays' and (v.weekdays & (1 << (extract(isodow from d)::int - 1))) = 0) then
      perform ownlevel_private.supp_invalid('NOT_SCHEDULED');
    end if;
    if v_kind = 'consume' and (item->>'unit' is distinct from v.unit or item->>'label' is distinct from v.custom_unit_label) then
      perform ownlevel_private.supp_invalid('INVALID_UNIT');
    end if;
    select * into sl from public.supplement_slots where schedule_version_id = v.id and slot_key = slot;
    select coalesce(sum(quantity), 0) into consumed from public.supplement_events
     where user_id = u and supplement_id = sid and slot_key = slot and log_date = d and voided_at is null and supplement_events.kind = 'consume';
    select e.kind into skip_active from public.supplement_events e
     where e.user_id = u and e.slot_key = slot and e.log_date = d and e.voided_at is null and e.kind <> 'consume';
    if (v_kind = 'consume' and skip_active = 'skip_slot')
      or (v_kind = 'skip_slot' and (consumed > 0 or skip_active is not null))
      or (v_kind = 'skip_remainder' and (consumed = 0 or consumed >= sl.dose or skip_active is not null)) then
      code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_DAY_CHANGED', 'El estado de esa toma ya no permite esta acción.', jsonb_build_object('date', d)); exit;
    end if;
  end loop;

  if result is null then
    for item in select value from jsonb_array_elements(items) loop
      sid := (item->>'sid')::uuid; slot := (item->>'slot')::uuid;
      v := case when slot is null then null else ownlevel_private.supp_version_at(u, sid, d) end;
      insert into public.supplement_events(user_id, supplement_id, log_date, kind, slot_key, schedule_version_id, quantity, unit,
        custom_unit_label, declared_time, time_source, context_value, context_source, operation_id, operation_size)
      values (u, sid, d, item->>'kind', slot, v.id, (item->>'qty')::numeric,
        coalesce(item->>'unit', (select vv.unit from ownlevel_private.supp_version_at(u, sid, d) vv)),
        case when item->>'unit' is null then (select vv.custom_unit_label from ownlevel_private.supp_version_at(u, sid, d) vv) else item->>'label' end,
        (item->>'time')::time,
        case when item->>'time' is not null then 'declared' when d = today and item->>'kind' = 'consume' then 'registered_at' else 'unknown' end,
        ctx->>'value', ctx->>'source', opid, n)
      returning * into ev;
      pos := pos + 1;
      if item->>'nut' = 'create' then
        -- Comida propia en la misma transacción: snapshot del alimento escalado, clave idempotente estable por efecto.
        dl := public.get_or_create_day_log(d);
        perform 1 from public.day_logs where id = dl.id and user_id = u for update;
        v := ownlevel_private.supp_version_at(u, sid, d);
        vals := ownlevel_private.supp_food_values(v.nutrition_food_snapshot, ev.quantity * v.nutrition_quantity_per_unit);
        insert into public.meal_entries(user_id, day_log_id, title, description, final_calories, final_protein_g, final_carbs_g, final_fat_g,
          source_type, entry_kind, precision_level, source_note, meal_label, consumed_at, consumed_at_source, idempotency_key)
        values (u, dl.id, v.nutrition_food_snapshot->>'name', ownlevel_private.supp_meal_description(vals, v.nutrition_food_snapshot),
          (vals->>'calories')::integer, (vals->>'proteinG')::numeric, (vals->>'carbsG')::numeric, (vals->>'fatG')::numeric,
          'manual', 'meal', v.nutrition_food_snapshot->>'precision', 'supplement', ownlevel_private.supp_meal_label(u, ev),
          ownlevel_private.supp_meal_time(ev, today), ownlevel_private.supp_meal_time_source(ev, today),
          'supp:' || opid || ':' || pos)
        returning * into meal;
        select * into meal from public.meal_entries where id = meal.id;
        insert into public.supplement_nutrition_effects(user_id, event_id, operation_id, mode, meal_entry_id, meal_updated_at, config, meal_values)
        values (u, ev.id, opid, 'created', meal.id, meal.updated_at,
          jsonb_build_object('food', v.nutrition_food_snapshot, 'quantityPerUnit', trim_scale(v.nutrition_quantity_per_unit)), vals);
      elsif item->>'nut' = 'link' then
        select * into meal from public.meal_entries where id = (item->>'meal')::uuid and user_id = u;
        insert into public.supplement_nutrition_effects(user_id, event_id, operation_id, mode, meal_entry_id, meal_updated_at)
        values (u, ev.id, opid, 'linked', meal.id, meal.updated_at);
      end if;
      created := created || jsonb_build_array(ownlevel_private.supp_event_json(ev));
    end loop;
    result := jsonb_build_object('status', 'registered', 'operationId', opid, 'date', d, 'events', created);
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.events.register.v1', key, code, result, touched);
  return query select code, result, false;
end $$;

create or replace function public.mobile_correct_supplement_event(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; eid uuid; expected timestamptz;
  qty numeric; dtime time; ev public.supplement_events; code smallint := 200; result jsonb;
  ef public.supplement_nutrition_effects; meal public.meal_entries; vals jsonb; ev_found boolean;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','eventId','expectedUpdatedAt','quantity','declaredTime'] <> '{}'::jsonb
    or not p_intent ?& array['eventId','expectedUpdatedAt','quantity','declaredTime'] then
    perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
  end if;
  eid := ownlevel_private.supp_uuid(p_intent->'eventId');
  expected := ownlevel_private.supp_timestamp(p_intent->'expectedUpdatedAt');
  qty := ownlevel_private.supp_amount(p_intent->'quantity');
  dtime := ownlevel_private.supp_time(p_intent->'declaredTime');
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'supplements.event.correct.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  -- Orden de filas igual al de Nutrición: día de la comida propia (FOR UPDATE) → evento → comida.
  perform 1 from public.day_logs dd where dd.user_id = u and dd.id = (select m.day_log_id from public.supplement_nutrition_effects x
    join public.meal_entries m on m.id = x.meal_entry_id and m.user_id = u where x.event_id = eid and x.user_id = u and x.mode = 'created') for update;
  select * into ev from public.supplement_events where id = eid and user_id = u for update;
  ev_found := found;
  select * into ef from public.supplement_nutrition_effects where event_id = eid and user_id = u for update;
  if ef.mode = 'created' then select * into meal from public.meal_entries where id = ef.meal_entry_id and user_id = u for update; end if;
  if not ev_found then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Ese registro ya no está disponible.');
  elsif ev.kind <> 'consume' then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
  elsif ev.voided_at is not null or ev.updated_at is distinct from expected then
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_EVENT_CHANGED', 'Ese registro cambió desde que lo abriste.', jsonb_build_object('date', ev.log_date));
  elsif meal.id is not null and meal.deleted_at is null and meal.updated_at is distinct from ef.meal_updated_at then
    -- La comida propia fue editada fuera de Suplementos: no se pisa ni se corrige el evento a medias.
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_NUTRITION_CHANGED', 'La comida de este registro cambió en Nutrición. No se corrigió nada.', jsonb_build_object('date', ev.log_date));
  elsif meal.id is not null and meal.deleted_at is null and exists (select 1 from public.meal_entries m where m.user_id = u
      and m.day_log_id = meal.day_log_id and m.deleted_at is null and m.entry_kind = 'legacy_daily_summary') then
    code := 409; result := ownlevel_private.supp_conflict('DAY_HAS_HISTORICAL_SUMMARY', 'Ese día contiene un resumen histórico y no admite comidas detalladas.');
  else
    if meal.id is not null and meal.deleted_at is null then
      -- Reescala solo la comida propia intacta con el snapshot congelado del efecto (no con el alimento actual).
      vals := ownlevel_private.supp_food_values(ef.config->'food', qty * (ef.config->>'quantityPerUnit')::numeric);
      update public.meal_entries set final_calories = (vals->>'calories')::integer, final_protein_g = (vals->>'proteinG')::numeric,
          final_carbs_g = (vals->>'carbsG')::numeric, final_fat_g = (vals->>'fatG')::numeric,
          description = ownlevel_private.supp_meal_description(vals, ef.config->'food'),
          consumed_at = case when dtime is null then consumed_at
            else ((ev.log_date + dtime)::timestamp at time zone 'America/Argentina/Cordoba') end,
          consumed_at_source = case when dtime is null then consumed_at_source else 'user_declared' end
       where id = meal.id and user_id = u;
      select * into meal from public.meal_entries where id = meal.id;
      update public.supplement_nutrition_effects set meal_updated_at = meal.updated_at, meal_values = vals, updated_at = clock_timestamp()
       where id = ef.id;
    end if;
    -- Misma fecha, slot, versión y unidad: la corrección se evalúa contra la versión de su día.
    update public.supplement_events set quantity = qty, declared_time = dtime,
        time_source = case when dtime is not null then 'declared' when ev.time_source = 'declared' then 'unknown' else ev.time_source end,
        updated_at = clock_timestamp()
     where id = eid and user_id = u returning * into ev;
    result := jsonb_build_object('status', 'saved', 'event', ownlevel_private.supp_event_json(ev));
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.event.correct.v1', key, code, result, array[ev.supplement_id]);
  return query select code, result, false;
end $$;

create or replace function public.mobile_undo_supplement_operation(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; opid uuid; listed jsonb := '{}'::jsonb;
  x jsonb; code smallint := 200; result jsonb; undo uuid := gen_random_uuid(); touched uuid[]; voided jsonb; d date; removed jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','operationId','events'] <> '{}'::jsonb or not p_intent ?& array['operationId','events']
    or jsonb_typeof(p_intent->'events') <> 'array' or jsonb_array_length(p_intent->'events') not between 1 and 20 then
    perform ownlevel_private.supp_invalid('INVALID_UNDO');
  end if;
  opid := ownlevel_private.supp_uuid(p_intent->'operationId');
  for x in select value from jsonb_array_elements(p_intent->'events') loop
    if jsonb_typeof(x) <> 'object' or x - array['id','updatedAt'] <> '{}'::jsonb or not x ?& array['id','updatedAt'] then
      perform ownlevel_private.supp_invalid('INVALID_UNDO');
    end if;
    if listed ? (ownlevel_private.supp_uuid(x->'id'))::text then perform ownlevel_private.supp_invalid('INVALID_UNDO'); end if;
    listed := listed || jsonb_build_object(x->>'id', ownlevel_private.supp_timestamp(x->'updatedAt'));
  end loop;
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'supplements.operation.undo.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  -- Orden de filas igual al de Nutrición: días de las comidas propias (FOR UPDATE) → eventos → efectos → comidas.
  perform 1 from public.day_logs dd where dd.user_id = u and dd.id in (select m.day_log_id from public.supplement_nutrition_effects ef
    join public.meal_entries m on m.id = ef.meal_entry_id and m.user_id = u
   where ef.user_id = u and ef.operation_id = opid and ef.mode = 'created') order by dd.id for update;
  perform 1 from public.supplement_events where user_id = u and operation_id = opid order by id for update;
  perform 1 from public.supplement_nutrition_effects where user_id = u and operation_id = opid order by id for update;
  perform 1 from public.meal_entries m where m.user_id = u and m.id in (select ef.meal_entry_id from public.supplement_nutrition_effects ef
   where ef.user_id = u and ef.operation_id = opid and ef.mode = 'created') order by m.id for update;
  touched := array(select distinct supplement_id from public.supplement_events where user_id = u and operation_id = opid);
  select min(log_date) into d from public.supplement_events where user_id = u and operation_id = opid;
  if not exists (select 1 from public.supplement_events where user_id = u and operation_id = opid) then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Esa acción ya no está disponible.');
  elsif exists (select 1 from jsonb_object_keys(listed) k where not exists (
      select 1 from public.supplement_events e where e.id = k::uuid and e.user_id = u and e.operation_id = opid))
     or (select count(*) from public.supplement_events where user_id = u and operation_id = opid)
        < (select max(operation_size) from public.supplement_events where user_id = u and operation_id = opid) then
    -- Un evento de la operación desapareció: su suplemento fue eliminado. Nunca se deshace a medias.
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_DELETED', 'Parte de esta acción ya no existe. No se deshizo nada.');
  elsif (select count(*) from public.supplement_events where user_id = u and operation_id = opid) <> (select count(*) from jsonb_object_keys(listed))
     or exists (select 1 from public.supplement_events e where e.user_id = u and e.operation_id = opid
        and (e.voided_at is not null or e.updated_at is distinct from (listed->>(e.id::text))::timestamptz)) then
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_EVENT_CHANGED', 'Esta acción cambió desde entonces. No se deshizo nada.', jsonb_build_object('date', d));
  elsif exists (
      -- Un «restante omitido» nunca queda sin consumo positivo.
      select 1 from public.supplement_events s where s.user_id = u and s.kind = 'skip_remainder' and s.voided_at is null
         and s.operation_id <> opid
         and exists (select 1 from public.supplement_events o where o.user_id = u and o.operation_id = opid
                      and o.slot_key = s.slot_key and o.log_date = s.log_date and o.kind = 'consume')
         and not exists (select 1 from public.supplement_events c where c.user_id = u and c.slot_key = s.slot_key and c.log_date = s.log_date
                      and c.kind = 'consume' and c.voided_at is null and c.operation_id <> opid)) then
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_DAY_CHANGED', 'Primero deshacé la omisión del restante.', jsonb_build_object('date', d));
  elsif exists (select 1 from public.supplement_nutrition_effects ef join public.meal_entries m on m.id = ef.meal_entry_id and m.user_id = u
       where ef.user_id = u and ef.operation_id = opid and ef.mode = 'created' and m.deleted_at is null
         and m.updated_at is distinct from ef.meal_updated_at) then
    -- La comida propia fue editada en Nutrición: no se borra ni se deshace a medias.
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_NUTRITION_CHANGED', 'La comida de esta acción cambió en Nutrición. No se deshizo nada.', jsonb_build_object('date', d));
  else
    with done as (
      update public.supplement_events set voided_at = clock_timestamp(), voided_by_operation = undo, updated_at = clock_timestamp()
       where user_id = u and operation_id = opid returning *)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'updatedAt', updated_at, 'voidedAt', voided_at) order by id), '[]'::jsonb)
      into voided from done;
    -- Solo la comida propia intacta se retira (borrado lógico, como Nutrición). Vinculadas: nunca se tocan. Faltantes: no se recrean.
    with gone as (
      update public.meal_entries m set deleted_at = clock_timestamp()
        from public.supplement_nutrition_effects ef
       where ef.user_id = u and ef.operation_id = opid and ef.mode = 'created' and m.id = ef.meal_entry_id and m.user_id = u
         and m.deleted_at is null
      returning m.id)
    select coalesce(jsonb_agg(id order by id), '[]'::jsonb) into removed from gone;
    result := jsonb_build_object('status', 'undone', 'operationId', opid, 'date', d, 'events', voided, 'removedMealIds', removed);
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.operation.undo.v1', key, code, result, touched);
  return query select code, result, false;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'ownlevel_private.supplement_nutrition_effects_owner()', 'ownlevel_private.supp_food_values(jsonb,numeric)',
    'ownlevel_private.supp_meal_description(jsonb,jsonb)', 'ownlevel_private.supp_meal_label(uuid,public.supplement_events)',
    'ownlevel_private.supp_meal_time(public.supplement_events,date)', 'ownlevel_private.supp_meal_time_source(public.supplement_events,date)',
    'ownlevel_private.supp_event_json(public.supplement_events)', 'ownlevel_private.supp_version_json(uuid,public.supplement_schedule_versions)',
    'ownlevel_private.supp_schedule_input(jsonb)', 'ownlevel_private.supp_insert_version(uuid,uuid,date,jsonb,uuid[])',
    'ownlevel_private.supp_copy_version(uuid,uuid,uuid,date,boolean)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.mobile_register_supplement_events(jsonb)', 'public.mobile_correct_supplement_event(jsonb)',
    'public.mobile_undo_supplement_operation(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
