-- F1.1a Suplementos: EXPAND aditivo (#774). Spec: docs/product/specs/supplements.md §14.
-- Tablas nuevas con dueño, RLS de solo lectura propia, escritura únicamente por RPC SECURITY DEFINER.
-- Sin columnas en tablas existentes, sin extensiones nuevas, sin efectos nutricionales (F1.1b).
-- Toda escritura toma solo el lock de usuario 412 (ledger/Nutrición) y luego filas; nunca 413 ni 771923.
-- Rollback conservador: supabase/rollbacks/supplements_expand_disable.sql (revoca las RPC, conserva datos).

-- ---------------------------------------------------------------- tablas

create table public.supplements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon_key text not null,
  sort_order integer not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint supplements_name_check check (char_length(name) between 1 and 80 and name = btrim(name)),
  constraint supplements_icon_check check (icon_key in
    ('pill','capsule','tablet','powder','drop','bottle','leaf','bolt','heart','sun','moon','sparkles','generic'))
);
create index supplements_user_order_idx on public.supplements (user_id, sort_order);

create table public.supplement_schedule_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  supplement_id uuid not null,
  effective_from date not null,
  effective_to date,
  frequency text not null,
  weekdays smallint,
  unit text not null,
  custom_unit_label text,
  equivalence_quantity numeric(14,4),
  equivalence_unit text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (id, supplement_id, user_id),
  foreign key (supplement_id, user_id) references public.supplements(id, user_id) on delete cascade,
  -- effective_to = effective_from: versión inactiva (rango vacío) que solo guarda la configuración de un archivado.
  constraint supplement_versions_range_check check (effective_to is null or effective_to >= effective_from),
  constraint supplement_versions_frequency_check check (frequency in ('daily','weekdays','training','rest','occasional')),
  constraint supplement_versions_weekdays_check check (
    (frequency = 'weekdays' and weekdays between 1 and 127) or (frequency <> 'weekdays' and weekdays is null)),
  constraint supplement_versions_unit_check check (unit in ('g','mg','mcg','ml','capsule','tablet','scoop','drop','serving','iu','custom')),
  constraint supplement_versions_custom_check check (
    (unit = 'custom' and char_length(custom_unit_label) between 1 and 24 and custom_unit_label = btrim(custom_unit_label))
    or (unit <> 'custom' and custom_unit_label is null)),
  constraint supplement_versions_equivalence_check check (
    (equivalence_quantity is null and equivalence_unit is null)
    or (equivalence_quantity > 0 and equivalence_quantity <= 1000000
        and equivalence_unit in ('g','mg','mcg','ml','iu') and equivalence_unit <> unit))
);
create index supplement_versions_lookup_idx on public.supplement_schedule_versions (user_id, supplement_id, effective_from);

create table public.supplement_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  schedule_version_id uuid not null,
  slot_key uuid not null,
  moment text not null,
  local_time time,
  dose numeric(14,4) not null,
  position smallint not null,
  unique (schedule_version_id, slot_key),
  unique (schedule_version_id, position),
  foreign key (schedule_version_id, user_id) references public.supplement_schedule_versions(id, user_id) on delete cascade,
  constraint supplement_slots_moment_check check (moment in ('morning','midday','afternoon','dinner','night','pre_workout','post_workout','flexible')),
  constraint supplement_slots_dose_check check (dose > 0 and dose <= 1000000),
  constraint supplement_slots_position_check check (position between 0 and 11)
);

create table public.supplement_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  supplement_id uuid not null,
  log_date date not null,
  kind text not null,
  slot_key uuid,
  schedule_version_id uuid,
  quantity numeric(14,4),
  unit text not null,
  custom_unit_label text,
  declared_time time,
  time_source text not null,
  context_value text,
  context_source text,
  operation_id uuid not null,
  operation_size smallint not null,
  voided_at timestamptz,
  voided_by_operation uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (supplement_id, user_id) references public.supplements(id, user_id) on delete cascade,
  foreign key (schedule_version_id, supplement_id, user_id)
    references public.supplement_schedule_versions(id, supplement_id, user_id) on delete cascade,
  foreign key (schedule_version_id, slot_key) references public.supplement_slots(schedule_version_id, slot_key) on delete cascade,
  constraint supplement_events_kind_check check (kind in ('consume','skip_slot','skip_remainder')),
  constraint supplement_events_shape_check check (
    (kind = 'consume' and quantity > 0 and quantity <= 1000000)
    or (kind <> 'consume' and quantity is null and slot_key is not null)),
  constraint supplement_events_slot_version_check check (slot_key is null or schedule_version_id is not null),
  constraint supplement_events_unit_check check (unit in ('g','mg','mcg','ml','capsule','tablet','scoop','drop','serving','iu','custom')),
  constraint supplement_events_custom_check check ((unit = 'custom') = (custom_unit_label is not null)),
  constraint supplement_events_time_check check (
    (time_source = 'declared' and declared_time is not null) or (time_source in ('unknown','registered_at') and declared_time is null)),
  constraint supplement_events_context_check check (
    (context_value is null and context_source is null)
    or (context_value = 'training' and context_source in ('session','manual','nutrition'))
    or (context_value = 'rest' and context_source = 'manual')),
  constraint supplement_events_operation_size_check check (operation_size between 1 and 20),
  constraint supplement_events_void_check check ((voided_at is null) = (voided_by_operation is null))
);
create index supplement_events_day_idx on public.supplement_events (user_id, log_date);
create index supplement_events_supplement_day_idx on public.supplement_events (user_id, supplement_id, log_date);
create index supplement_events_operation_idx on public.supplement_events (user_id, operation_id);
create unique index supplement_events_one_active_skip_idx on public.supplement_events (user_id, slot_key, log_date)
  where kind in ('skip_slot','skip_remainder') and voided_at is null;

create table public.supplement_day_contexts (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  context text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date),
  constraint supplement_day_contexts_check check (context in ('training','rest'))
);

-- Qué suplementos tocó cada recibo: permite redactar recibos al eliminar (§14.8).
create table public.supplement_operation_resources (
  user_id uuid not null,
  operation text not null,
  idempotency_key text not null,
  supplement_id uuid not null,
  primary key (user_id, operation, idempotency_key, supplement_id),
  foreign key (user_id, operation, idempotency_key)
    references public.mobile_idempotency_keys(user_id, operation, idempotency_key) on delete cascade
);
create index supplement_operation_resources_supplement_idx on public.supplement_operation_resources (user_id, supplement_id);

-- Versiones de un mismo suplemento nunca se solapan (defensa además de la RPC; sin btree_gist).
create function ownlevel_private.supplement_versions_no_overlap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.supplement_schedule_versions v
    where v.user_id = new.user_id and v.supplement_id = new.supplement_id and v.id <> new.id
      and daterange(v.effective_from, v.effective_to) && daterange(new.effective_from, new.effective_to)) then
    raise exception using errcode = '23P01', message = 'SUPPLEMENT_SCHEDULE_OVERLAP';
  end if;
  return new;
end $$;
create trigger supplement_versions_no_overlap after insert or update of effective_from, effective_to
on public.supplement_schedule_versions for each row execute function ownlevel_private.supplement_versions_no_overlap();

do $$
declare t text;
begin
  foreach t in array array['supplements','supplement_schedule_versions','supplement_slots','supplement_events','supplement_day_contexts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
  end loop;
end $$;
alter table public.supplement_operation_resources enable row level security;
revoke all on table public.supplement_operation_resources from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers privados

create function ownlevel_private.supp_today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Argentina/Cordoba')::date
$$;

create function ownlevel_private.supp_hash(p jsonb) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(p::text, 'UTF8'), 'sha256'), 'hex')
$$;

create function ownlevel_private.supp_invalid(p_code text) returns void language plpgsql set search_path = '' as $$
begin raise exception using errcode = '22023', message = p_code; end $$;

-- Cantidad del contrato: número finito > 0, ≤ 1.000.000 y ≤ 4 decimales.
create function ownlevel_private.supp_amount(p jsonb) returns numeric language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if p is null or jsonb_typeof(p) <> 'number' then raise exception using errcode = '22023', message = 'INVALID_AMOUNT'; end if;
  v := p::text::numeric;
  if v <= 0 or v > 1000000 or v <> round(v, 4) then raise exception using errcode = '22023', message = 'INVALID_AMOUNT'; end if;
  return v;
end $$;

create function ownlevel_private.supp_time(p jsonb) returns time language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p) <> 'string' or p #>> '{}' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception using errcode = '22023', message = 'INVALID_TIME';
  end if;
  return (p #>> '{}')::time;
end $$;

create function ownlevel_private.supp_date(p jsonb) returns date language plpgsql immutable set search_path = '' as $$
declare d date;
begin
  if p is null or jsonb_typeof(p) <> 'string' or p #>> '{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = '22023', message = 'INVALID_DATE';
  end if;
  begin d := (p #>> '{}')::date; exception when others then raise exception using errcode = '22023', message = 'INVALID_DATE'; end;
  if d::text <> p #>> '{}' or d < date '2000-01-01' or d > date '2100-12-31' then
    raise exception using errcode = '22023', message = 'INVALID_DATE';
  end if;
  return d;
end $$;

create function ownlevel_private.supp_uuid(p jsonb) returns uuid language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'string'
    or p #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'INVALID_ID';
  end if;
  return (p #>> '{}')::uuid;
end $$;

create function ownlevel_private.supp_timestamp(p jsonb) returns timestamptz language plpgsql immutable set search_path = '' as $$
declare t timestamptz;
begin
  if p is null or jsonb_typeof(p) <> 'string' then raise exception using errcode = '22023', message = 'INVALID_UPDATED_AT'; end if;
  begin t := (p #>> '{}')::timestamptz; exception when others then raise exception using errcode = '22023', message = 'INVALID_UPDATED_AT'; end;
  if not isfinite(t) then raise exception using errcode = '22023', message = 'INVALID_UPDATED_AT'; end if;
  return t;
end $$;

create function ownlevel_private.supp_name(p jsonb) returns text language plpgsql immutable set search_path = '' as $$
declare v text;
begin
  if p is null or jsonb_typeof(p) <> 'string' then raise exception using errcode = '22023', message = 'INVALID_NAME'; end if;
  v := btrim(regexp_replace(p #>> '{}', '\s+', ' ', 'g'));
  if char_length(v) not between 1 and 80 then raise exception using errcode = '22023', message = 'INVALID_NAME'; end if;
  return v;
end $$;

-- Contexto efectivo (§14.3): sesión real > manual > gym_override = true > desconocido.
-- La revisión cubre toda la evidencia, también la que hoy no decide (fila manual inerte, sesiones descartadas).
create function ownlevel_private.supp_context(p_user uuid, p_date date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  manual public.supplement_day_contexts; gym boolean; sessions jsonb; has_session boolean;
  v text; src text;
begin
  select * into manual from public.supplement_day_contexts where user_id = p_user and log_date = p_date;
  select d.gym_override, coalesce(jsonb_agg(jsonb_build_array(w.id, w.status, w.updated_at) order by w.id) filter (where w.id is not null), '[]'::jsonb),
         coalesce(bool_or(w.status::text in ('in_progress','completed')), false)
    into gym, sessions, has_session
    from public.day_logs d left join public.workout_sessions w on w.day_log_id = d.id and w.user_id = p_user
   where d.user_id = p_user and d.log_date = p_date
   group by d.gym_override;
  sessions := coalesce(sessions, '[]'::jsonb); has_session := coalesce(has_session, false);
  if has_session then v := 'training'; src := 'session';
  elsif manual.context is not null then v := manual.context; src := 'manual';
  elsif gym is true then v := 'training'; src := 'nutrition';
  end if;
  return jsonb_build_object(
    'value', v, 'source', src,
    'manual', case when manual.context is null then null else jsonb_build_object('context', manual.context, 'updatedAt', manual.updated_at) end,
    'revision', ownlevel_private.supp_hash(jsonb_build_array(v, src, manual.context, manual.updated_at, gym, sessions)));
end $$;

create function ownlevel_private.supp_version_at(p_user uuid, p_supplement uuid, p_date date)
returns public.supplement_schedule_versions language sql stable security definer set search_path = '' as $$
  select v.* from public.supplement_schedule_versions v
   where v.user_id = p_user and v.supplement_id = p_supplement
     and v.effective_from <= p_date and (v.effective_to is null or v.effective_to > p_date)
$$;

-- Revisión por ocurrencia (§14.7): versión, slot, dosis, unidad, eventos del slot ese día y, si es condicional, contexto.
create function ownlevel_private.supp_slot_revision(p_user uuid, p_version uuid, p_slot uuid, p_date date, p_context_revision text)
returns text language sql stable security definer set search_path = '' as $$
  select ownlevel_private.supp_hash(jsonb_build_array(
    v.id, s.slot_key, s.dose, v.unit, v.custom_unit_label,
    (select coalesce(jsonb_agg(jsonb_build_array(e.id, e.updated_at, e.voided_at) order by e.id), '[]'::jsonb)
       from public.supplement_events e
      where e.user_id = p_user and e.supplement_id = v.supplement_id and e.slot_key = s.slot_key and e.log_date = p_date),
    case when v.frequency in ('training','rest') then p_context_revision end))
  from public.supplement_schedule_versions v
  join public.supplement_slots s on s.schedule_version_id = v.id and s.user_id = p_user
  where v.id = p_version and v.user_id = p_user and s.slot_key = p_slot
$$;

-- Revisión para tomas adicionales: versión vigente ese día y estado de archivo (no el nombre ni el orden).
create function ownlevel_private.supp_schedule_revision(p_user uuid, p_supplement uuid, p_date date)
returns text language sql stable security definer set search_path = '' as $$
  select ownlevel_private.supp_hash(jsonb_build_array(
    (select v.id from public.supplement_schedule_versions v where v.user_id = p_user and v.supplement_id = p_supplement
        and v.effective_from <= p_date and (v.effective_to is null or v.effective_to > p_date)),
    (select s.archived_at is not null from public.supplements s where s.id = p_supplement and s.user_id = p_user)))
$$;

-- Día observado: cualquier evento del suplemento ese día, también anulado. Lo anulado conserva su trazabilidad
-- (versión y slot), así que la pauta de ese día no se reemplaza: el corte pasa a mañana.
create function ownlevel_private.supp_has_events(p_user uuid, p_supplement uuid, p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.supplement_events e where e.user_id = p_user and e.supplement_id = p_supplement
    and e.log_date = p_date)
$$;

-- Precondición del orden: el conjunto y la posición vigentes de todos los suplementos de la cuenta.
create function ownlevel_private.supp_order_revision(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select ownlevel_private.supp_hash(coalesce((select jsonb_agg(jsonb_build_array(s.id, s.sort_order) order by s.id)
    from public.supplements s where s.user_id = p_user), '[]'::jsonb))
$$;

create function ownlevel_private.supp_event_json(e public.supplement_events) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'supplementId', e.supplement_id, 'date', e.log_date, 'kind', e.kind,
    'slotKey', e.slot_key, 'scheduleVersionId', e.schedule_version_id, 'quantity', trim_scale(e.quantity),
    'unit', e.unit, 'customUnitLabel', e.custom_unit_label, 'declaredTime', to_char(e.declared_time, 'HH24:MI'),
    'timeSource', e.time_source,
    'context', jsonb_build_object('value', e.context_value, 'source', e.context_source),
    'operationId', e.operation_id, 'voidedAt', e.voided_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at)
$$;

create function ownlevel_private.supp_version_json(p_user uuid, v public.supplement_schedule_versions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'effectiveFrom', v.effective_from, 'effectiveTo', v.effective_to,
    'frequency', v.frequency, 'weekdays', v.weekdays, 'unit', v.unit, 'customUnitLabel', v.custom_unit_label,
    'equivalence', case when v.equivalence_quantity is null then null
      else jsonb_build_object('quantity', trim_scale(v.equivalence_quantity), 'unit', v.equivalence_unit) end,
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('slotKey', s.slot_key, 'moment', s.moment,
        'localTime', to_char(s.local_time, 'HH24:MI'), 'dose', trim_scale(s.dose), 'position', s.position) order by s.position), '[]'::jsonb)
      from public.supplement_slots s where s.schedule_version_id = v.id and s.user_id = p_user))
$$;

-- Ítem del catálogo: versiones vigente y futuras; si no hay (archivado), la última, para restaurar.
create function ownlevel_private.supp_supplement_json(p_user uuid, p_supplement uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.supplements; today date := ownlevel_private.supp_today(); versions jsonb;
begin
  select * into s from public.supplements where id = p_supplement and user_id = p_user;
  if not found then return null; end if;
  select coalesce(jsonb_agg(ownlevel_private.supp_version_json(p_user, v) order by v.effective_from), '[]'::jsonb) into versions
    from public.supplement_schedule_versions v
   where v.user_id = p_user and v.supplement_id = s.id and (v.effective_to is null or v.effective_to > today);
  if versions = '[]'::jsonb then
    select coalesce(jsonb_agg(ownlevel_private.supp_version_json(p_user, v)), '[]'::jsonb) into versions
      from (select * from public.supplement_schedule_versions v where v.user_id = p_user and v.supplement_id = s.id
            order by v.effective_from desc limit 1) v;
  end if;
  return jsonb_build_object('id', s.id, 'name', s.name, 'iconKey', s.icon_key, 'sortOrder', s.sort_order,
    'archivedAt', s.archived_at, 'createdAt', s.created_at, 'updatedAt', s.updated_at, 'versions', versions);
end $$;

-- Valida y normaliza una pauta del contrato.
create function ownlevel_private.supp_schedule_input(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  freq text; unit text; label text; wd smallint; eq jsonb; slots jsonb := '[]'::jsonb; slot jsonb; n integer;
  moment text; key uuid; keys uuid[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object'
    or p - array['frequency','weekdays','unit','customUnitLabel','equivalence','slots'] <> '{}'::jsonb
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
  return jsonb_build_object('frequency', freq, 'weekdays', wd, 'unit', unit, 'customUnitLabel', label, 'equivalence', eq, 'slots', slots);
end $$;

-- Corta la pauta en p_cut: borra versiones que empiezan desde ese día (nunca tienen eventos) y cierra la vigente.
create function ownlevel_private.supp_truncate(p_user uuid, p_supplement uuid, p_cut date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.supplement_events e join public.supplement_schedule_versions v on v.id = e.schedule_version_id
     where v.user_id = p_user and v.supplement_id = p_supplement and v.effective_from >= p_cut
       and (v.effective_to is null or v.effective_to > v.effective_from)) then
    raise exception using errcode = 'P0001', message = 'SUPPLEMENT_SCHEDULE_INVARIANT';
  end if;
  delete from public.supplement_schedule_versions where user_id = p_user and supplement_id = p_supplement and effective_from >= p_cut
     and (effective_to is null or effective_to > effective_from);
  update public.supplement_schedule_versions set effective_to = p_cut
   where user_id = p_user and supplement_id = p_supplement and effective_from < p_cut and (effective_to is null or effective_to > p_cut);
end $$;

-- Inserta una versión normalizada. Un slotKey enviado continúa una toma del mismo suplemento (lista previa al cambio).
create function ownlevel_private.supp_insert_version(p_user uuid, p_supplement uuid, p_from date, p jsonb, p_allowed uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare vid uuid; slot jsonb; i integer := 0;
begin
  insert into public.supplement_schedule_versions(user_id, supplement_id, effective_from, frequency, weekdays, unit,
    custom_unit_label, equivalence_quantity, equivalence_unit)
  values (p_user, p_supplement, p_from, p->>'frequency', (p->>'weekdays')::smallint, p->>'unit', p->>'customUnitLabel',
    (p->'equivalence'->>'quantity')::numeric, p->'equivalence'->>'unit')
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

-- Copia una versión (mismos slot_key) desde p_from; p_dormant = rango vacío que solo conserva la configuración.
create function ownlevel_private.supp_copy_version(p_user uuid, p_supplement uuid, p_source uuid, p_from date, p_dormant boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare vid uuid;
begin
  insert into public.supplement_schedule_versions(user_id, supplement_id, effective_from, effective_to, frequency, weekdays, unit,
    custom_unit_label, equivalence_quantity, equivalence_unit)
  select p_user, p_supplement, p_from, case when p_dormant then p_from end, frequency, weekdays, unit, custom_unit_label,
    equivalence_quantity, equivalence_unit
    from public.supplement_schedule_versions where id = p_source and user_id = p_user and supplement_id = p_supplement
  returning id into vid;
  if vid is null then raise exception using errcode = 'P0001', message = 'SUPPLEMENT_SCHEDULE_INVARIANT'; end if;
  insert into public.supplement_slots(user_id, schedule_version_id, slot_key, moment, local_time, dose, position)
  select p_user, vid, slot_key, moment, local_time, dose, position from public.supplement_slots
   where schedule_version_id = p_source and user_id = p_user;
  return vid;
end $$;

-- Ledger compartido: misma semántica que Nutrición (expires_at infinito, hash, replay sin reevaluar).
create function ownlevel_private.supp_ledger_begin(p_user uuid, p_operation text, p_key text, p_hash text)
returns public.mobile_idempotency_keys language plpgsql security definer set search_path = '' as $$
declare ledger public.mobile_idempotency_keys;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 412));
  insert into public.mobile_idempotency_keys(user_id, operation, idempotency_key, request_hash, expires_at)
  values (p_user, p_operation, p_key, p_hash, 'infinity') on conflict (user_id, operation, idempotency_key) do nothing;
  select * into ledger from public.mobile_idempotency_keys
   where user_id = p_user and operation = p_operation and idempotency_key = p_key for update;
  return ledger;
end $$;

create function ownlevel_private.supp_ledger_complete(p_user uuid, p_operation text, p_key text, p_status smallint,
  p_body jsonb, p_supplements uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.mobile_idempotency_keys set state = 'completed', response_status = p_status, response_body = p_body,
    resource_type = 'supplement', completed_at = clock_timestamp()
   where user_id = p_user and operation = p_operation and idempotency_key = p_key;
  -- Todo recibo (éxito o conflicto) indexa los suplementos existentes que menciona o intentó tocar, para poder redactarlo.
  -- Un 404 sobre un ID inexistente no guarda datos del suplemento: no hace falta indexarlo.
  insert into public.supplement_operation_resources(user_id, operation, idempotency_key, supplement_id)
  select distinct p_user, p_operation, p_key, x from unnest(p_supplements) x
   where exists (select 1 from public.supplements s where s.id = x and s.user_id = p_user)
  on conflict do nothing;
end $$;

create function ownlevel_private.supp_key(p jsonb) returns text language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p->'idempotencyKey') <> 'string' or p->>'idempotencyKey' !~ '^[A-Za-z0-9._:-]{1,128}$' then
    raise exception using errcode = '22023', message = 'INVALID_IDEMPOTENCY_KEY';
  end if;
  return p->>'idempotencyKey';
end $$;

create function ownlevel_private.supp_conflict(p_code text, p_message text, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('error', p_code, 'message', p_message) || p_extra
$$;

-- ---------------------------------------------------------------- lecturas

create function public.mobile_read_supplements() returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '8s' as $$
declare u uuid := (select auth.uid());
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  return jsonb_build_object('today', ownlevel_private.supp_today(), 'orderRevision', ownlevel_private.supp_order_revision(u),
    'supplements', (select coalesce(jsonb_agg(ownlevel_private.supp_supplement_json(u, s.id) order by s.sort_order, s.created_at, s.id), '[]'::jsonb)
      from public.supplements s where s.user_id = u));
end $$;

-- Hechos del día; la derivación de estados y el resumen viven en src/lib/supplements (función pura compartida).
create function public.mobile_read_supplements_day(p_date date) returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '8s' as $$
declare u uuid := (select auth.uid()); ctx jsonb; items jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  if p_date is null or p_date < date '2000-01-01' or p_date > date '2100-12-31' then
    raise exception using errcode = '22023', message = 'INVALID_DATE';
  end if;
  ctx := ownlevel_private.supp_context(u, p_date);
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'iconKey', s.icon_key, 'sortOrder', s.sort_order, 'archivedAt', s.archived_at, 'updatedAt', s.updated_at,
      'scheduleRevision', ownlevel_private.supp_schedule_revision(u, s.id, p_date),
      'version', case when v.id is null then null else ownlevel_private.supp_version_json(u, v) end,
      'slotRevisions', case when v.id is null then '{}'::jsonb else (select coalesce(jsonb_object_agg(sl.slot_key,
          ownlevel_private.supp_slot_revision(u, v.id, sl.slot_key, p_date, ctx->>'revision')), '{}'::jsonb)
        from public.supplement_slots sl where sl.schedule_version_id = v.id and sl.user_id = u) end,
      'events', (select coalesce(jsonb_agg(ownlevel_private.supp_event_json(e) order by e.created_at, e.id), '[]'::jsonb)
        from public.supplement_events e where e.user_id = u and e.supplement_id = s.id and e.log_date = p_date and e.voided_at is null)
    ) order by s.sort_order, s.created_at, s.id), '[]'::jsonb)
    into items
    from public.supplements s
    left join lateral (select * from ownlevel_private.supp_version_at(u, s.id, p_date)) v on true
   where s.user_id = u;
  return jsonb_build_object('date', p_date, 'today', ownlevel_private.supp_today(), 'context', ctx, 'supplements', items);
end $$;

-- ---------------------------------------------------------------- catálogo, pauta, archivo y eliminación

create function public.mobile_mutate_supplement(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); op text; key text; hash text; ledger public.mobile_idempotency_keys;
  sid uuid; expected timestamptz; nm text; icon text; sched jsonb; eff date; ids uuid[]; s public.supplements;
  today date; code smallint := 200; result jsonb; touched uuid[] := '{}'; last_version public.supplement_schedule_versions;
  allowed text[]; keys uuid[];
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  if p_intent is null or jsonb_typeof(p_intent) <> 'object' then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT'); end if;
  key := ownlevel_private.supp_key(p_intent);
  op := p_intent->>'operation';
  allowed := case op
    when 'create' then array['operation','idempotencyKey','name','iconKey','effectiveFrom','schedule']
    when 'edit' then array['operation','idempotencyKey','supplementId','expectedUpdatedAt','name','iconKey']
    when 'reorder' then array['operation','idempotencyKey','order','expectedOrderRevision']
    when 'schedule' then array['operation','idempotencyKey','supplementId','expectedUpdatedAt','effectiveFrom','schedule']
    when 'archive' then array['operation','idempotencyKey','supplementId','expectedUpdatedAt']
    when 'restore' then array['operation','idempotencyKey','supplementId','expectedUpdatedAt']
    when 'delete' then array['operation','idempotencyKey','supplementId','expectedUpdatedAt','confirmation'] end;
  if allowed is null or p_intent - allowed <> '{}'::jsonb or not p_intent ?& allowed then
    perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT');
  end if;
  -- Validación independiente del tiempo antes del ledger; lo relativo a «hoy» después del replay.
  if p_intent ? 'supplementId' then sid := ownlevel_private.supp_uuid(p_intent->'supplementId'); end if;
  if p_intent ? 'expectedUpdatedAt' then expected := ownlevel_private.supp_timestamp(p_intent->'expectedUpdatedAt'); end if;
  if p_intent ? 'name' then nm := ownlevel_private.supp_name(p_intent->'name'); end if;
  if p_intent ? 'iconKey' then
    icon := p_intent->>'iconKey';
    if jsonb_typeof(p_intent->'iconKey') <> 'string' or icon not in ('pill','capsule','tablet','powder','drop','bottle','leaf','bolt','heart','sun','moon','sparkles','generic') then
      perform ownlevel_private.supp_invalid('INVALID_ICON');
    end if;
  end if;
  if p_intent ? 'schedule' then sched := ownlevel_private.supp_schedule_input(p_intent->'schedule'); end if;
  if op = 'create' and exists (select 1 from jsonb_array_elements(sched->'slots') x where x.value->'slotKey' <> 'null'::jsonb) then
    perform ownlevel_private.supp_invalid('INVALID_SLOT_KEY');
  end if;
  if p_intent ? 'effectiveFrom' then eff := ownlevel_private.supp_date(p_intent->'effectiveFrom'); end if;
  if op = 'reorder' then
    if jsonb_typeof(p_intent->'order') <> 'array' or jsonb_array_length(p_intent->'order') not between 1 and 500 then
      perform ownlevel_private.supp_invalid('INVALID_ORDER');
    end if;
    select array_agg(ownlevel_private.supp_uuid(x.value) order by x.ordinality) into ids from jsonb_array_elements(p_intent->'order') with ordinality x;
    if (select count(distinct x) from unnest(ids) x) <> cardinality(ids) then perform ownlevel_private.supp_invalid('INVALID_ORDER'); end if;
  end if;
  if op = 'reorder' and (jsonb_typeof(p_intent->'expectedOrderRevision') <> 'string' or p_intent->>'expectedOrderRevision' !~ '^[0-9a-f]{64}$') then
    perform ownlevel_private.supp_invalid('INVALID_ORDER');
  end if;
  if op = 'delete' and jsonb_typeof(p_intent->'confirmation') <> 'string' then perform ownlevel_private.supp_invalid('INVALID_CONFIRMATION'); end if;

  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  op := 'supplements.definition.' || op || '.v1';
  if op = 'supplements.definition.schedule.v1' then op := 'supplements.schedule.change.v1'; end if;
  ledger := ownlevel_private.supp_ledger_begin(u, op, key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  today := ownlevel_private.supp_today();

  if op = 'supplements.definition.create.v1' then
    if eff < today then perform ownlevel_private.supp_invalid('EFFECTIVE_FROM_IN_PAST'); end if;
    insert into public.supplements(user_id, name, icon_key, sort_order)
    values (u, nm, icon, coalesce((select max(sort_order) + 1 from public.supplements where user_id = u), 0))
    returning * into s;
    perform ownlevel_private.supp_insert_version(u, s.id, eff, sched, '{}');
    code := 201; touched := array[s.id];
    result := jsonb_build_object('status', 'created', 'supplement', ownlevel_private.supp_supplement_json(u, s.id));
  elsif op = 'supplements.definition.reorder.v1' then
    perform 1 from public.supplements where user_id = u order by id for update;
    touched := ids;
    if ownlevel_private.supp_order_revision(u) <> p_intent->>'expectedOrderRevision'
       or (select coalesce(array_agg(id order by id), '{}') from public.supplements where user_id = u)
          is distinct from (select array_agg(x order by x) from unnest(ids) x) then
      code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_CHANGED', 'Tus suplementos cambiaron. Actualizá la lista.',
        jsonb_build_object('orderRevision', ownlevel_private.supp_order_revision(u)));
    else
      update public.supplements t set sort_order = x.ordinality - 1 from unnest(ids) with ordinality x(id, ordinality)
       where t.user_id = u and t.id = x.id;
      result := jsonb_build_object('status', 'saved', 'orderRevision', ownlevel_private.supp_order_revision(u),
        'order', (select jsonb_agg(jsonb_build_object('id', id, 'sortOrder', sort_order) order by sort_order) from public.supplements where user_id = u));
    end if;
  else
    touched := array[sid];
    select * into s from public.supplements where id = sid and user_id = u for update;
    if not found then
      code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'El suplemento ya no está disponible.');
    elsif s.updated_at is distinct from expected then
      code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_CHANGED', 'El suplemento cambió desde que lo abriste.', jsonb_build_object('updatedAt', s.updated_at));
    elsif op = 'supplements.definition.edit.v1' then
      update public.supplements set name = nm, icon_key = icon, updated_at = clock_timestamp() where id = sid and user_id = u;
    elsif op = 'supplements.schedule.change.v1' then
      if s.archived_at is not null then
        code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_CHANGED', 'Restaurá el suplemento antes de cambiar su pauta.');
      elsif eff < today then perform ownlevel_private.supp_invalid('EFFECTIVE_FROM_IN_PAST');
      elsif eff = today and ownlevel_private.supp_has_events(u, sid, today) then
        code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_SCHEDULE_DAY_OBSERVED',
          'Hoy ya tiene registros con la pauta actual. El cambio puede empezar mañana.', jsonb_build_object('suggestedEffectiveFrom', today + 1));
      else
        select coalesce(array_agg(distinct sl.slot_key), '{}') into keys from public.supplement_slots sl
          join public.supplement_schedule_versions v on v.id = sl.schedule_version_id
         where v.user_id = u and v.supplement_id = sid and sl.user_id = u;
        perform ownlevel_private.supp_truncate(u, sid, eff);
        perform ownlevel_private.supp_insert_version(u, sid, eff, sched, keys);
        update public.supplements set updated_at = clock_timestamp() where id = sid and user_id = u;
      end if;
    elsif op = 'supplements.definition.archive.v1' then
      if s.archived_at is null then
        eff := case when ownlevel_private.supp_has_events(u, sid, today) then today + 1 else today end;
        select * into last_version from public.supplement_schedule_versions where user_id = u and supplement_id = sid
          order by effective_from desc, created_at desc limit 1;
        -- Si la última configuración no tiene días vividos antes del corte, se conserva inactiva para restaurarla.
        if last_version.effective_from >= eff then
          perform ownlevel_private.supp_copy_version(u, sid, last_version.id, eff, true);
        end if;
        perform ownlevel_private.supp_truncate(u, sid, eff);
        update public.supplements set archived_at = clock_timestamp(), updated_at = clock_timestamp() where id = sid and user_id = u;
      end if;
    elsif op = 'supplements.definition.restore.v1' then
      if s.archived_at is not null then
        select * into last_version from public.supplement_schedule_versions where user_id = u and supplement_id = sid
          order by effective_from desc, created_at desc limit 1;
        eff := greatest(today, coalesce(last_version.effective_to, today));
        if eff = today and ownlevel_private.supp_has_events(u, sid, today) then eff := today + 1; end if;
        if last_version.id is not null and (last_version.effective_to is null or last_version.effective_to > eff) then
          raise exception using errcode = 'P0001', message = 'SUPPLEMENT_SCHEDULE_INVARIANT';
        end if;
        perform ownlevel_private.supp_copy_version(u, sid, last_version.id, eff, false);
        delete from public.supplement_schedule_versions where user_id = u and supplement_id = sid and effective_to = effective_from;
        update public.supplements set archived_at = null, updated_at = clock_timestamp() where id = sid and user_id = u;
      end if;
    elsif op = 'supplements.definition.delete.v1' then
      if lower(ownlevel_private.supp_name(p_intent->'confirmation')) <> lower(s.name) then
        perform ownlevel_private.supp_invalid('CONFIRMATION_MISMATCH');
      end if;
      -- E2=A: no se toca ninguna comida. Versiones, tomas y eventos caen en cascada.
      delete from public.supplements where id = sid and user_id = u;
      -- C5: redactar (no borrar) todo recibo que tocó el suplemento; el replay devuelve SUPPLEMENT_DELETED.
      update public.mobile_idempotency_keys k set response_status = 409,
          response_body = jsonb_build_object('error', 'SUPPLEMENT_DELETED', 'message', 'Este suplemento fue eliminado.')
        from public.supplement_operation_resources r
       where r.user_id = u and r.supplement_id = sid
         and k.user_id = r.user_id and k.operation = r.operation and k.idempotency_key = r.idempotency_key and k.state = 'completed';
      delete from public.supplement_operation_resources where user_id = u and supplement_id = sid;
      result := jsonb_build_object('status', 'deleted', 'supplementId', sid);
    end if;
    if result is null then
      result := jsonb_build_object('status', 'saved', 'supplement', ownlevel_private.supp_supplement_json(u, sid));
    end if;
  end if;
  perform ownlevel_private.supp_ledger_complete(u, op, key, code, result, touched);
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- registro 1..N (individual, grupo, adicional, Hoy no)

create function public.mobile_register_supplement_events(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; d date; today date;
  item jsonb; items jsonb := '[]'::jsonb; v_kind text; sid uuid; slot uuid; qty numeric; unit text; label text; dtime time;
  rev text; v public.supplement_schedule_versions; sl public.supplement_slots; consumed numeric; skip_active text;
  ctx jsonb; opid uuid := gen_random_uuid(); code smallint := 201; result jsonb; touched uuid[] := '{}'; ev public.supplement_events;
  created jsonb := '[]'::jsonb; seen text[] := '{}'; n integer; day_locked boolean;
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
      or item - array['supplementId','kind','slotKey','quantity','unit','customUnitLabel','declaredTime','revision'] <> '{}'::jsonb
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
    items := items || jsonb_build_array(jsonb_build_object('sid', sid, 'kind', v_kind, 'slot', slot, 'qty', qty, 'unit', unit,
      'label', label, 'time', to_char(dtime, 'HH24:MI'), 'rev', item->>'revision'));
  end loop;

  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'supplements.events.register.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  today := ownlevel_private.supp_today();
  if d > today then perform ownlevel_private.supp_invalid('FUTURE_DATE'); end if;

  -- gym_override se escribe desde Web sin el lock 412: la fila del día se comparte para leer contexto coherente.
  perform 1 from public.day_logs where user_id = u and log_date = d for share;
  day_locked := found;
  perform 1 from public.supplements where user_id = u and id in (select (x->>'sid')::uuid from jsonb_array_elements(items) x) order by id for update;
  touched := array(select distinct (x->>'sid')::uuid from jsonb_array_elements(items) x);
  ctx := ownlevel_private.supp_context(u, d);
  -- Si el día apareció recién (creado por otra transacción), se comparte su fila y se recalcula el contexto.
  -- Límite: un día creado y luego actualizado por otras dos transacciones después de este punto no se serializa;
  -- equivale a un cambio posterior (el evento conserva su snapshot y la elegibilidad se recalcula al leer).
  if not day_locked then
    perform 1 from public.day_logs where user_id = u and log_date = d for share;
    if found then ctx := ownlevel_private.supp_context(u, d); end if;
  end if;

  -- Validar todo antes de escribir nada: el grupo es todo o nada.
  for item in select value from jsonb_array_elements(items) loop
    sid := (item->>'sid')::uuid; slot := (item->>'slot')::uuid; v_kind := item->>'kind';
    if not exists (select 1 from public.supplements where id = sid and user_id = u) then
      code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'El suplemento ya no está disponible.'); exit;
    end if;
    v := ownlevel_private.supp_version_at(u, sid, d);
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
      created := created || jsonb_build_array(ownlevel_private.supp_event_json(ev));
    end loop;
    result := jsonb_build_object('status', 'registered', 'operationId', opid, 'date', d, 'events', created);
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.events.register.v1', key, code, result, touched);
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- corrección

create function public.mobile_correct_supplement_event(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; eid uuid; expected timestamptz;
  qty numeric; dtime time; ev public.supplement_events; code smallint := 200; result jsonb;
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
  select * into ev from public.supplement_events where id = eid and user_id = u for update;
  if not found then
    code := 404; result := ownlevel_private.supp_conflict('NOT_FOUND', 'Ese registro ya no está disponible.');
  elsif ev.kind <> 'consume' then perform ownlevel_private.supp_invalid('INVALID_SUPPLEMENT_EVENT');
  elsif ev.voided_at is not null or ev.updated_at is distinct from expected then
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_EVENT_CHANGED', 'Ese registro cambió desde que lo abriste.', jsonb_build_object('date', ev.log_date));
  else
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

-- ---------------------------------------------------------------- Deshacer (anulación lógica por operación)

create function public.mobile_undo_supplement_operation(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; opid uuid; listed jsonb := '{}'::jsonb;
  x jsonb; code smallint := 200; result jsonb; undo uuid := gen_random_uuid(); touched uuid[]; voided jsonb; d date;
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
  perform 1 from public.supplement_events where user_id = u and operation_id = opid order by id for update;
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
  else
    with done as (
      update public.supplement_events set voided_at = clock_timestamp(), voided_by_operation = undo, updated_at = clock_timestamp()
       where user_id = u and operation_id = opid returning *)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'updatedAt', updated_at, 'voidedAt', voided_at) order by id), '[]'::jsonb)
      into voided from done;
    result := jsonb_build_object('status', 'undone', 'operationId', opid, 'date', d, 'events', voided);
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.operation.undo.v1', key, code, result, touched);
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- contexto manual (E1=A)

create function public.mobile_set_supplement_day_context(p_intent jsonb)
returns table(response_status smallint, response_body jsonb, replayed boolean)
language plpgsql security definer set search_path = '' set lock_timeout = '3s' set statement_timeout = '8s' set timezone = 'UTC' as $$
declare
  u uuid := (select auth.uid()); key text; hash text; ledger public.mobile_idempotency_keys; d date; c text; expected timestamptz;
  row public.supplement_day_contexts; code smallint := 200; result jsonb;
begin
  if u is null then raise exception using errcode = 'PT401', message = 'UNAUTHORIZED'; end if;
  key := ownlevel_private.supp_key(p_intent);
  if p_intent - array['idempotencyKey','date','context','expectedUpdatedAt'] <> '{}'::jsonb
    or not p_intent ?& array['date','context','expectedUpdatedAt']
    or not (p_intent->'context' = 'null'::jsonb or p_intent->>'context' in ('training','rest')) then
    perform ownlevel_private.supp_invalid('INVALID_CONTEXT');
  end if;
  d := ownlevel_private.supp_date(p_intent->'date');
  c := p_intent->>'context';
  if p_intent->'expectedUpdatedAt' <> 'null'::jsonb then expected := ownlevel_private.supp_timestamp(p_intent->'expectedUpdatedAt'); end if;
  hash := ownlevel_private.supp_hash(p_intent - 'idempotencyKey');
  ledger := ownlevel_private.supp_ledger_begin(u, 'supplements.context.set.v1', key, hash);
  if ledger.request_hash <> hash then
    return query select 409::smallint, ownlevel_private.supp_conflict('IDEMPOTENCY_KEY_REUSED', 'La clave ya fue usada con otros datos.'), false; return;
  end if;
  if ledger.state = 'completed' then return query select ledger.response_status, ledger.response_body, true; return; end if;
  if d > ownlevel_private.supp_today() then perform ownlevel_private.supp_invalid('FUTURE_DATE'); end if;
  select * into row from public.supplement_day_contexts where user_id = u and log_date = d for update;
  if row.updated_at is distinct from expected then
    code := 409; result := ownlevel_private.supp_conflict('SUPPLEMENT_CONTEXT_CHANGED', 'El contexto del día cambió.',
      jsonb_build_object('date', d, 'context', ownlevel_private.supp_context(u, d)));
  else
    if c is null then delete from public.supplement_day_contexts where user_id = u and log_date = d;
    else
      insert into public.supplement_day_contexts(user_id, log_date, context, updated_at) values (u, d, c, clock_timestamp())
      on conflict (user_id, log_date) do update set context = excluded.context, updated_at = excluded.updated_at;
    end if;
    -- Nunca escribe en Entrenar ni en day_logs.
    result := jsonb_build_object('status', 'saved', 'date', d, 'context', ownlevel_private.supp_context(u, d));
  end if;
  perform ownlevel_private.supp_ledger_complete(u, 'supplements.context.set.v1', key, code, result, '{}');
  return query select code, result, false;
end $$;

-- ---------------------------------------------------------------- permisos

do $$
declare f text;
begin
  foreach f in array array[
    'ownlevel_private.supplement_versions_no_overlap()', 'ownlevel_private.supp_today()', 'ownlevel_private.supp_hash(jsonb)',
    'ownlevel_private.supp_invalid(text)', 'ownlevel_private.supp_amount(jsonb)', 'ownlevel_private.supp_time(jsonb)',
    'ownlevel_private.supp_date(jsonb)', 'ownlevel_private.supp_uuid(jsonb)', 'ownlevel_private.supp_timestamp(jsonb)',
    'ownlevel_private.supp_name(jsonb)', 'ownlevel_private.supp_context(uuid,date)', 'ownlevel_private.supp_version_at(uuid,uuid,date)',
    'ownlevel_private.supp_slot_revision(uuid,uuid,uuid,date,text)', 'ownlevel_private.supp_schedule_revision(uuid,uuid,date)',
    'ownlevel_private.supp_has_events(uuid,uuid,date)', 'ownlevel_private.supp_event_json(public.supplement_events)',
    'ownlevel_private.supp_version_json(uuid,public.supplement_schedule_versions)', 'ownlevel_private.supp_supplement_json(uuid,uuid)',
    'ownlevel_private.supp_schedule_input(jsonb)', 'ownlevel_private.supp_truncate(uuid,uuid,date)',
    'ownlevel_private.supp_insert_version(uuid,uuid,date,jsonb,uuid[])', 'ownlevel_private.supp_order_revision(uuid)', 'ownlevel_private.supp_copy_version(uuid,uuid,uuid,date,boolean)', 'ownlevel_private.supp_ledger_begin(uuid,text,text,text)',
    'ownlevel_private.supp_ledger_complete(uuid,text,text,smallint,jsonb,uuid[])', 'ownlevel_private.supp_key(jsonb)',
    'ownlevel_private.supp_conflict(text,text,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.mobile_read_supplements()', 'public.mobile_read_supplements_day(date)', 'public.mobile_mutate_supplement(jsonb)',
    'public.mobile_register_supplement_events(jsonb)', 'public.mobile_correct_supplement_event(jsonb)',
    'public.mobile_undo_supplement_operation(jsonb)', 'public.mobile_set_supplement_day_context(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- borrado de cuenta: Suplementos antes de meal_entries

create or replace function ownlevel_private.delete_account(p_confirmation text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC'
  set lock_timeout='5s' set statement_timeout='60s' as $$
declare u uuid:=(select auth.uid());
begin
  if u is null then raise exception using errcode='PT401',message='UNAUTHORIZED'; end if;
  if p_confirmation is distinct from 'ELIMINAR' then
    raise exception using errcode='22023',message='Para confirmar, escribí ELIMINAR.'; end if;
  -- Already gone (a retry after an uncertain response): same answer, nothing to do.
  if not exists(select 1 from auth.users where id=u) then return jsonb_build_object('status','deleted'); end if;

  perform set_config('ownlevel.deleting_account', u::text, true);
  -- Same order as every product writer: ledger mutex 412 -> plan/configuration mutex 413 -> rows.
  perform pg_advisory_xact_lock(hashtextextended(u::text,412));
  perform pg_advisory_xact_lock(hashtextextended(u::text,413));

  -- Metrics: values before definitions (RESTRICT).
  delete from public.daily_metric_values where user_id=u;
  delete from public.user_metrics where user_id=u;
  -- Training: sessions, then routines, then exercises (RESTRICT from routine/session exercises).
  delete from public.workout_sets where user_id=u;
  delete from public.workout_session_exercises where user_id=u;
  delete from public.workout_sessions where user_id=u;
  delete from public.routine_exercise_sets where user_id=u;
  delete from public.routine_exercises where routine_id in (select id from public.routines where user_id=u);
  delete from public.routines where user_id=u;
  delete from public.exercises where user_id=u;
  -- Supplements: definitions cascade to versions, slots and events; the day context stands alone.
  -- Receipt indexes cascade from the ledger with the Auth user.
  delete from public.supplements where user_id=u;
  delete from public.supplement_day_contexts where user_id=u;
  -- Nutrition and body: entries before import runs, days before the periods they snapshot.
  delete from public.meal_entries where user_id=u;
  delete from public.body_measurements where user_id=u;
  delete from public.nutrition_events where user_id=u;
  delete from public.nutrition_import_runs where user_id=u;
  delete from public.day_logs where user_id=u;
  delete from public.nutrition_plan_periods where user_id=u;
  delete from public.nutrition_plan_sequences where user_id=u;
  delete from public.nutrition_goal_periods where user_id=u;
  delete from public.expenditure_rule_periods where user_id=u;
  delete from public.work_schedule_periods where user_id=u;
  delete from public.energy_config_periods where user_id=u;
  delete from public.saved_meals where user_id=u;
  delete from public.foods where user_id=u;
  -- Everything else (profile, tokens, receipts, views, private version rows, Auth sessions and
  -- identities) cascades from the Auth user.
  delete from auth.users where id=u;
  return jsonb_build_object('status','deleted');
end;
$$;

notify pgrst, 'reload schema';
